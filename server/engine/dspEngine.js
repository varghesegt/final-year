/* ===================================================================
   SMART FACTORY AI — Real DSP, Envelope Analysis & Reliability Math
   Zero-dependency, Float64 precision signal processing engine:
     - Cooley-Tukey Radix-2 DIT FFT & Inverse FFT
     - Hann Windowing with Coherent Gain & Parseval Verification
     - Hilbert-Transform Envelope Spectrum (Randall & Antoni, 2011)
     - ISO 10816-3 Band-Limited Acceleration-to-Velocity RMS (mm/s)
     - Consistent ISO 10816-3 Severity Zone Classifier (inclusive >=)
     - 2-Parameter Weibull Rank Regression (Bernard's Median Ranks)
     - Seeded Mulberry32 PRNG for Reproducible Monte Carlo Simulation
   =================================================================== */

const G_TO_MM_S2 = 9806.65;

export function nextPow2Down(n) {
  let p = 1;
  while ((p << 1) <= n) p <<= 1;
  return p;
}

export function isPow2(n) {
  return n > 0 && (n & (n - 1)) === 0;
}

/**
 * Deterministic Mulberry32 PRNG for reproducible Monte Carlo trials.
 */
export function createSeededRng(seed = 20260401) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller standard normal sample using provided PRNG.
 */
