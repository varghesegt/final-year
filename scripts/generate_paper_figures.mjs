/* ===================================================================
   Generate Publication-Grade Vector SVG + High-DPI PNG Figures
   Reads directly from real CWRU segments and benchmark JSON outputs.
   Uses local headless Chrome to rasterize SVGs at 2x scale (crisp 300 DPI look).
   =================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { analyzeCwruSegmentById } from '../server/engine/cwruService.js';
import {
  weibullCdf,
  weibullReliability,
  weibullBxLife,
  createSeededRng,
  sampleNormal,
} from '../server/engine/dspEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const FIG_DIR = path.join(ROOT, 'paper', 'figures');
fs.mkdirSync(FIG_DIR, { recursive: true });

const CHROME = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const cwruBench = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'cwru_validation_results.json'), 'utf-8'));
const sysBench = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'system_benchmark_results.json'), 'utf-8'));

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Fig 1: 4-Tier ISO 23247 System Architecture ─────────────────────
function buildFig1() {
  const W = 980, H = 430;
  const tiers = [
    {
      y: 22, h: 78, fill: '#f1f5f9', stroke: '#475569', tag: 'TIER 1',
      title: 'Physical Data & Asset Layer',
      boxes: [
        { x: 190, w: 245, h: 52, bg: '#ffffff', bd: '#0f766e', l1: 'CWRU Bearing Rig (Real Data)', l2: '40 .mat files · SKF 6205-2RS · 12 kHz' },
        { x: 452, w: 245, h: 52, bg: '#ffffff', bd: '#334155', l1: '6-Asset Plant Fleet (Simulated)', l2: 'P-101 · CNC-001 · COMP-201 · ROB-001' },
        { x: 714, w: 238, h: 52, bg: '#ffffff', bd: '#334155', l1: 'Substation & Transfer Assets', l2: 'CONV-401 · XFMR-302 (1000 kVA)' },
      ],
    },
    {
      y: 122, h: 78, fill: '#eff6ff', stroke: '#1d4ed8', tag: 'TIER 2',
      title: 'Edge Gateway & Persistence',
      boxes: [
        { x: 190, w: 245, h: 52, bg: '#ffffff', bd: '#1d4ed8', l1: 'Simulated MQTT / OPC-UA', l2: 'QoS 1 schema · IEC 62541 NodeIDs' },
        { x: 452, w: 245, h: 52, bg: '#ffffff', bd: '#1d4ed8', l1: 'Express 5 REST + SSE Broker', l2: 'Conditional broadcast · p50 1.8–9.3 ms' },
        { x: 714, w: 238, h: 52, bg: '#ffffff', bd: '#1d4ed8', l1: 'SQLite WAL Persistence', l2: '91-day history · Work orders · Logs' },
      ],
    },
    {
      y: 222, h: 78, fill: '#f0fdfa', stroke: '#0f766e', tag: 'TIER 3',
      title: 'DSP & Physics Analytics Core',
      boxes: [
        { x: 190, w: 245, h: 52, bg: '#ffffff', bd: '#0f766e', l1: 'Cooley-Tukey FFT + Hilbert Env.', l2: 'Hann win · Parseval err 3.9×10⁻¹⁵' },
        { x: 452, w: 245, h: 52, bg: '#ffffff', bd: '#0f766e', l1: 'Bearing Classifier + ISO 10816-3', l2: 'LogReg 96.95% · RF 99.56% (LOLO-CV)' },
        { x: 714, w: 238, h: 52, bg: '#ffffff', bd: '#0f766e', l1: 'Archard / ISO 281 + Monte Carlo', l2: 'C57.91 Arrhenius · 2P Weibull · N=1000' },
      ],
    },
    {
      y: 322, h: 82, fill: '#fefce8', stroke: '#b45309', tag: 'TIER 4',
      title: 'Browser Supervisory UI',
      boxes: [
        { x: 190, w: 245, h: 54, bg: '#ffffff', bd: '#b45309', l1: 'WebGL 2.0 / Three.js 3D Twin', l2: 'GLTF cache · GLSL Ironbow thermal' },
        { x: 452, w: 245, h: 54, bg: '#ffffff', bd: '#b45309', l1: '2D SCADA & Replay Views', l2: 'P&ID · G-code DRO · CWRU replay UI' },
        { x: 714, w: 238, h: 54, bg: '#ffffff', bd: '#b45309', l1: 'ISO 55001 Work Order CMMS', l2: 'QR codes · Canvas sign-off · Lazy SPA' },
      ],
    },
  ];

  let body = `<defs>
    <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
    </marker>
  </defs>`;
  body += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    body += `<rect x="18" y="${t.y}" width="${W - 36}" height="${t.h}" rx="6" fill="${t.fill}" stroke="${t.stroke}" stroke-width="1.3"/>`;
    body += `<rect x="28" y="${t.y + 12}" width="150" height="${t.h - 24}" rx="4" fill="${t.stroke}"/>`;
    body += `<text x="103" y="${t.y + 30}" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#e2e8f0" text-anchor="middle">${t.tag}</text>`;
    const tWords = t.title.split(' ');
    const mid = Math.ceil(tWords.length / 2);
    const tl1 = tWords.slice(0, mid).join(' ');
    const tl2 = tWords.slice(mid).join(' ');
    body += `<text x="103" y="${t.y + 45}" font-family="Arial,sans-serif" font-size="10.2" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(tl1)}</text>`;
    body += `<text x="103" y="${t.y + 58}" font-family="Arial,sans-serif" font-size="10.2" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(tl2)}</text>`;
    for (const b of t.boxes) {
      const by = t.y + (t.h - b.h) / 2;
      body += `<rect x="${b.x}" y="${by}" width="${b.w}" height="${b.h}" rx="4" fill="${b.bg}" stroke="${b.bd}" stroke-width="1.2"/>`;
      body += `<text x="${b.x + b.w / 2}" y="${by + 21}" font-family="Arial,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">${esc(b.l1)}</text>`;
      body += `<text x="${b.x + b.w / 2}" y="${by + 38}" font-family="Arial,sans-serif" font-size="9.8" fill="#475569" text-anchor="middle">${esc(b.l2)}</text>`;
    }
    if (i < tiers.length - 1) {
      const ny = tiers[i + 1].y;
      for (const ax of [312, 574, 833]) {
        body += `<line x1="${ax}" y1="${t.y + t.h}" x2="${ax}" y2="${ny - 2}" stroke="#475569" stroke-width="1.4" marker-end="url(#arr)"/>`;
      }
    }
  }
  body += `<text x="${W / 2}" y="${H - 8}" font-family="Arial,sans-serif" font-size="9.5" fill="#64748b" text-anchor="middle">ISO 23247-aligned four-tier software pipeline: physical CWRU waveforms feed Tier 3 directly while plant fleet views use physics-synthesized telemetry.</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// ── Fig 2: Real CWRU Hilbert Envelope Spectra (2x2) ─────────────────
function buildFig2() {
  const W = 980, H = 560;
  const panels = [
    { id: 'CWRU-97-Normal-0HP', title: '(a) Normal Baseline (Rec. 97, 0 HP, 1796 RPM)', color: '#334155', note: 'No defect peaks' },
    { id: 'CWRU-105-IR007-0HP', title: '(b) Inner Race Fault 0.007" (Rec. 105, 0 HP, 1797 RPM)', color: '#7c3aed', note: 'BPFI + 1X sidebands' },
    { id: 'CWRU-118-B007-0HP', title: '(c) Ball Fault 0.007" (Rec. 118, 0 HP, 1796 RPM)', color: '#b45309', note: 'Weak modulation / 2×BSF' },
    { id: 'CWRU-130-OR007-0HP', title: '(d) Outer Race Fault 0.007" (Rec. 130, 0 HP, 1796 RPM)', color: '#b91c1c', note: 'Strong BPFO harmonics' },
  ];

  let body = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  const padL = 62, padR = 24, padT = 36, padB = 42;
  const cellW = 474, cellH = 258;

  panels.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ox = 16 + col * cellW;
    const oy = 14 + row * cellH;
    const pw = cellW - padL - padR;
    const ph = cellH - padT - padB;
    const res = analyzeCwruSegmentById(p.id);
    const spec = res.envelopeSpectrum.filter((d) => d.freq <= 360);
    const maxY = Math.max(0.02, Math.max(...spec.map((d) => d.amplitude)) * 1.18);

    const sx = (f) => ox + padL + (f / 360) * pw;
    const sy = (a) => oy + padT + ph - (a / maxY) * ph;

    // Frame + grid
    body += `<rect x="${ox + padL}" y="${oy + padT}" width="${pw}" height="${ph}" fill="#fafafa" stroke="#cbd5e1" stroke-width="1"/>`;
    for (let f = 0; f <= 360; f += 60) {
      const gx = sx(f);
      body += `<line x1="${gx}" y1="${oy + padT}" x2="${gx}" y2="${oy + padT + ph}" stroke="#e2e8f0" stroke-width="0.8"/>`;
      body += `<text x="${gx}" y="${oy + padT + ph + 15}" font-family="Arial,sans-serif" font-size="9.5" fill="#475569" text-anchor="middle">${f}</text>`;
    }
    for (let k = 0; k <= 4; k++) {
      const val = (maxY * k) / 4;
      const gy = sy(val);
      body += `<line x1="${ox + padL}" y1="${gy}" x2="${ox + padL + pw}" y2="${gy}" stroke="#e2e8f0" stroke-width="0.8"/>`;
      body += `<text x="${ox + padL - 6}" y="${gy + 3}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="end">${val.toFixed(val < 0.05 ? 3 : 2)}</text>`;
    }

    // Harmonic markers
    const markers = [
      { label: '1X', f: res.harmonics.f1x, c: '#1d4ed8' },
      { label: 'BPFO', f: res.harmonics.fBPFO, c: '#b91c1c' },
      { label: 'BPFI', f: res.harmonics.fBPFI, c: '#7c3aed' },
      { label: '2×BPFO', f: res.harmonics.fBPFO * 2, c: '#991b1b' },
      { label: '2×BPFI', f: res.harmonics.fBPFI * 2, c: '#5b21b6' },
      { label: '2×BSF', f: res.harmonics.fBSF * 2, c: '#b45309' },
    ];
    for (const m of markers) {
      if (m.f > 358) continue;
      const mx = sx(m.f);
      body += `<line x1="${mx}" y1="${oy + padT}" x2="${mx}" y2="${oy + padT + ph}" stroke="${m.c}" stroke-width="0.9" stroke-dasharray="3,2" opacity="0.65"/>`;
      body += `<text x="${mx}" y="${oy + padT - 4}" font-family="Arial,sans-serif" font-size="7.6" font-weight="700" fill="${m.c}" text-anchor="middle">${esc(m.label)}</text>`;
    }

    // Spectrum polyline + fill
    let dLine = '';
    for (let i = 0; i < spec.length; i++) {
      dLine += `${i === 0 ? 'M' : 'L'}${sx(spec[i].freq).toFixed(1)},${sy(spec[i].amplitude).toFixed(1)} `;
    }
    const dArea = `${dLine} L${sx(spec[spec.length - 1].freq).toFixed(1)},${sy(0).toFixed(1)} L${sx(spec[0].freq).toFixed(1)},${sy(0).toFixed(1)} Z`;
    body += `<path d="${dArea}" fill="${p.color}" opacity="0.14"/>`;
    body += `<path d="${dLine}" fill="none" stroke="${p.color}" stroke-width="1.5"/>`;

    // Title & stats box
    body += `<text x="${ox + padL}" y="${oy + 14}" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#0f172a">${esc(p.title)}</text>`;
    body += `<text x="${ox + padL + pw - 6}" y="${oy + padT + 14}" font-family="Arial,sans-serif" font-size="8.7" fill="#334155" text-anchor="end">RMS=${res.timeDomain.rmsG.toFixed(3)} g · Kurt=${res.timeDomain.kurtosis.toFixed(2)}</text>`;
    body += `<text x="${ox + padL + pw / 2}" y="${oy + cellH - 8}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Envelope Frequency (Hz)</text>`;
    body += `<text transform="rotate(-90 ${ox + 15} ${oy + padT + ph / 2})" x="${ox + 15}" y="${oy + padT + ph / 2}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Envelope Amp. (g)</text>`;
  });

  body += `<text x="${W / 2}" y="${H - 8}" font-family="Arial,sans-serif" font-size="9.5" fill="#64748b" text-anchor="middle">Computed directly in Node.js (Cooley-Tukey Radix-2 FFT + Hilbert demodulation, 2000–5500 Hz carrier band, N=4096, 12 kHz harmonized).</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// ── Fig 3: LOLO-CV Ablation + Confusion Matrices ────────────────────
function buildFig3() {
  const W = 980, H = 455;
  let body = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

  // Left: Ablation bar chart (50% - 108% headroom so labels never touch error bars)
  const shortLabels = [
    'RMS Only\n(LogReg)',
    'TD Only\n(LogReg)',
    'TD Only\n(GNB)',
    'TD Only\n(RF)',
    'TD+FFT+Env\n(GNB)',
    'TD+FFT+Env\n(LogReg*)',
    'TD+FFT+Env\n(RF)',
  ];
  const order = [0, 2, 1, 3, 4, 5, 6];
  const ox = 58, oy = 46, pw = 408, ph = 310;
  const yMin = 50, yMax = 108;
  const sy = (pct) => oy + ph - ((pct - yMin) / (yMax - yMin)) * ph;

  body += `<text x="${ox + pw / 2}" y="22" font-family="Arial,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">(a) Leave-One-Load-Out CV Accuracy (n = 1,146 windows)</text>`;
  body += `<rect x="${ox}" y="${oy}" width="${pw}" height="${ph}" fill="#fafafa" stroke="#cbd5e1"/>`;

  for (let pct = 50; pct <= 100; pct += 10) {
    const gy = sy(pct);
    body += `<line x1="${ox}" y1="${gy}" x2="${ox + pw}" y2="${gy}" stroke="#e2e8f0" stroke-width="0.9"/>`;
    body += `<text x="${ox - 7}" y="${gy + 3}" font-family="Arial,sans-serif" font-size="9.5" fill="#475569" text-anchor="end">${pct}%</text>`;
  }

  const slot = pw / order.length;
  order.forEach((ri, i) => {
    const r = cwruBench.benchmarkResults[ri];
    const acc = r.accuracyPct;
    const sd = r.foldAccStdPct;
    const bw = 34;
    const bx = ox + i * slot + (slot - bw) / 2;
    const clampedAcc = Math.max(yMin, acc);
    const by = sy(clampedAcc);
    const bh = oy + ph - by;
    const fill = ri >= 5 ? (ri === 6 ? '#0f766e' : '#1d4ed8') : (ri === 0 ? '#94a3b8' : '#64748b');

    body += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="2" fill="${fill}"/>`;
    const yTop = sy(Math.min(100, acc + sd));
    const yBot = sy(Math.max(yMin, acc - sd));
    const cx = bx + bw / 2;
    body += `<line x1="${cx}" y1="${yTop}" x2="${cx}" y2="${yBot}" stroke="#0f172a" stroke-width="1.2"/>`;
    body += `<line x1="${cx - 5}" y1="${yTop}" x2="${cx + 5}" y2="${yTop}" stroke="#0f172a" stroke-width="1.2"/>`;
    body += `<line x1="${cx - 5}" y1="${yBot}" x2="${cx + 5}" y2="${yBot}" stroke="#0f172a" stroke-width="1.2"/>`;

    body += `<text x="${cx}" y="${yTop - 6}" font-family="Arial,sans-serif" font-size="8.6" font-weight="700" fill="#0f172a" text-anchor="middle">${acc.toFixed(1)}%</text>`;
    const lines = shortLabels[i].split('\n');
    body += `<text x="${cx}" y="${oy + ph + 16}" font-family="Arial,sans-serif" font-size="8.2" fill="#334155" text-anchor="middle">${esc(lines[0])}</text>`;
    body += `<text x="${cx}" y="${oy + ph + 28}" font-family="Arial,sans-serif" font-size="8.2" fill="#475569" text-anchor="middle">${esc(lines[1])}</text>`;
  });
  body += `<text transform="rotate(-90 18 ${oy + ph / 2})" x="18" y="${oy + ph / 2}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">4-Fold LOLO-CV Accuracy (%)</text>`;
  body += `<text x="${ox + pw / 2}" y="${H - 14}" font-family="Arial,sans-serif" font-size="8.4" fill="#64748b" text-anchor="middle">*Live runtime model in Node.js server. Error bars: ±1 SD across 0–3 HP folds.</text>`;

  // Right: 3 Confusion Matrices with generous vertical spacing
  const cms = [
    { idx: 0, title: '(b) RMS Only (71.2%)', x: 525, y: 38 },
    { idx: 5, title: '(c) TD+FFT+Env LogReg (97.0%)', x: 755, y: 38 },
    { idx: 6, title: '(d) TD+FFT+Env RF (99.6%)', x: 640, y: 248 },
  ];
  const clsShort = ['Norm', 'IR', 'Ball', 'OR'];
  for (const cfg of cms) {
    const cm = cwruBench.benchmarkResults[cfg.idx].confusionMatrix;
    const cs = 36;
    const gx = cfg.x;
    const gy = cfg.y + 18;
    body += `<text x="${gx + cs * 2}" y="${cfg.y + 6}" font-family="Arial,sans-serif" font-size="10.2" font-weight="700" fill="#0f172a" text-anchor="middle">${esc(cfg.title)}</text>`;
    for (let r = 0; r < 4; r++) {
      const rowSum = cm[r].reduce((a, b) => a + b, 0) || 1;
      body += `<text x="${gx - 6}" y="${gy + r * cs + 22}" font-family="Arial,sans-serif" font-size="8.5" fill="#334155" text-anchor="end">${clsShort[r]}</text>`;
      for (let c = 0; c < 4; c++) {
        const val = cm[r][c];
        const frac = val / rowSum;
        const fill = r === c
          ? `rgba(15,118,110,${(0.12 + frac * 0.78).toFixed(2)})`
          : (val > 0 ? `rgba(185,28,28,${(0.1 + frac * 0.65).toFixed(2)})` : '#f8fafc');
        const txtCol = (r === c && frac > 0.55) || (r !== c && frac > 0.45) ? '#ffffff' : '#0f172a';
        body += `<rect x="${gx + c * cs}" y="${gy + r * cs}" width="${cs}" height="${cs}" fill="${fill}" stroke="#ffffff" stroke-width="1"/>`;
        body += `<text x="${gx + c * cs + cs / 2}" y="${gy + r * cs + 22}" font-family="Arial,sans-serif" font-size="9.2" font-weight="${val > 0 ? '700' : '400'}" fill="${txtCol}" text-anchor="middle">${val}</text>`;
      }
    }
    for (let c = 0; c < 4; c++) {
      body += `<text x="${gx + c * cs + cs / 2}" y="${gy + 4 * cs + 13}" font-family="Arial,sans-serif" font-size="8.5" fill="#334155" text-anchor="middle">${clsShort[c]}</text>`;
    }
  }
  body += `<text x="738" y="${H - 14}" font-family="Arial,sans-serif" font-size="8.4" fill="#64748b" text-anchor="middle">Rows = True class · Columns = Predicted class (window counts, all 4 held-out loads).</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// ── Fig 4: Weibull CDF/Reliability + Monte Carlo RUL Histogram ──────
function buildFig4() {
  const W = 980, H = 370;
  let body = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

  // Left: Weibull P-101 (beta=2.35, eta=32000 h)
  const ox = 60, oy = 40, pw = 395, ph = 258;
  const beta = 2.35, eta = 32000, maxT = 48000, curT = 28450;
  const b10 = weibullBxLife(beta, eta, 10);
  const sx = (t) => ox + (t / maxT) * pw;
  const sy = (pct) => oy + ph - (pct / 100) * ph;

  body += `<text x="${ox + pw / 2}" y="20" font-family="Arial,sans-serif" font-size="11.2" font-weight="700" fill="#0f172a" text-anchor="middle">(a) P-101 Weibull Reliability &amp; CDF (β=2.35, η=32,000 h)</text>`;
  body += `<rect x="${ox}" y="${oy}" width="${pw}" height="${ph}" fill="#fafafa" stroke="#cbd5e1"/>`;
  for (let p = 0; p <= 100; p += 20) {
    body += `<line x1="${ox}" y1="${sy(p)}" x2="${ox + pw}" y2="${sy(p)}" stroke="#e2e8f0"/>`;
    body += `<text x="${ox - 7}" y="${sy(p) + 3}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="end">${p}%</text>`;
  }
  for (let t = 0; t <= maxT; t += 8000) {
    body += `<line x1="${sx(t)}" y1="${oy}" x2="${sx(t)}" y2="${oy + ph}" stroke="#e2e8f0"/>`;
    body += `<text x="${sx(t)}" y="${oy + ph + 15}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="middle">${t / 1000}k</text>`;
  }

  let dF = '', dR = '';
  for (let t = 0; t <= maxT; t += 1000) {
    const f = weibullCdf(t, beta, eta) * 100;
    const r = weibullReliability(t, beta, eta) * 100;
    dF += `${t === 0 ? 'M' : 'L'}${sx(t).toFixed(1)},${sy(f).toFixed(1)} `;
    dR += `${t === 0 ? 'M' : 'L'}${sx(t).toFixed(1)},${sy(r).toFixed(1)} `;
  }
  body += `<path d="${dF}" fill="none" stroke="#1d4ed8" stroke-width="2.2"/>`;
  body += `<path d="${dR}" fill="none" stroke="#0f766e" stroke-width="2" stroke-dasharray="5,3"/>`;

  // B10 and current runtime markers
  body += `<line x1="${sx(b10)}" y1="${oy}" x2="${sx(b10)}" y2="${oy + ph}" stroke="#b45309" stroke-width="1.2" stroke-dasharray="3,2"/>`;
  body += `<text x="${sx(b10) + 4}" y="${oy + 14}" font-family="Arial,sans-serif" font-size="8.6" font-weight="700" fill="#b45309">B10=${Math.round(b10).toLocaleString()} h</text>`;
  const curF = weibullCdf(curT, beta, eta) * 100;
  body += `<line x1="${sx(curT)}" y1="${oy}" x2="${sx(curT)}" y2="${oy + ph}" stroke="#b91c1c" stroke-width="1.2" stroke-dasharray="3,2"/>`;
  body += `<circle cx="${sx(curT)}" cy="${sy(curF)}" r="4.5" fill="#b91c1c" stroke="#ffffff" stroke-width="1.2"/>`;
  body += `<text x="${sx(curT) - 5}" y="${sy(curF) - 9}" font-family="Arial,sans-serif" font-size="8.4" font-weight="700" fill="#b91c1c" text-anchor="end">Now: ${curF.toFixed(1)}%</text>`;

  // Legend with opaque white backing
  body += `<rect x="${ox + 10}" y="${oy + ph - 38}" width="176" height="24" rx="3" fill="#ffffff" stroke="#cbd5e1" opacity="0.96"/>`;
  body += `<line x1="${ox + 18}" y1="${oy + ph - 26}" x2="${ox + 36}" y2="${oy + ph - 26}" stroke="#1d4ed8" stroke-width="2.2"/>`;
  body += `<text x="${ox + 41}" y="${oy + ph - 23}" font-family="Arial,sans-serif" font-size="8.6" fill="#1e293b">CDF F(t)</text>`;
  body += `<line x1="${ox + 94}" y1="${oy + ph - 26}" x2="${ox + 112}" y2="${oy + ph - 26}" stroke="#0f766e" stroke-width="2" stroke-dasharray="5,3"/>`;
  body += `<text x="${ox + 117}" y="${oy + ph - 23}" font-family="Arial,sans-serif" font-size="8.6" fill="#1e293b">Reliability R(t)</text>`;
  body += `<text x="${ox + pw / 2}" y="${oy + ph + 34}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Operating Hours (h)</text>`;
  body += `<text transform="rotate(-90 18 ${oy + ph / 2})" x="18" y="${oy + ph / 2}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Probability (%)</text>`;

  // Right: Monte Carlo N=1000 RUL Distribution (exact bit-for-bit match to server/engine/analyticsEngine.js computeWhatIf)
  function sampleMc(baseRul, rpm, amb, loadPct, lubrication) {
    const lubeFactor = lubrication === 'poor' ? 0.6 : lubrication === 'good' ? 1.0 : 1.35;
    const seed = (rpm * 31 + Math.round(amb) * 97 + Math.round(loadPct) * 13 + (lubrication.charCodeAt(0) * 17)) >>> 0;
    const rng = createSeededRng(seed);
    const out = [];
    const kRef = lubrication === 'poor' ? 8.5e-7 : lubrication === 'good' ? 2.5e-7 : 1.2e-7;
    for (let i = 0; i < 1000; i++) {
      const loadNoise = Math.max(30, loadPct * (1 + sampleNormal(rng) * 0.05));
      const ambN = amb + sampleNormal(rng) * 2.0;
      const lubeN = Math.max(0.35, lubeFactor * (1 + sampleNormal(rng) * 0.08));
      const wearN = Math.max(0.6, 1 + sampleNormal(rng) * 0.10);
      const lr = Math.max(0.25, loadNoise / 100);
      const sr = Math.max(0.25, rpm / 1450);
      const archRatio = (kRef * wearN * lr * sr) / 2.5e-7;
      const isoAccel = (sr * Math.pow(lr, 10 / 3)) / lubeN;
      const therm = ambN > 35 ? 1 + (ambN - 35) * 0.015 : 1.0;
      const accel = Math.max(0.15, Math.min(25, (isoAccel * 0.7 + archRatio * 0.3) * therm * wearN));
      out.push(Math.max(5, baseRul / Math.max(0.2, accel)));
    }
    out.sort((a, b) => a - b);
    return out;
  }
  const nom = sampleMc(120, 1450, 32, 100, 'good');
  const str = sampleMc(120, 1650, 40, 115, 'poor');

  const rx = 535, ry = 40, rw = 420, rh = 258;
  const maxDay = 200, bins = 28, bwDays = maxDay / bins;
  const hNom = new Array(bins).fill(0);
  const hStr = new Array(bins).fill(0);
  nom.forEach((v) => { const b = Math.min(bins - 1, Math.floor(v / bwDays)); hNom[b]++; });
  str.forEach((v) => { const b = Math.min(bins - 1, Math.floor(v / bwDays)); hStr[b]++; });
  const maxCnt = Math.max(...hNom, ...hStr) * 1.18;

  body += `<text x="${rx + rw / 2}" y="20" font-family="Arial,sans-serif" font-size="11.2" font-weight="700" fill="#0f172a" text-anchor="middle">(b) Monte Carlo RUL (N=1,000, base RUL=120 d)</text>`;
  body += `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#fafafa" stroke="#cbd5e1"/>`;
  for (let k = 0; k <= 4; k++) {
    const c = Math.round((maxCnt * k) / 4);
    const gy = ry + rh - (c / maxCnt) * rh;
    body += `<line x1="${rx}" y1="${gy}" x2="${rx + rw}" y2="${gy}" stroke="#e2e8f0"/>`;
    body += `<text x="${rx - 6}" y="${gy + 3}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="end">${c}</text>`;
  }
  for (let b = 0; b < bins; b++) {
    const bx = rx + (b / bins) * rw;
    const w = rw / bins - 1;
    const hn = (hNom[b] / maxCnt) * rh;
    const hs = (hStr[b] / maxCnt) * rh;
    if (hNom[b] > 0) body += `<rect x="${bx}" y="${ry + rh - hn}" width="${w}" height="${hn}" fill="#1d4ed8" opacity="0.58"/>`;
    if (hStr[b] > 0) body += `<rect x="${bx}" y="${ry + rh - hs}" width="${w}" height="${hs}" fill="#b91c1c" opacity="0.72"/>`;
  }
  for (let d = 0; d <= maxDay; d += 40) {
    body += `<text x="${rx + (d / maxDay) * rw}" y="${ry + rh + 15}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="middle">${d}</text>`;
  }
  const q = (arr, p) => Math.round(arr[Math.floor(p * (arr.length - 1))]);
  body += `<rect x="${rx + rw - 224}" y="${ry + 10}" width="214" height="44" rx="3" fill="#ffffff" stroke="#cbd5e1" opacity="0.96"/>`;
  body += `<rect x="${rx + rw - 216}" y="${ry + 19}" width="10" height="10" fill="#1d4ed8" opacity="0.65"/>`;
  body += `<text x="${rx + rw - 201}" y="${ry + 28}" font-family="Arial,sans-serif" font-size="8.6" fill="#0f172a">Nominal: P10–P90 = ${q(nom, 0.1)}–${q(nom, 0.9)} d (P50=${q(nom, 0.5)})</text>`;
  body += `<rect x="${rx + rw - 216}" y="${ry + 36}" width="10" height="10" fill="#b91c1c" opacity="0.78"/>`;
  body += `<text x="${rx + rw - 201}" y="${ry + 45}" font-family="Arial,sans-serif" font-size="8.6" fill="#0f172a">Stressed: P10–P90 = ${q(str, 0.1)}–${q(str, 0.9)} d (P50=${q(str, 0.5)})</text>`;

  body += `<text x="${rx + rw / 2}" y="${ry + rh + 34}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Projected Remaining Useful Life (days)</text>`;
  body += `<text transform="rotate(-90 ${rx - 38} ${ry + rh / 2})" x="${rx - 38}" y="${ry + rh / 2}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Trial Count</text>`;
  body += `<text x="${W / 2}" y="${H - 10}" font-family="Arial,sans-serif" font-size="8.9" fill="#64748b" text-anchor="middle">Seeded Mulberry32 Monte Carlo (load ±5%, ambient ±2 °C, lube ±8%, Archard K ±10%). Stressed = 1650 RPM, 115% load, 40 °C, degraded lube.</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// ── Fig 5: API Latency p50 & p95 ────────────────────────────────────
function buildFig5() {
  const W = 900, H = 370;
  const rows = [...sysBench.api.endpoints].sort((a, b) => a.p50Ms - b.p50Ms);
  const ox = 278, oy = 36, pw = 575, ph = 275;
  const maxMs = Math.ceil(Math.max(...rows.map((r) => r.p95Ms)) * 1.15);

  let body = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  body += `<text x="${W / 2}" y="20" font-family="Arial,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">Express 5 + SQLite API Latency (n = 15 GET / n = 10 POST warmed runs, Node.js ${sysBench.nodeVersion})</text>`;
  body += `<rect x="${ox}" y="${oy}" width="${pw}" height="${ph}" fill="#fafafa" stroke="#cbd5e1"/>`;

  for (let ms = 0; ms <= maxMs; ms += 2) {
    const gx = ox + (ms / maxMs) * pw;
    body += `<line x1="${gx}" y1="${oy}" x2="${gx}" y2="${oy + ph}" stroke="#e2e8f0" stroke-width="0.8"/>`;
    body += `<text x="${gx}" y="${oy + ph + 14}" font-family="Arial,sans-serif" font-size="9" fill="#475569" text-anchor="middle">${ms}</text>`;
  }

  const slot = ph / rows.length;
  rows.forEach((r, i) => {
    const cy = oy + i * slot + slot / 2;
    const w95 = (r.p95Ms / maxMs) * pw;
    const w50 = (r.p50Ms / maxMs) * pw;
    const label = `${r.method} ${r.endpoint.replace('/api/', '/').replace('CWRU-130-OR007-0HP', ':id')}`;
    body += `<text x="${ox - 8}" y="${cy + 3}" font-family="Consolas,monospace" font-size="8.7" fill="#1e293b" text-anchor="end">${esc(label)}</text>`;
    body += `<rect x="${ox}" y="${cy - 6}" width="${w95}" height="12" rx="2" fill="#93c5fd"/>`;
    body += `<rect x="${ox}" y="${cy - 6}" width="${w50}" height="12" rx="2" fill="#1d4ed8"/>`;
    body += `<text x="${ox + w95 + 5}" y="${cy + 3}" font-family="Arial,sans-serif" font-size="8.1" fill="#334155">${r.p50Ms.toFixed(2)} / ${r.p95Ms.toFixed(2)} ms</text>`;
  });

  body += `<rect x="${ox + pw - 165}" y="${oy + 10}" width="155" height="36" rx="3" fill="#ffffff" stroke="#cbd5e1"/>`;
  body += `<rect x="${ox + pw - 156}" y="${oy + 17}" width="12" height="8" fill="#1d4ed8"/>`;
  body += `<text x="${ox + pw - 139}" y="${oy + 24}" font-family="Arial,sans-serif" font-size="8.8" fill="#0f172a">p50 median latency</text>`;
  body += `<rect x="${ox + pw - 156}" y="${oy + 31}" width="12" height="8" fill="#93c5fd"/>`;
  body += `<text x="${ox + pw - 139}" y="${oy + 38}" font-family="Arial,sans-serif" font-size="8.8" fill="#0f172a">p95 tail latency</text>`;
  body += `<text x="${ox + pw / 2}" y="${oy + ph + 32}" font-family="Arial,sans-serif" font-size="9.5" fill="#334155" text-anchor="middle">Response Time (ms), Localhost Loopback</text>`;
  body += `<text x="${W / 2}" y="${H - 8}" font-family="Arial,sans-serif" font-size="8.8" fill="#64748b" text-anchor="middle">Endpoints running real 4096 pt FFT + Hilbert envelope and N = 1,000 Monte Carlo complete in under 7 ms median.</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

function rasterizeSvgToPng(svgPath, pngPath, width, height) {
  const htmlPath = svgPath.replace(/\.svg$/, '.html');
  const svgContent = fs.readFileSync(svgPath, 'utf-8');
  fs.writeFileSync(htmlPath, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff;overflow:hidden;}</style></head><body>${svgContent}</body></html>`);
  const res = spawnSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--force-device-scale-factor=2',
    `--window-size=${width},${height}`,
    `--screenshot=${pngPath}`,
    `file:///${htmlPath.replaceAll('\\', '/')}`,
  ], { stdio: 'ignore' });
  fs.unlinkSync(htmlPath);
  if (res.status !== 0 || !fs.existsSync(pngPath)) {
    console.warn('Warning: failed to rasterize', svgPath);
    return false;
  }
  return true;
}

const specs = [
  { name: 'fig1_architecture', w: 980, h: 430, fn: buildFig1 },
  { name: 'fig2_cwru_envelope', w: 980, h: 560, fn: buildFig2 },
  { name: 'fig3_ablation_and_cm', w: 980, h: 455, fn: buildFig3 },
  { name: 'fig4_weibull_montecarlo', w: 980, h: 370, fn: buildFig4 },
  { name: 'fig5_api_latency', w: 900, h: 370, fn: buildFig5 },
];

for (const s of specs) {
  const svgPath = path.join(FIG_DIR, `${s.name}.svg`);
  const pngPath = path.join(FIG_DIR, `${s.name}.png`);
  fs.writeFileSync(svgPath, s.fn(), 'utf-8');
  const ok = rasterizeSvgToPng(svgPath, pngPath, s.w, s.h);
  const kb = ok ? (fs.statSync(pngPath).size / 1024).toFixed(1) : 'N/A';
  console.log(`${ok ? 'OK ' : 'ERR'} ${s.name}.png (${kb} KB)`);
}
