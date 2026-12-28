# SmartFactory AI — Experimental Validation, Physics Models & Benchmark Report

> All metrics in this document are **reproduced directly by running the scripts in this repository** against the official Case Western Reserve University (CWRU) Bearing Data Center dataset and the live Express/SQLite + Vite production build.

---

## 1. Real Public Dataset Validation (No Physical Hardware Required)

### 1.1 Dataset Provenance & Preprocessing Integrity
- **Source:** Case Western Reserve University (CWRU) Bearing Data Center (`https://engineering.case.edu/bearingdatacenter`), 40 Drive-End `.mat` recordings covering **4 classes** (`Normal`, `InnerRace`, `Ball`, `OuterRace`), **3 fault diameters** (`0.007"`, `0.014"`, `0.021"`), and **4 motor loads** (`0, 1, 2, 3 HP` ≈ `1797, 1772, 1750, 1730 RPM`).
- **Bearing Geometry:** SKF 6205-2RS JEM ($Z = 9$ balls, $d = 0.3126\text{ in}$, $D = 1.537\text{ in}$, $\theta = 0^\circ$):
  - `BPFO` = `3.5848 × f_r`, `BPFI` = `5.4152 × f_r`, `BSF` = `2.3567 × f_r`, `FTF` = `0.3983 × f_r`.
- **Sampling-Rate Harmonization & Leakage Prevention:**
  - Normal baseline files `97–100` are **48 kHz** (confirmed by exact Pearson kurtosis match to Smith & Randall 2015, *MSSP* 64–65: `97 → 2.76`, `98 → 2.93`, `99 → 2.93`, `100 → 2.96`). They are **anti-alias FIR polyphase-decimated (`1/4`) to 12,000 Hz** so every class shares an identical `6,000 Hz` Nyquist band.
  - Record `99_Normal_2HP.mat` contains both `X098_DE_time` and `X099_DE_time`; our loader strictly reads `X099_DE_time` to eliminate duplicate leakage.
- **Segmentation:** Non-overlapping `N = 4096` windows (`0.3413 s`, $\Delta f = 2.9297\text{ Hz}$ at `12 kHz`) → **`1,146` total windows** (`Normal: 101`, `InnerRace: 349`, `Ball: 348`, `OuterRace: 348`).
- **Exact SHA-256 Checksums:** Stored in `benchmarks/cwru_validation_results.json`.
- **Reproduce:** `python scripts/prepare_and_validate_cwru.py`

### 1.2 Leave-One-Load-Out Cross-Validation (LOLO-CV) Ablation Results
Every fold trains on 3 motor loads and evaluates strictly on the **unseen 4th motor load** (`0 HP`, `1 HP`, `2 HP`, or `3 HP`).

| Model / Feature Set | Features | LOLO-CV Accuracy | Macro-F1 | 0 HP | 1 HP | 2 HP | 3 HP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| RMS Threshold Only (LogReg) | 1 | **71.20%** (±2.55%) | 75.07% | 75.64% | 69.31% | 70.00% | 70.10% |
| Time-Domain Only (LogReg) | 9 | **83.42%** (±6.86%) | 86.06% | 83.64% | 88.97% | 88.97% | 72.16% |
| Time-Domain Only (Gaussian NB) | 9 | **84.82%** (±5.44%) | 86.10% | 75.27% | 87.93% | 87.59% | 87.97% |
| Time-Domain Only (Random Forest) | 9 | **94.59%** (±4.12%) | 95.57% | 92.73% | 100.00% | 96.55% | 89.00% |
| TD + FFT + Hilbert Env (Gaussian NB) | 16 | **86.56%** (±4.17%) | 87.50% | 79.27% | 88.97% | 89.31% | 88.32% |
| **TD + FFT + Hilbert Env (LogReg)** *(deployed live in Node.js)* | **16** | **96.95%** (±2.09%) | **97.14%** | 96.36% | 99.31% | 98.28% | 93.81% |
| **TD + FFT + Hilbert Env (Random Forest)** | **16** | **99.56%** (±0.74%) | **99.64%** | 100.00% | 100.00% | 100.00% | 98.28% |