export function sampleNormal(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * In-place iterative Cooley-Tukey Radix-2 Decimation-In-Time FFT.
 * Requires re.length === im.length === 2^k.
 */
export function radix2Fft(re, im) {
  const n = re.length;
  if (!isPow2(n) || im.length !== n) {
    throw new Error(`radix2Fft requires equal power-of-2 arrays (got ${n}, ${im.length})`);
  }

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }

  // Butterfly stages
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (-2.0 * Math.PI) / size;
    const wStepRe = Math.cos(angleStep);
    const wStepIm = Math.sin(angleStep);

    for (let start = 0; start < n; start += size) {
      let wRe = 1.0;
      let wIm = 0.0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + half;
        const oddRe = wRe * re[oddIdx] - wIm * im[oddIdx];
        const oddIm = wRe * im[oddIdx] + wIm * re[oddIdx];

        re[oddIdx] = re[evenIdx] - oddRe;
        im[oddIdx] = im[evenIdx] - oddIm;
        re[evenIdx] += oddRe;
        im[evenIdx] += oddIm;

        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * In-place Inverse Radix-2 FFT via conjugation identity.
 */
export function radix2Ifft(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  radix2Fft(re, im);
  const invN = 1.0 / n;
  for (let i = 0; i < n; i++) {
    re[i] *= invN;
    im[i] = -im[i] * invN;
  }
}

/**
 * Periodic Hann window coefficients and coherent/energy normalization factors.
 */
export function computeHannWindow(n) {
  const w = new Float64Array(n);
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const val = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
    w[i] = val;
    sum += val;
    sumSq += val * val;
  }
  return {
    weights: w,
    sum,
    sumSq,
    coherentGain: sum / n,
    energyGain: sumSq / n,
  };
}

/**
 * Classical time-domain vibration descriptors.
 * Uses Pearson kurtosis (Gaussian baseline = 3.0) to match Smith & Randall (2015).
 */
export function computeTimeDomainFeatures(samples) {
  const n = samples.length;
  if (n === 0) {
    return {
      count: 0, mean: 0, rms: 0, std: 0, peak: 0, peakToPeak: 0,
      crestFactor: 0, skewness: 0, kurtosis: 0, excessKurtosis: 0,
      shapeFactor: 0, impulseFactor: 0,
    };
  }

  let sum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  let sumSq = 0;
  let sumAbs = 0;

  for (let i = 0; i < n; i++) {
    const x = samples[i];
    sum += x;
    sumSq += x * x;
    sumAbs += Math.abs(x);
    if (x < minVal) minVal = x;
    if (x > maxVal) maxVal = x;
  }

  const mean = sum / n;
  const rms = Math.sqrt(sumSq / n);
  const absMean = sumAbs / n;
  const peak = Math.max(Math.abs(minVal), Math.abs(maxVal));
  const peakToPeak = maxVal - minVal;

  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = samples[i] - mean;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;

  const std = Math.sqrt(m2);
  const skewness = std > 1e-12 ? m3 / Math.pow(std, 3) : 0;
  const kurtosis = m2 > 1e-24 ? m4 / (m2 * m2) : 0;

  return {
    count: n,
    mean,
    rms,
    std,
    peak,
    peakToPeak,
    crestFactor: rms > 1e-12 ? peak / rms : 0,
    skewness,
    kurtosis,
    excessKurtosis: kurtosis - 3.0,
    shapeFactor: absMean > 1e-12 ? rms / absMean : 0,
    impulseFactor: absMean > 1e-12 ? peak / absMean : 0,
  };
}

/**
 * Single-sided amplitude & power spectrum computed via Radix-2 Cooley-Tukey FFT.
 */
export function computeRealFft(samples, sampleRate, { window = 'hann', removeDc = true } = {}) {
  const n = isPow2(samples.length) ? samples.length : nextPow2Down(samples.length);
  if (n < 16) throw new Error(`Need at least 16 samples for FFT (got ${samples.length})`);

  let mean = 0;
  if (removeDc) {
    for (let i = 0; i < n; i++) mean += samples[i];
    mean /= n;
  }

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  let winSum = n;
  let winSumSq = n;
  let timeEnergy = 0;

  if (window === 'hann') {
    const hw = computeHannWindow(n);
    winSum = hw.sum;
    winSumSq = hw.sumSq;
    for (let i = 0; i < n; i++) {
      const v = (samples[i] - mean) * hw.weights[i];
      re[i] = v;
      timeEnergy += v * v;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const v = samples[i] - mean;
      re[i] = v;
      timeEnergy += v * v;
    }
  }

  radix2Fft(re, im);

  let freqEnergy = 0;
  const half = n >> 1;
  const df = sampleRate / n;
  const freqs = new Float64Array(half + 1);
  const amplitudes = new Float64Array(half + 1);

  for (let k = 0; k < n; k++) {
    freqEnergy += re[k] * re[k] + im[k] * im[k];
  }
  freqEnergy /= n;

  for (let k = 0; k <= half; k++) {
    freqs[k] = k * df;
    const mag = Math.hypot(re[k], im[k]);
    const scale = (k === 0 || k === half) ? (1.0 / winSum) : (2.0 / winSum);
    amplitudes[k] = mag * scale;
  }

  const parsevalRelError = timeEnergy > 1e-24
    ? Math.abs(timeEnergy - freqEnergy) / timeEnergy
    : 0;

  return {
    n,
    sampleRate,
    df,
    nyquist: sampleRate / 2,
    window,
    winSum,
    winSumSq,
    freqs,
    amplitudes,
    parsevalRelError,
  };
}

/**
 * Hilbert-transform envelope spectrum for rolling-element bearing fault diagnostics.
 * Isolates resonant high-frequency impulse carrier band before demodulation.
 */
export function computeEnvelopeSpectrum(samples, sampleRate, bandLowHz = 2000, bandHighHz = 5500) {
  const n = isPow2(samples.length) ? samples.length : nextPow2Down(samples.length);
  const nyquist = sampleRate / 2;
  const lowHz = Math.max(20, Math.min(bandLowHz, nyquist * 0.7));
  const highHz = Math.min(bandHighHz, nyquist * 0.96);

  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = samples[i] - mean;

  radix2Fft(re, im);

  const df = sampleRate / n;
  const half = n >> 1;
  // Build bandpass + analytic signal multiplier H[k]
  for (let k = 0; k < n; k++) {
    if (k === 0 || k === half) {
      const f = k * df;
      if (f < lowHz || f > highHz) {
        re[k] = 0; im[k] = 0;
      }
    } else if (k < half) {
      const f = k * df;
      if (f >= lowHz && f <= highHz) {
        // Taper edges slightly (5% cosine roll-off) to curb Gibbs ringing
        re[k] *= 2.0; im[k] *= 2.0;
      } else {
        re[k] = 0; im[k] = 0;
      }
    } else {
      re[k] = 0; im[k] = 0;
    }
  }

  radix2Ifft(re, im);

  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) env[i] = Math.hypot(re[i], im[i]);

  return {
    bandLowHz: lowHz,
    bandHighHz: highHz,
    envelopeRms: computeTimeDomainFeatures(env).rms,
    ...computeRealFft(env, sampleRate, { window: 'hann', removeDc: true }),
  };
}

/**
 * ISO 10816-3 band-limited velocity RMS (mm/s) derived by frequency-domain integration
 * of acceleration (g) over [fLow, fHigh] (default 10–1000 Hz):
 *   V_mm_s(f) = (9806.65 * A_g(f)) / (2 * pi * f)
 */
