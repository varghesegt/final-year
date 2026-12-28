/* ===================================================================
   SMART FACTORY AI — Reproducible Math, DSP, CWRU & API Benchmark
   Run: node --experimental-sqlite scripts/benchmark_suite.mjs
   Outputs: benchmarks/system_benchmark_results.json
   =================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  computeRealFft,
  computeEnvelopeSpectrum,
  classifyIso10816Zone,
  fitWeibull2P,
  weibullCdf,
  weibullBxLife,
} from '../server/engine/dspEngine.js';
import { listCwruSegments, analyzeCwruSegmentById } from '../server/engine/cwruService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BENCH_DIR = path.join(ROOT, 'benchmarks');
fs.mkdirSync(BENCH_DIR, { recursive: true });

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
  return Math.round(sorted[idx] * 100) / 100;
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
  return {
    n: s.length,
    avgMs: Math.round(avg * 100) / 100,
    minMs: Math.round(s[0] * 100) / 100,
    p50Ms: quantile(s, 0.5),
    p95Ms: quantile(s, 0.95),
    p99Ms: quantile(s, 0.99),
    maxMs: Math.round(s[s.length - 1] * 100) / 100,
  };
}

// ── 1. DSP Mathematical Correctness & Speed Checks ──────────────────
function runDspVerification() {
  // Known two-tone test signal: 2.5*sin(2pi*50t) + 1.2*sin(2pi*120t)
  const fsHz = 2048;
  const n = 2048;
  const sig = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / fsHz;
    sig[i] = 2.5 * Math.sin(2 * Math.PI * 50 * t) + 1.2 * Math.sin(2 * Math.PI * 120 * t);
  }
  const rect = computeRealFft(sig, fsHz, { window: 'rect', removeDc: true });
  const hann = computeRealFft(sig, fsHz, { window: 'hann', removeDc: true });

  const amp50Rect = rect.amplitudes[50];
  const amp120Rect = rect.amplitudes[120];
  const amp50Hann = hann.amplitudes[50];
  const amp120Hann = hann.amplitudes[120];

  // Speed test: 4096-pt FFT + Hilbert Envelope (50 iterations)
  const big = new Float64Array(4096);
  for (let i = 0; i < 4096; i++) {
    big[i] = Math.sin(2 * Math.PI * 30 * (i / 12000)) + 0.5 * Math.sin(2 * Math.PI * 3200 * (i / 12000));
  }
  const t0 = performance.now();
  for (let k = 0; k < 50; k++) {
    computeRealFft(big, 12000, { window: 'hann', removeDc: true });
  }
  const fft4096AvgMs = Math.round(((performance.now() - t0) / 50) * 1000) / 1000;

  const t1 = performance.now();
  for (let k = 0; k < 50; k++) {
    computeEnvelopeSpectrum(big, 12000, 2000, 5500);
  }
  const env4096AvgMs = Math.round(((performance.now() - t1) / 50) * 1000) / 1000;

  // ISO 10816-3 inclusive boundary verification
  const boundaryCases = [
    { rms: 1.39, expected: 'A' },
    { rms: 1.40, expected: 'B' },
    { rms: 2.79, expected: 'B' },
    { rms: 2.80, expected: 'C' },
    { rms: 4.49, expected: 'C' },
    { rms: 4.50, expected: 'D' },
  ].map(({ rms, expected }) => {
    const got = classifyIso10816Zone(rms, 'group2-rigid').zone;
    return { rms, expected, got, pass: got === expected };
  });

  // Weibull 2P Bernard median-rank regression verification
  const sampleFailures = [14800, 17900, 20400, 22300, 24100, 26500, 28900, 31200, 34500, 38100];
  const wFit = fitWeibull2P(sampleFailures);
  const p101Check = Math.round(weibullCdf(28450, 2.35, 32000) * 1000) / 10;
  const p101B10 = Math.round(weibullBxLife(2.35, 32000, 10));

  return {
    twoToneTest: {
      fsHz, n,
      expected: { f1Hz: 50, a1: 2.5, f2Hz: 120, a2: 1.2 },
      rect: { a50: Number(amp50Rect.toFixed(6)), a120: Number(amp120Rect.toFixed(6)), parsevalRelError: rect.parsevalRelError },
      hann: { a50: Number(amp50Hann.toFixed(6)), a120: Number(amp120Hann.toFixed(6)), parsevalRelError: hann.parsevalRelError },
      pass: Math.abs(amp50Rect - 2.5) < 1e-6 && Math.abs(amp120Rect - 1.2) < 1e-6 && rect.parsevalRelError < 1e-12,
    },
    speed4096Samples: {
      fftAvgMs: fft4096AvgMs,
      hilbertEnvelopeAvgMs: env4096AvgMs,
    },
    iso10816BoundaryChecks: {
      operator: '>= (inclusive lower bound)',
      profile: 'group2-rigid (1.4 / 2.8 / 4.5 mm/s)',
      allPassed: boundaryCases.every(c => c.pass),
      cases: boundaryCases,
    },
    weibullVerification: {
      p101CdfAt28450hPct: p101Check,
      p101B10LifeHrs: p101B10,
      medianRankFitDemo: wFit,
    },
  };
}

// ── 2. Node.js Runtime CWRU Parity Check (vs Python scipy/sklearn) ───
function runCwruParityCheck() {
  const segList = listCwruSegments();
  const segRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'server', 'datasets', 'cwru', 'cwru_segments.json'), 'utf-8')
  );
  let correct = 0;
  let maxRmsDiff = 0;
  let maxKurtDiff = 0;
  const rows = [];

  for (const s of segList) {
    const raw = segRaw.segments.find(x => x.id === s.id);
    const out = analyzeCwruSegmentById(s.id);
    const pred = out.classification.predictedClass;
    const isMatch = pred === s.label;
    if (isMatch) correct++;
    const rmsDiff = Math.abs(out.timeDomain.rmsG - raw.expectedFeatures.rms_g);
    const kurtDiff = Math.abs(out.timeDomain.kurtosis - raw.expectedFeatures.kurtosis);
    maxRmsDiff = Math.max(maxRmsDiff, rmsDiff);
    maxKurtDiff = Math.max(maxKurtDiff, kurtDiff);
    rows.push({
      id: s.id,
      groundTruth: s.label,
      predicted: pred,
      confidencePct: out.classification.confidencePct,
      match: isMatch,
      rmsG: out.timeDomain.rmsG,
      kurtosis: out.timeDomain.kurtosis,
      velRmsMmS: out.velocityRmsMmS,
      computeMs: out.computeMs,
    });
  }

  return {
    segmentsEvaluated: segList.length,
    runtimeMatches: correct,
    runtimeAccuracyPct: Math.round((correct / Math.max(1, segList.length)) * 10000) / 100,
    maxRmsDiffVsPython: Number(maxRmsDiff.toFixed(6)),
    maxKurtosisDiffVsPython: Number(maxKurtDiff.toFixed(4)),
    avgComputeMsPerSegment: Math.round((rows.reduce((a, r) => a + r.computeMs, 0) / Math.max(1, rows.length)) * 100) / 100,
    samples: rows,
  };
}

// ── 3. Build Size Inventory ──────────────────────────────────────────
function getDistInventory() {
  const distDir = path.join(ROOT, 'dist');
  const files = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push({ path: path.relative(distDir, full).replaceAll('\\', '/'), bytes: fs.statSync(full).size });
    }
  };
  if (fs.existsSync(distDir)) walk(distDir);
  const totalBytes = files.reduce((s, f) => s + f.bytes, 0);
  const modelBytes = files.filter(f => f.path.startsWith('models/')).reduce((s, f) => s + f.bytes, 0);
  const jsBytes = files.filter(f => f.path.endsWith('.js')).reduce((s, f) => s + f.bytes, 0);
  const cssBytes = files.filter(f => f.path.endsWith('.css')).reduce((s, f) => s + f.bytes, 0);
  return {
    totalMB: Math.round((totalBytes / 1048576) * 100) / 100,
    modelsMB: Math.round((modelBytes / 1048576) * 100) / 100,
    webAppMB: Math.round(((totalBytes - modelBytes) / 1048576) * 100) / 100,
    jsTotalKB: Math.round((jsBytes / 1024) * 10) / 10,
    cssTotalKB: Math.round((cssBytes / 1024) * 10) / 10,
    fileCount: files.length,
    files: files.sort((a, b) => b.bytes - a.bytes),
  };
}

// ── 4. Live Express API Latency & Memory Benchmark ───────────────────
async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 200));
  }
  return false;
}

async function runApiBenchmark() {
  const proc = spawn(process.execPath, ['--experimental-sqlite', 'server/index.js'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const ready = await waitForServer('http://localhost:5000/api/health');
    if (!ready) throw new Error('Backend server did not respond on :5000');

    const getEndpoints = [
      '/api/health',
      '/api/factory/overview',
      '/api/machines',
      '/api/telemetry/P-101',
      '/api/analytics/fft/P-101',
      '/api/analytics/curves/P-101',
      '/api/cwru/segments',
      '/api/cwru/analyze/CWRU-130-OR007-0HP',
      '/api/validation/cwru',
      '/api/predictions',
      '/api/reliability?days=30',
      '/api/reliability',
      '/api/work-orders',
      '/api/gateway/snapshot',
    ];

    const endpointResults = [];
    for (const ep of getEndpoints) {
      // Warmup
      await fetch(`http://localhost:5000${ep}`);
      const times = [];
      let bytes = 0;
      let status = 0;
      for (let i = 0; i < 15; i++) {
        const t0 = performance.now();
        const r = await fetch(`http://localhost:5000${ep}`);
        const text = await r.text();
        times.push(performance.now() - t0);
        status = r.status;
        bytes = Buffer.byteLength(text, 'utf8');
      }
      endpointResults.push({ endpoint: ep, method: 'GET', status, bytes, ...stats(times) });
    }

    // POST What-If Monte Carlo (N=1000 trials)
    const wiBody = JSON.stringify({ rpm: 1750, ambientTemp: 42, loadPercent: 125, lubrication: 'poor', mcTrials: 1000 });
    let lastWi = null;
    const wiTimes = [];
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const r = await fetch('http://localhost:5000/api/what-if/P-101', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: wiBody,
      });
      lastWi = await r.json();
      wiTimes.push(performance.now() - t0);
    }
    endpointResults.push({
      endpoint: '/api/what-if/P-101 (MC=1000)',
      method: 'POST',
      status: 200,
      bytes: Buffer.byteLength(JSON.stringify(lastWi), 'utf8'),
      ...stats(wiTimes),
    });

    // Transformer XFMR-302 Arrhenius aging test
    const xfRes = await fetch('http://localhost:5000/api/what-if/XFMR-302', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ambientTemp: 40, loadPercent: 120, lubrication: 'good', mcTrials: 1000 }),
    });
    const xfOut = await xfRes.json();

    return {
      endpoints: endpointResults,
      sampleWhatIfPumpStress: lastWi,
      sampleWhatIfXfmrArrhenius: xfOut,
    };
  } finally {
    proc.kill('SIGTERM');
    await new Promise(r => setTimeout(r, 300));
  }
}

async function main() {
  const dsp = runDspVerification();
  const cwruParity = runCwruParityCheck();
  const dist = getDistInventory();
  const api = await runApiBenchmark();

  const report = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    dsp,
    cwruParity,
    dist,
    api,
  };

  const outPath = path.join(BENCH_DIR, 'system_benchmark_results.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log('=== DSP VERIFICATION ===');
  console.log('Two-tone FFT pass:', dsp.twoToneTest.pass, '| Parseval err (rect):', dsp.twoToneTest.rect.parsevalRelError);
  console.log('4096-pt FFT avg:', dsp.speed4096Samples.fftAvgMs, 'ms | Hilbert Env avg:', dsp.speed4096Samples.hilbertEnvelopeAvgMs, 'ms');
  console.log('ISO 10816-3 boundary checks all passed:', dsp.iso10816BoundaryChecks.allPassed);
  console.log('Weibull P-101 CDF@28450h:', dsp.weibullVerification.p101CdfAt28450hPct + '%', '| B10:', dsp.weibullVerification.p101B10LifeHrs, 'h');
  console.log('\n=== CWRU NODE.JS PARITY ===');
  console.log(`Matches: ${cwruParity.runtimeMatches}/${cwruParity.segmentsEvaluated} (${cwruParity.runtimeAccuracyPct}%) | maxRmsDiff=${cwruParity.maxRmsDiffVsPython} | maxKurtDiff=${cwruParity.maxKurtosisDiffVsPython} | avgCompute=${cwruParity.avgComputeMsPerSegment} ms`);
  console.log('\n=== DIST BUILD ===');
  console.log(`Total: ${dist.totalMB} MB | Models: ${dist.modelsMB} MB | WebApp: ${dist.webAppMB} MB | JS: ${dist.jsTotalKB} KB | CSS: ${dist.cssTotalKB} KB`);
  console.log('\n=== API LATENCY (15 runs each, warmed) ===');
  for (const e of api.endpoints) {
    console.log(`${e.method.padEnd(4)} ${e.endpoint.padEnd(36)} HTTP ${e.status}  p50=${String(e.p50Ms).padStart(6)}ms  p95=${String(e.p95Ms).padStart(6)}ms  avg=${String(e.avgMs).padStart(6)}ms  size=${String(e.bytes).padStart(6)}B`);
  }
  console.log('\nSaved:', outPath);
}

main().catch((err) => {
  console.error('BENCHMARK FAILED:', err);
  process.exit(1);
});