**Key Ablation Takeaway:** Adding real Cooley-Tukey FFT spectral bands + Hilbert-transform envelope fault-frequency ratios (`1X, 2X, BPFO, BPFI, BSF`) improves unseen-load **Logistic Regression accuracy by +13.53 pp** (`83.42% → 96.95%`) and slashes fold variance by **3.3×** (`±6.86% → ±2.09%`); for **Random Forest**, accuracy rises **+4.97 pp** (`94.59% → 99.56%`, Macro-F1 `99.64%`).

### 1.3 Live Node.js Runtime Parity vs. Python `scipy`/`sklearn`
Tested across all `22` exported representative physical segments in `server/datasets/cwru/cwru_segments.json`:
- **Parity (`maxRmsDiff`):** `0.00005 g`
- **Parity (`maxKurtosisDiff`):** `0.0046`
- **Live Classification Match:** `21 / 22` (`95.45%`)
- **Average Runtime (FFT + Hilbert Envelope + ML inference):** `2.89 ms` / 4,096-sample segment

---

## 2. Exact Math-to-Code Mapping

| Module | File | Exact Implemented Formula / Method |
| :--- | :--- | :--- |
| **Real FFT** | `server/engine/dspEngine.js` | Iterative Cooley-Tukey Radix-2 DIT FFT, Hann window (`2/sum(w)` coherent gain), DC removal. Verified on 2-tone test (`50 + 120 Hz`): Parseval relative error = **`3.93 × 10⁻¹⁵`**. Avg 4,096-pt runtime: **`1.116 ms`**. |
| **Hilbert Envelope** | `server/engine/dspEngine.js` | Analytic signal via FFT (`H[k]=2` in `2000–5500 Hz`), `|z(t)|`, DC removal, Hann-windowed Radix-2 FFT. Avg 4,096-pt runtime: **`1.488 ms`**. |
| **ISO 10816-3 Zones** | `server/engine/dspEngine.js` | Consistent inclusive lower bound (`>=`) everywhere: `A < ab`, `B >= ab`, `C >= bc`, `D >= cd` per machine class (`group2-rigid`, `group2-flexible`, `group1-rigid`, `group1-flexible`, `class1-small`). All 6 boundary tests PASS. |
| **Rotating Wear / RUL** | `server/engine/analyticsEngine.js` | Archard wear volume rate $\dot{V} = K \cdot \frac{W \cdot v}{H}$ (`H = 7 GPa`, 52100 steel) combined with ISO 281:2007 $L_{10h} \propto \frac{1}{n}\left(\frac{C}{P}\right)^p$ (`p = 3` ball, `10/3` roller). |
| **Transformer Aging** | `server/engine/analyticsEngine.js` | IEEE C57.91 / IEC 60076-7 Arrhenius factor $F_{AA} = \exp\!\left(\frac{15000}{383} - \frac{15000}{\Theta_H + 273}\right)$ relative to $110^\circ\text{C}$. |
| **Monte Carlo RUL** | `server/engine/analyticsEngine.js` | Deterministic seeded Mulberry32 PRNG + Box-Muller normal perturbations (`N = 1,000` trials; load `±5%`, ambient `±2 °C`, lube `±8%`, wear `K ±10%`), reporting `mean`, `stdDev`, `P10`, `P50`, `P90`. |
| **2P Weibull** | `server/engine/dspEngine.js` | $F(t) = 1 - e^{-(t/\eta)^\beta}$, $R(t) = 1 - F(t)$, $h(t) = \frac{\beta}{\eta}\left(\frac{t}{\eta}\right)^{\beta-1}$, $B_{10} = \eta(-\ln 0.9)^{1/\beta}$, plus Bernard's median-rank regression `fitWeibull2P()`. Verified `P-101` @ `28,450 h`: `F(t) = 53.2%`, `B10 = 12,282 h`. |

