/* ===================================================================
   SMART FACTORY AI — Real CWRU Dataset Replay & Live Inference Engine
   Loads official Case Western Reserve University (CWRU) Drive-End
   bearing segments (SKF 6205-2RS JEM, harmonized 12 kHz) and runs:
     1. Real Cooley-Tukey Radix-2 FFT (Hann window, DC removed)
     2. Real Hilbert-Transform Envelope Spectrum (2–5.5 kHz band)
     3. ISO 10816-3 band-limited velocity RMS integration (10–1000 Hz)
     4. Real Multinomial Logistic Regression inference (exact exported weights)
   =================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeTimeDomainFeatures,
  computeRealFft,
  computeEnvelopeSpectrum,
  accelerationToVelocityRmsMmS,
  classifyIso10816Zone,
  peakInBand,
  meanInBand,
  binSpectrumPreservePeaks,
} from './dspEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CWRU_DIR = path.join(__dirname, '..', 'datasets', 'cwru');
const SEGMENTS_PATH = path.join(CWRU_DIR, 'cwru_segments.json');
const MODEL_PATH = path.join(CWRU_DIR, 'cwru_model.json');
const VALIDATION_PATH = path.join(__dirname, '..', '..', 'benchmarks', 'cwru_validation_results.json');

let cachedSegments = null;
let cachedModel = null;
let cachedValidation = null;

function loadJsonOnce(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (err) {
    console.warn(`[CWRU Service] Could not read ${filePath}:`, err.message);
    return fallback;
  }
}

function getSegmentsData() {
  if (!cachedSegments) cachedSegments = loadJsonOnce(SEGMENTS_PATH, { segments: [] });
  return cachedSegments;
}

function getModel() {
  if (!cachedModel) cachedModel = loadJsonOnce(MODEL_PATH, null);
  return cachedModel;
}

export function getCwruValidationReport() {
  if (!cachedValidation) cachedValidation = loadJsonOnce(VALIDATION_PATH, null);
  return cachedValidation;
}

export function listCwruSegments() {
  const data = getSegmentsData();
  return (data.segments || []).map((s) => ({
    id: s.id,
    recordId: s.recordId,
    rawLabel: s.rawLabel || s.label,
    label: s.label,
    faultDiameter: s.faultDiameter || 'none',
    loadHp: s.loadHp,
    rpm: s.rpm,
    sampleRateHz: s.sampleRateHz,
    originalSampleRateHz: s.originalSampleRateHz,
    windowLength: s.windowLength,
    bearingSpec: s.bearingSpec,
  }));
}

/**
 * Predict bearing fault class using exported Multinomial Logistic Regression weights.
 */
function classifyWithRuntimeModel(features) {
  const model = getModel();
  if (!model || !model.featureNames) return null;

  const { featureNames, classes, scalerMean, scalerStd, coef, intercept } = model;
  const xScaled = featureNames.map((name, i) => {
    const val = features[name] ?? 0;
    const std = scalerStd[i] || 1;
    return (val - scalerMean[i]) / std;
  });

  const logits = coef.map((row, cIdx) => {
    let z = intercept[cIdx];
    for (let i = 0; i < row.length; i++) z += row[i] * xScaled[i];
    return z;
  });

  const maxLogit = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0);
  const probs = exps.map((e) => e / sumExp);

  let bestIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[bestIdx]) bestIdx = i;
  }

  return {
    predictedClass: classes[bestIdx],
    confidencePct: Math.round(probs[bestIdx] * 1000) / 10,
    probabilities: Object.fromEntries(
      classes.map((cls, i) => [cls, Math.round(probs[i] * 1000) / 10])
    ),
    modelType: model.modelType,
  };
}

/**
 * Compute full real-time DSP diagnostics on any sampled accelerometer segment (g).
 */