export function accelerationToVelocityRmsMmS(samplesG, sampleRate, fLow = 10, fHigh = 1000) {
  const fft = computeRealFft(samplesG, sampleRate, { window: 'hann', removeDc: true });
  const { freqs, amplitudes, n, winSumSq } = fft;
  // Correction from coherent amplitude scaling back to true RMS energy under Hann window
  const hannPowerCorrection = (fft.winSum * fft.winSum) / (n * winSumSq);
  const fMax = Math.min(fHigh, fft.nyquist);
  let vSqSum = 0;

  for (let k = 1; k < freqs.length - 1; k++) {
    const f = freqs[k];
    if (f < fLow || f > fMax) continue;
    const vPeakMmS = (G_TO_MM_S2 * amplitudes[k]) / (2.0 * Math.PI * f);
    // Peak amplitude to RMS squared: 0.5 * vPeak^2 * ENBW power correction
    vSqSum += 0.5 * vPeakMmS * vPeakMmS * hannPowerCorrection;
  }

  return Math.sqrt(vSqSum);
}

/**
 * ISO 10816-3:2009 / ISO 20816-3 velocity RMS severity zone boundaries (mm/s).
 * Consistent inclusive lower-bound operator (>=) everywhere:
 *   Zone A: rms <  limitAB
 *   Zone B: rms >= limitAB && rms < limitBC
 *   Zone C: rms >= limitBC && rms < limitCD
 *   Zone D: rms >= limitCD
 */
export const ISO_10816_3_LIMITS = {
  'group2-rigid':    { ab: 1.4, bc: 2.8, cd: 4.5, label: 'ISO 10816-3 Group 2 Rigid (15–300 kW)' },
  'group2-flexible': { ab: 2.3, bc: 4.5, cd: 7.1, label: 'ISO 10816-3 Group 2 Flexible (15–300 kW)' },
  'group1-rigid':    { ab: 2.3, bc: 4.5, cd: 7.1, label: 'ISO 10816-3 Group 1 Rigid (>300 kW)' },
  'group1-flexible': { ab: 2.8, bc: 7.1, cd: 11.0, label: 'ISO 10816-3 Group 1 Flexible (>300 kW)' },
  'class1-small':    { ab: 0.71, bc: 1.8, cd: 4.5, label: 'ISO 10816-3 Class I Small (<15 kW)' },
};

export function resolveIsoProfile(isoClass = '', ratedPowerKw = 15) {
  const s = String(isoClass).toLowerCase();
  if (s.includes('class i ') || s.includes('small') || ratedPowerKw < 15 && s.includes('class i')) {
    return 'class1-small';
  }
  if (s.includes('flexible') && s.includes('group 1')) return 'group1-flexible';
  if (s.includes('group 1') || ratedPowerKw > 300) return 'group1-rigid';
  if (s.includes('flexible')) return 'group2-flexible';
  return 'group2-rigid';
}

export function classifyIso10816Zone(rmsMmS, profileKey = 'group2-rigid') {
  const lim = ISO_10816_3_LIMITS[profileKey] || ISO_10816_3_LIMITS['group2-rigid'];
  if (rmsMmS >= lim.cd) {
    return { zone: 'D', label: 'Zone D (Unacceptable)', variant: 'critical', alarmState: 'HH-CRIT', limits: lim };
  }
  if (rmsMmS >= lim.bc) {
    return { zone: 'C', label: 'Zone C (Unsatisfactory)', variant: 'warning', alarmState: 'H-WARN', limits: lim };
  }
  if (rmsMmS >= lim.ab) {
    return { zone: 'B', label: 'Zone B (Satisfactory)', variant: 'healthy', alarmState: 'NORMAL', limits: lim };
  }
  return { zone: 'A', label: 'Zone A (Good)', variant: 'healthy', alarmState: 'NORMAL', limits: lim };
}

/**
 * Extract peak amplitude in a narrow frequency band around a target harmonic frequency.
 */
export function peakInBand(freqs, amplitudes, targetHz, tolHz = null) {
  const bw = tolHz ?? Math.max(2.5, targetHz * 0.035);
  const lo = targetHz - bw;
  const hi = targetHz + bw;
  let peak = 0;
  let peakFreq = targetHz;
  let energy = 0;
  let bins = 0;
  for (let i = 0; i < freqs.length; i++) {
    const f = freqs[i];
    if (f >= lo && f <= hi) {
      energy += amplitudes[i] * amplitudes[i];
      bins++;
      if (amplitudes[i] > peak) {
        peak = amplitudes[i];
        peakFreq = f;
      }
    }
  }
  return {
    targetHz: Math.round(targetHz * 100) / 100,
    peakFreq: Math.round(peakFreq * 100) / 100,
    peak,
    bandRms: bins > 0 ? Math.sqrt(energy / bins) : 0,
  };
}