> **Honesty Note on Data Sources:** Live Digital Twin machine telemetry (`P-101`, `CNC-001`, `COMP-201`, `CONV-401`, `XFMR-302`, `ROB-001`) uses physics-grounded **simulated signals** (explicitly tagged `dataSource: "physics-synthesized-waveform"` in `/api/analytics/fft/:id`), whereas **CWRU Real Data Replay** (`/api/cwru/analyze/:id` and the `"CWRU Real Data"` UI toggle) operates directly on **real physical accelerometer waveforms** from the CWRU 2-hp motor test rig.

---

## 3. System Performance & API Benchmarks

### 3.1 Vite Production Bundle (Code-Split)
- **Entry Chunk (`index.js`):** `2.98 kB` (`1.20 kB` gzip) — down from `1,863.46 kB` monolithic bundle (**99.8% smaller initial entry!**)
- **Lazy Vendor & Route Chunks:** `three-vendor` (`588 kB` / `149 kB` gz), `charts-vendor` (`432 kB` / `115 kB` gz), `DigitalTwin` (`227 kB` / `56 kB` gz), `motion-vendor` (`130 kB` / `43 kB` gz), all other routes `8–28 kB`.
- **Total `dist/`:** `67.81 MB` (`64.72 MB` 3D `.glb` assets + `3.09 MB` web app).
- **Build Time:** `10.83 s` (`2708` modules, zero warnings).

### 3.2 Express + SQLite API Latency (15 warmed runs each)

| Endpoint | Method | p50 (ms) | p95 (ms) | Avg (ms) | Payload (B) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `/api/health` | GET | 3.04 | 5.89 | 3.42 | 202 |
| `/api/analytics/curves/P-101` | GET | 1.88 | 2.07 | 1.92 | 2,775 |
| `/api/cwru/segments` | GET | 1.78 | 3.28 | 2.05 | 5,332 |
| `/api/validation/cwru` | GET | 1.91 | 2.61 | 2.10 | 24,702 |
| `/api/predictions` | GET | 2.44 | 2.99 | 2.56 | 15,189 |
| `/api/telemetry/P-101` | GET | 2.66 | 3.50 | 2.87 | 13,172 |
| `/api/factory/overview` | GET | 3.55 | 4.16 | 3.53 | 10,732 |
| `/api/reliability?days=30` | GET | 4.85 | 6.38 | 5.12 | 51,859 |
| `/api/what-if/P-101` (`MC=1000`) | POST | 5.50 | 6.26 | 13.41 | 596 |
| `/api/cwru/analyze/CWRU-130-OR007-0HP` | GET | 5.82 | 9.66 | 6.60 | 21,488 |
| `/api/analytics/fft/P-101` | GET | 6.23 | 10.76 | 6.84 | 4,671 |
| `/api/reliability` (91 days × 6 assets) | GET | 9.29 | 10.87 | 9.49 | 131,791 |

### 3.3 Reproduce All Benchmarks
```bash
npm run build
node --experimental-sqlite scripts/benchmark_suite.mjs
node scripts/benchmark_browser.mjs
```
Results are written to `benchmarks/system_benchmark_results.json`, `benchmarks/cwru_validation_results.json`, and `benchmarks/browser_benchmark_results.json`.

---

## 4. Note on Browser FPS Benchmark Environment
Headless Chromium benchmarks in `scripts/benchmark_browser.mjs` run on **ANGLE SwiftShader** (CPU-only software WebGL rasterizer). Measured DOMContentLoaded (`378 ms`), Load (`380 ms`), cached `P-101` switch (`80 ms`), JS heap stability (`145–221 MB` across all 11 routes, zero leaks), and error counts (`0` console errors, `0` page errors, `0` failed requests) are exact; **for hardware GPU FPS numbers in a journal paper, record Chrome DevTools Frame Rendering Stats on your physical GPU laptop** (e.g., integrated/dedicated GPU) and cite both environments honestly.
