/* ===================================================================
   SMART FACTORY AI — Headless Chrome CDP Real Browser Benchmark
   Uses Node v22 native WebSocket + local Google Chrome (no extra deps).
   Measures:
     - First Contentful Paint (FCP), DOMContentLoaded, Load Time
     - JS Heap Memory Used / Total
     - Average FPS & Frame Time over 3D Shop Floor & Machine Digital Twin
     - Asset-Switching Response Latency (P-101 -> CNC-001 -> COMP-201 -> ROB-001 -> CONV-401 -> XFMR-302)
     - Console errors, uncaught exceptions, failed network requests
   Note: Headless SwiftShader WebGL is explicitly tagged as software rasterizer.
   =================================================================== */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const BENCH_DIR = path.join(ROOT, 'benchmarks');
fs.mkdirSync(BENCH_DIR, { recursive: true });

const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
};

function startStaticWithProxy(port = 4173, apiPort = 5000) {
  const server = http.createServer((req, res) => {
    const reqUrl = req.url || '/';
    // Proxy /api/* to Express backend
    if (reqUrl.startsWith('/api/')) {
      const proxyReq = http.request(
        { hostname: '127.0.0.1', port: apiPort, path: reqUrl, method: req.method, headers: req.headers },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );
      proxyReq.on('error', (err) => {
        if (!res.headersSent) {
          res.writeHead(502);
          res.end(JSON.stringify({ error: err.message }));
        } else {
          res.end();
        }
      });
      req.pipe(proxyReq);
      return;
    }

    // Serve dist under /final-year/ prefix
    const cleanPath = reqUrl.split('?')[0];
    let rel = cleanPath.startsWith('/final-year/')
      ? cleanPath.slice('/final-year/'.length)
      : cleanPath.replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    const filePath = path.join(DIST_DIR, rel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const fallback = path.join(DIST_DIR, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback).pipe(res);
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

async function waitForHttp(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.consoleErrors = [];
    this.pageErrors = [];
    this.failedRequests = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
          this.consoleErrors.push(msg.params.args?.map(a => a.value ?? a.description).join(' ') || 'console.error');
        } else if (msg.method === 'Runtime.exceptionThrown') {
          this.pageErrors.push(msg.params?.exceptionDetails?.text || 'exception');
        } else if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 400) {
          this.failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Eval error');
    }
    return res.result?.value;
  }

  close() {
    try { this.ws.close(); } catch { /* noop */ }
  }
}

async function sampleFps(cdp, durationMs = 2000) {
  return cdp.eval(`new Promise(resolve => {
    let frames = 0;
    const start = performance.now();
    const dts = [];
    let last = start;
    function tick(now) {
      frames++;
      dts.push(now - last);
      last = now;
      if (now - start >= ${durationMs}) {
        const elapsed = (now - start) / 1000;
        const avgDt = dts.slice(1).reduce((a,b) => a+b, 0) / Math.max(1, dts.length - 1);
        resolve({
          frames,
          durationSec: Math.round(elapsed * 100) / 100,
          avgFps: Math.round((frames / elapsed) * 10) / 10,
          avgFrameMs: Math.round(avgDt * 100) / 100,
          p95FrameMs: Math.round([...dts.slice(1)].sort((a,b)=>a-b)[Math.floor((dts.length-1)*0.95)] * 100) / 100 || 0,
        });
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  })`);
}

async function main() {
  const apiProc = spawn(process.execPath, ['--experimental-sqlite', 'server/index.js'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const staticSrv = await startStaticWithProxy(4173, 5000);
  const chromeProc = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,900',
    '--remote-debugging-port=9222',
    'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    await waitForHttp('http://127.0.0.1:5000/api/health');
    await waitForHttp('http://127.0.0.1:9222/json/version');

    const newTabRes = await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' });
    const tab = await newTabRes.json();
    cdp = new CdpClient(tab.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');

    // Initial load benchmark
    const tNav = performance.now();
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:4173/final-year/#/' });
    await new Promise(r => setTimeout(r, 3500));
    const wallLoadMs = Math.round(performance.now() - tNav);

    const perfMetrics = await cdp.eval(`(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      const mem = performance.memory ? {
        usedHeapMB: Math.round((performance.memory.usedJSHeapSize / 1048576) * 100) / 100,
        totalHeapMB: Math.round((performance.memory.totalJSHeapSize / 1048576) * 100) / 100,
        limitHeapMB: Math.round((performance.memory.jsHeapSizeLimit / 1048576) * 100) / 100,
      } : null;
      let glRenderer = 'unavailable';
      const canvas = document.querySelector('canvas');
      if (canvas) {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          glRenderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        }
      }
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadEventMs: nav ? Math.round(nav.loadEventEnd) : null,
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
        wallWaitMs: ${wallLoadMs},
        canvasCount: document.querySelectorAll('canvas').length,
        glRenderer,
        memory: mem,
      };
    })()`);

    const overviewFps = await sampleFps(cdp, 2500);

    // Route & asset switching measurements
    const routes = [
      { route: 'digital-twin/P-101', label: 'Twin P-101' },
      { route: 'digital-twin/CNC-001', label: 'Twin CNC-001' },
      { route: 'digital-twin/COMP-201', label: 'Twin COMP-201' },
      { route: 'digital-twin/CONV-401', label: 'Twin CONV-401' },
      { route: 'digital-twin/XFMR-302', label: 'Twin XFMR-302' },
      { route: 'digital-twin/ROB-001', label: 'Twin ROB-001' },
      { route: 'predictions', label: 'Predictions' },
      { route: 'work-orders', label: 'Work Orders' },
      { route: 'reliability', label: 'Reliability' },
      { route: 'lifecycle/P-101', label: 'Lifecycle' },
      { route: 'gateway', label: 'Gateway' },
    ];

    const routeTimings = [];
    for (const r of routes) {
      const t0 = performance.now();
      await cdp.eval(`window.location.hash = '#/${r.route}'`);
      await cdp.eval(`new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res())))`);
      const switchMs = Math.round(performance.now() - t0);
      await new Promise(res => setTimeout(res, r.route.startsWith('digital-twin') ? 1600 : 800));
      const heap = await cdp.eval(`performance.memory ? Math.round((performance.memory.usedJSHeapSize / 1048576) * 100) / 100 : null`);
      const fpsInfo = r.route === 'digital-twin/P-101' ? await sampleFps(cdp, 2000) : null;
      const bodyLen = await cdp.eval(`document.body.innerText.trim().length`);
      routeTimings.push({ ...r, switchPaintMs: switchMs, usedHeapMB: heap, bodyTextChars: bodyLen, fps: fpsInfo });
    }

    // Second pass on P-101 to verify GLTF cache speedup
    const tCache0 = performance.now();
    await cdp.eval(`window.location.hash = '#/digital-twin/P-101'`);
    await cdp.eval(`new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res())))`);
    const cachedSwitchMs = Math.round(performance.now() - tCache0);

    // Open "Vibration Spectrum" tab -> click "CWRU Real Data" toggle -> verify real dataset replay
    await new Promise(r => setTimeout(r, 1200));
    const openedFftTab = await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => b.textContent?.includes('Vibration Spectrum'));
      if (btn) { btn.scrollIntoView(); btn.click(); return true; }
      return false;
    })()`);
    await new Promise(r => setTimeout(r, 900));
    const cwruToggle = await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => b.textContent?.includes('CWRU Real Data'));
      if (btn) { btn.scrollIntoView(); btn.click(); return true; }
      return false;
    })()`);
    await new Promise(r => setTimeout(r, 1500));
    const cwruTextOk = await cdp.eval(`document.body.innerText.includes('SKF 6205-2RS') && document.body.innerText.includes('Pred:')`);

    // Open "Simulator & Curves" tab -> verify Archard/ISO 281 + Monte Carlo + Weibull beta/eta
    const openedSimTab = await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => b.textContent?.includes('Simulator & Curves'));
      if (btn) { btn.scrollIntoView(); btn.click(); return true; }
      return false;
    })()`);
    await new Promise(r => setTimeout(r, 1200));
    const simTextOk = await cdp.eval(`document.body.innerText.includes('Monte Carlo (N=1000)') && document.body.innerText.includes('Archard') && document.body.innerText.includes('B10=')`);

    const result = {
      generatedAt: new Date().toISOString(),
      browserBinary: CHROME_PATH,
      rasterizerNote: 'Headless Chromium SwiftShader (software WebGL CPU rasterizer; physical GPU FPS will be substantially higher)',
      initialLoad: perfMetrics,
      overviewFps,
      routeTimings,
      cachedP101SwitchMs: cachedSwitchMs,
      cwruUiVerification: { openedFftTab, clickedToggle: cwruToggle, renderedRealDataset: cwruTextOk },
      simulatorUiVerification: { openedSimTab, renderedMonteCarloAndArchard: simTextOk },
      consoleErrors: cdp.consoleErrors,
      pageErrors: cdp.pageErrors,
      failedRequests: cdp.failedRequests,
    };

    const outPath = path.join(BENCH_DIR, 'browser_benchmark_results.json');
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

    console.log('=== HEADLESS CHROME BENCHMARK ===');
    console.log('Initial Load:', JSON.stringify(perfMetrics));
    console.log('Overview FPS (SwiftShader):', JSON.stringify(overviewFps));
    console.log('Routes tested:', routeTimings.length, '| Cached P-101 switch:', cachedSwitchMs, 'ms');
    console.log('CWRU UI Toggle:', JSON.stringify(result.cwruUiVerification));
    console.log('Console errors:', cdp.consoleErrors.length, '| Page errors:', cdp.pageErrors.length, '| Failed HTTP:', cdp.failedRequests.length);
    if (cdp.consoleErrors.length) console.log('  consoleErrors:', cdp.consoleErrors);
    if (cdp.pageErrors.length) console.log('  pageErrors:', cdp.pageErrors);
    if (cdp.failedRequests.length) console.log('  failedRequests:', cdp.failedRequests);
    console.log('Saved:', outPath);
  } finally {
    cdp?.close();
    chromeProc.kill('SIGTERM');
    staticSrv.closeAllConnections?.();
    staticSrv.close();
    apiProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('BROWSER BENCHMARK FAILED:', err);
  process.exit(1);
});