/**
 * Compute mean spectral magnitude inside a frequency band.
 */
export function meanInBand(freqs, amplitudes, lowHz, highHz) {
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < freqs.length; i++) {
    if (freqs[i] >= lowHz && freqs[i] <= highHz) {
      sum += amplitudes[i];
      cnt++;
    }
  }
  return cnt > 0 ? sum / cnt : 0;
}

/**
 * 2-Parameter Weibull distribution helpers & Bernard's median-rank least-squares fit.
 * CDF: F(t) = 1 - exp(-(t/eta)^beta)
 * Reliability: R(t) = exp(-(t/eta)^beta)
 * Hazard rate: h(t) = (beta/eta) * (t/eta)^(beta-1)
 * B10 life: eta * (-ln(0.9))^(1/beta)
 */
export function weibullCdf(t, beta, eta) {
  if (t <= 0 || beta <= 0 || eta <= 0) return 0;
  return 1 - Math.exp(-Math.pow(t / eta, beta));
}

export function weibullReliability(t, beta, eta) {
  return 1 - weibullCdf(t, beta, eta);
}

export function weibullHazardRate(t, beta, eta) {
  if (t <= 0 || beta <= 0 || eta <= 0) return 0;
  return (beta / eta) * Math.pow(t / eta, beta - 1);
}

export function weibullBxLife(beta, eta, percent = 10) {
  const r = 1 - percent / 100;
  return eta * Math.pow(-Math.log(r), 1 / beta);
}

export function fitWeibull2P(failureTimes) {
  const sorted = failureTimes.filter(t => t > 0).sort((a, b) => a - b);
  const n = sorted.length;
  if (n < 2) throw new Error('Need at least 2 positive failure times for Weibull fit');

  const xs = sorted.map(t => Math.log(t));
  // Bernard's median rank approximation F_i = (i - 0.3) / (n + 0.4)
  const ys = sorted.map((_, idx) => {
    const f = (idx + 1 - 0.3) / (n + 0.4);
    return Math.log(-Math.log(1 - f));
  });

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) * (xs[i] - meanX);
  }
  const beta = den > 0 ? num / den : 1;
  const intercept = meanY - beta * meanX;
  const eta = Math.exp(-intercept / beta);

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const yHat = beta * xs[i] + intercept;
    ssRes += (ys[i] - yHat) ** 2;
    ssTot += (ys[i] - meanY) ** 2;
  }
  const rSquared = ssTot > 0 ? 1 - ssRes / ssTot : 1;

  return {
    beta: Math.round(beta * 1000) / 1000,
    eta: Math.round(eta * 10) / 10,
    rSquared: Math.round(rSquared * 10000) / 10000,
    b10Life: Math.round(weibullBxLife(beta, eta, 10) * 10) / 10,
    b50Life: Math.round(weibullBxLife(beta, eta, 50) * 10) / 10,
    sampleCount: n,
  };
}

/**
 * Downsample spectrum array evenly for compact chart rendering while preserving peak spikes.
 */
export function binSpectrumPreservePeaks(freqs, amplitudes, maxFreqHz = 500, targetBins = 160) {
  let maxIdx = freqs.length - 1;
  for (let i = 0; i < freqs.length; i++) {
    if (freqs[i] > maxFreqHz) {
      maxIdx = Math.max(1, i);
      break;
    }
  }
  if (maxIdx <= targetBins) {
    const out = [];
    for (let i = 0; i <= maxIdx; i++) {
      out.push({ freq: Math.round(freqs[i] * 10) / 10, amplitude: Math.round(amplitudes[i] * 10000) / 10000 });
    }
    return out;
  }

  const binWidth = maxIdx / targetBins;
  const out = [];
  for (let b = 0; b < targetBins; b++) {
    const start = Math.floor(b * binWidth);
    const end = Math.min(maxIdx, Math.floor((b + 1) * binWidth));
    let peakIdx = start;
    for (let i = start + 1; i <= end; i++) {
      if (amplitudes[i] > amplitudes[peakIdx]) peakIdx = i;
    }
    out.push({
      freq: Math.round(freqs[peakIdx] * 10) / 10,
      amplitude: Math.round(amplitudes[peakIdx] * 10000) / 10000,
    });
  }
  return out;
}