export function analyzeVibrationSegment(samplesG, sampleRateHz, rpm, bearingGeom = {}) {
  const t0 = performance.now();
  const arr = samplesG instanceof Float64Array ? samplesG : Float64Array.from(samplesG);

  const td = computeTimeDomainFeatures(arr);
  const fft = computeRealFft(arr, sampleRateHz, { window: 'hann', removeDc: true });
  const env = computeEnvelopeSpectrum(arr, sampleRateHz, 2000, 5500);
  const velRmsMmS = accelerationToVelocityRmsMmS(arr, sampleRateHz, 10, 1000);
  // CWRU 2-hp Reliance Electric motor rig ≈ small rigid foundation (<15 kW)
  const isoClass = classifyIso10816Zone(velRmsMmS, 'class1-small');

  const bpfoMult = bearingGeom.bpfoMult || 3.5848;
  const bpfiMult = bearingGeom.bpfiMult || 5.4152;
  const bsfMult = bearingGeom.bsfMult || 2.3567;
  const ftfMult = bearingGeom.ftfMult || 0.3983;

  const fr = rpm / 60.0;
  const f1x = Math.round(fr * 100) / 100;
  const f2x = Math.round(fr * 2 * 100) / 100;
  const fBPFO = Math.round(fr * bpfoMult * 100) / 100;
  const fBPFI = Math.round(fr * bpfiMult * 100) / 100;
  const fBSF = Math.round(fr * bsfMult * 100) / 100;
  const fFTF = Math.round(fr * ftfMult * 100) / 100;

  const envNoise = Math.max(1e-9, meanInBand(env.freqs, env.amplitudes, 15.0, 450.0));
  const e1x = peakInBand(env.freqs, env.amplitudes, fr, Math.max(3.5, fr * 0.04)).peak / envNoise;
  const e2x = peakInBand(env.freqs, env.amplitudes, 2 * fr, Math.max(3.5, 2 * fr * 0.04)).peak / envNoise;
  const eBpfo = (
    peakInBand(env.freqs, env.amplitudes, fBPFO, Math.max(3.5, fBPFO * 0.04)).peak +
    0.5 * peakInBand(env.freqs, env.amplitudes, 2 * fBPFO, Math.max(3.5, 2 * fBPFO * 0.04)).peak
  ) / envNoise;
  const eBpfi = (
    peakInBand(env.freqs, env.amplitudes, fBPFI, Math.max(3.5, fBPFI * 0.04)).peak +
    0.5 * peakInBand(env.freqs, env.amplitudes, 2 * fBPFI, Math.max(3.5, 2 * fBPFI * 0.04)).peak
  ) / envNoise;
  const eBsf = (
    peakInBand(env.freqs, env.amplitudes, 2 * fBSF, Math.max(3.5, 2 * fBSF * 0.04)).peak +
    0.5 * peakInBand(env.freqs, env.amplitudes, fBSF, Math.max(3.5, fBSF * 0.04)).peak
  ) / envNoise;

  const features = {
    rms_g: td.rms,
    std_g: td.std,
    peak_g: td.peak,
    p2p_g: td.peakToPeak,
    crest: td.crestFactor,
    skew: td.skewness,
    kurtosis: td.kurtosis,
    shape_factor: td.shapeFactor,
    impulse_factor: td.impulseFactor,
    vel_rms_mms: velRmsMmS,
    fft_low: meanInBand(fft.freqs, fft.amplitudes, 10, 500),
    fft_mid: meanInBand(fft.freqs, fft.amplitudes, 500, 2000),
    fft_high: meanInBand(fft.freqs, fft.amplitudes, 2000, 4000),
    fft_res: meanInBand(fft.freqs, fft.amplitudes, 4000, 5800),
    env_rms: env.envelopeRms,
    env_1x_ratio: e1x,
    env_2x_ratio: e2x,
    env_bpfo_ratio: eBpfo,
    env_bpfi_ratio: eBpfi,
    env_bsf_ratio: eBsf,
  };

  const classification = classifyWithRuntimeModel(features);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;

  return {
    computeMs: elapsedMs,
    method: 'Cooley-Tukey Radix-2 FFT + Hilbert Envelope (2000–5500 Hz)',
    windowLength: fft.n,
    sampleRateHz,
    freqResolutionHz: Math.round(fft.df * 1000) / 1000,
    parsevalRelError: fft.parsevalRelError,
    velocityRmsMmS: Math.round(velRmsMmS * 100) / 100,
    isoSeverity: isoClass.label,
    isoZone: isoClass.zone,
    severityVariant: isoClass.variant,
    timeDomain: {
      rmsG: Math.round(td.rms * 10000) / 10000,
      peakG: Math.round(td.peak * 10000) / 10000,
      crestFactor: Math.round(td.crestFactor * 100) / 100,
      kurtosis: Math.round(td.kurtosis * 100) / 100,
      skewness: Math.round(td.skewness * 100) / 100,
    },
    harmonics: { f1x, f2x, fBPFO, fBPFI, fBSF, fFTF },
    envelopeRatios: {
      r1x: Math.round(e1x * 100) / 100,
      r2x: Math.round(e2x * 100) / 100,
      rBPFO: Math.round(eBpfo * 100) / 100,
      rBPFI: Math.round(eBpfi * 100) / 100,
      rBSF: Math.round(eBsf * 100) / 100,
    },
    markers: [
      { label: '1X', freq: Math.round(f1x * 10) / 10, color: '#1d4ed8', fullLabel: 'Shaft Speed (1X)' },
      { label: 'BPFO', freq: Math.round(fBPFO * 10) / 10, color: '#b91c1c', fullLabel: 'Outer Race (BPFO)' },
      { label: 'BPFI', freq: Math.round(fBPFI * 10) / 10, color: '#7c3aed', fullLabel: 'Inner Race (BPFI)' },
      { label: '2×BSF', freq: Math.round(2 * fBSF * 10) / 10, color: '#b45309', fullLabel: 'Ball Spin (2×BSF)' },
    ],
    // Compact chart arrays (peak-preserving downsampling)
    envelopeSpectrum: binSpectrumPreservePeaks(env.freqs, env.amplitudes, 420, 140),
    fftSpectrum: binSpectrumPreservePeaks(fft.freqs, fft.amplitudes, 420, 140),
    // Waveform preview (first 400 samples = 33.3 ms)
    waveformPreview: Array.from(arr.slice(0, 400)).map((v, i) => ({
      tMs: Math.round((i / sampleRateHz) * 100000) / 100,
      g: Math.round(v * 10000) / 10000,
    })),
    classification,
    features,
  };
}

export function analyzeCwruSegmentById(segmentId) {
  const data = getSegmentsData();
  const seg = (data.segments || []).find((s) => s.id === segmentId)
    || (data.segments || []).find((s) => String(s.recordId) === String(segmentId));
  if (!seg) return null;

  const analysis = analyzeVibrationSegment(seg.samplesG, seg.sampleRateHz, seg.rpm, seg.bearingGeometry);
  return {
    source: 'CWRU Bearing Data Center (Physical Test Rig)',
    reference: data.reference,
    segmentMeta: {
      id: seg.id,
      recordId: seg.recordId,
      rawLabel: seg.rawLabel || seg.label,
      groundTruthLabel: seg.label,
      faultDiameter: seg.faultDiameter || 'none',
      loadHp: seg.loadHp,
      rpm: seg.rpm,
      originalSampleRateHz: seg.originalSampleRateHz,
      bearingSpec: seg.bearingSpec,
      bearingGeometry: seg.bearingGeometry,
    },
    ...analysis,
  };
}
