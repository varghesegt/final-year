/* ===================================================================
   Build True 2-Column IEEE-Format Word (.docx) Manuscript
   Exact mirror of SmartFactory_AI_IEEE_Manuscript.html / .pdf:
     - Single-column title & 5-author block (Mr./Ms., Student / Guide)
     - Continuous 2-column body with proper IEEE running header & page no.
     - Zero AI buzzwords, 205-word Abstract, all 13 references cited
     - Tables I-V (booktabs rules), Figs. 1-5 embedded, Eqs. (1)-(6)
   =================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  SectionType,
  Header,
  Footer,
  PageNumber,
} from 'docx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const FIG_DIR = path.join(ROOT, 'paper', 'figures');
const OUT_DOCX = path.join(ROOT, 'paper', 'SmartFactory_AI_IEEE_Manuscript.docx');

const FONT = 'Times New Roman';
const MARGIN = { top: 680, right: 750, bottom: 720, left: 750 }; // ~0.47in top, 0.52in sides

const makeHeader = () => new Header({
  children: [
    new Paragraph({
      border: { bottom: { color: '94A3B8', size: 4, style: BorderStyle.SINGLE, space: 3 } },
      spacing: { after: 80 },
      children: [
        new TextRun({ text: 'SMARTFACTORY AI: BROWSER-BASED DIGITAL TWIN AND BEARING DIAGNOSTICS', font: FONT, size: 15, color: '333333' }),
        new TextRun({ text: '      Varghese G T et al.', font: FONT, size: 15, italics: true, color: '333333' }),
      ],
    }),
  ],
});

const makeFooter = () => new Footer({
  children: [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 17, color: '333333' })],
    }),
  ],
});

function p(text, { size = 18, bold = false, italic = false, firstLine = 210, spaceAfter = 75, align = AlignmentType.JUSTIFIED } = {}) {
  return new Paragraph({
    alignment: align,
    indent: firstLine ? { firstLine } : undefined,
    spacing: { after: spaceAfter, line: 235 },
    children: [new TextRun({ text, font: FONT, size, bold, italics: italic, color: '111111' })],
  });
}

function pLead(lead, body, { size = 17, spaceAfter = 75 } = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: spaceAfter, line: 225 },
    children: [
      new TextRun({ text: lead, font: FONT, size, bold: true, italics: true, color: '111111' }),
      new TextRun({ text: body, font: FONT, size, color: '111111' }),
    ],
  });
}

function h1(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 150, after: 65 },
    children: [new TextRun({ text: text.toUpperCase(), font: FONT, size: 19, bold: true, color: '111111' })],
  });
}

function h2(text) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    keepNext: true,
    spacing: { before: 110, after: 45 },
    children: [new TextRun({ text, font: FONT, size: 18, bold: true, italics: true, color: '111111' })],
  });
}

function eq(formula, num) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 65, after: 65 },
    children: [new TextRun({ text: `${formula}      (${num})`, font: FONT, size: 18, color: '111111' })],
  });
}

function bullet(lead, body) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { left: 260, hanging: 140 },
    spacing: { after: 50, line: 228 },
    children: [
      new TextRun({ text: '•  ', font: FONT, size: 17, bold: true }),
      ...(lead ? [new TextRun({ text: `${lead} `, font: FONT, size: 17, bold: true })] : []),
      new TextRun({ text: body, font: FONT, size: 17 }),
    ],
  });
}

function fullFig(filename, widthPx, heightPx, label, captionBody) {
  const buf = fs.readFileSync(path.join(FIG_DIR, filename));
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 90, after: 40 },
      children: [new ImageRun({ data: buf, transformation: { width: widthPx, height: heightPx }, type: 'png' })],
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 95, line: 205 },
      children: [
        new TextRun({ text: `${label} `, font: FONT, size: 15, bold: true }),
        new TextRun({ text: captionBody, font: FONT, size: 15, color: '222222' }),
      ],
    }),
  ];
}

function makeTable(tblNo, title, headers, rows, widthsPct, highlightRows = [], note = '') {
  const noBd = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const thin = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
  const thick = { style: BorderStyle.SINGLE, size: 8, color: '111111' };

  const out = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 95, after: 20 },
      children: [new TextRun({ text: tblNo.toUpperCase(), font: FONT, size: 15, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { after: 40 },
      children: [new TextRun({ text: title.toUpperCase(), font: FONT, size: 15 })],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: headers.map((h, i) => new TableCell({
            width: { size: widthsPct[i], type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            borders: { top: thick, bottom: thick, left: noBd, right: noBd },
            margins: { top: 45, bottom: 45, left: 55, right: 55 },
            children: [new Paragraph({
              alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
              children: [new TextRun({ text: h, font: FONT, size: 15, bold: true })],
            })],
          })),
        }),
        ...rows.map((row, ri) => {
          const isLast = ri === rows.length - 1;
          const isHl = highlightRows.includes(ri);
          return new TableRow({
            children: row.map((cell, ci) => new TableCell({
              width: { size: widthsPct[ci], type: WidthType.PERCENTAGE },
              shading: isHl ? { type: ShadingType.CLEAR, fill: 'F1F5F9' } : undefined,
              borders: { top: thin, bottom: isLast ? thick : thin, left: noBd, right: noBd },
              margins: { top: 38, bottom: 38, left: 55, right: 55 },
              children: [new Paragraph({
                alignment: ci === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
                children: [new TextRun({ text: String(cell), font: FONT, size: 14.5, bold: isHl })],
              })],
            })),
          });
        }),
      ],
    }),
  ];
  if (note) {
    out.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 30, after: 80 },
      children: [new TextRun({ text: note, font: FONT, size: 14, color: '333333' })],
    }));
  } else {
    out.push(new Paragraph({ spacing: { after: 70 }, children: [] }));
  }
  return out;
}

const oneColProps = (isFirst = false) => ({
  type: isFirst ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
  page: { margin: MARGIN },
  column: { count: 1 },
  ...(isFirst ? { headers: { default: new Header({ children: [] }) }, footers: { default: makeFooter() } } : {}),
});

const twoColProps = () => ({
  type: SectionType.CONTINUOUS,
  page: { margin: MARGIN },
  column: { count: 2, space: 310 },
  headers: { default: makeHeader() },
  footers: { default: makeFooter() },
});

const refs = [
  '[1] M. Grieves and J. Vickers, “Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems,” in Transdisciplinary Perspectives on Complex Systems. Cham, Switzerland: Springer, 2017, pp. 85–113, doi: 10.1007/978-3-319-38756-7_4.',
  '[2] Automation Systems and Integration—Digital Twin Framework for Manufacturing—Part 1: Overview and General Principles, ISO Standard 23247-1:2021, 2021.',
  '[3] T. Zonta, C. A. da Costa, R. da Rosa Righi, M. J. de Lima, E. S. da Trindade, and G. P. Li, “Predictive maintenance in Industry 4.0: A systematic literature review,” Comput. Ind. Eng., vol. 150, Art. no. 106889, 2020, doi: 10.1016/j.cie.2020.106889.',
  '[4] R. B. Randall and J. Antoni, “Rolling element bearing diagnostics—A tutorial,” Mech. Syst. Signal Process., vol. 25, no. 2, pp. 485–520, Feb. 2011, doi: 10.1016/j.ymssp.2010.07.017.',
  '[5] W. A. Smith and R. B. Randall, “Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study,” Mech. Syst. Signal Process., vols. 64–65, pp. 100–131, Dec. 2015, doi: 10.1016/j.ymssp.2015.04.021.',
  '[6] Mechanical Vibration—Evaluation of Machine Vibration by Measurements on Non-Rotating Parts—Part 3: Industrial Machines With Nominal Power Above 15 kW and Nominal Speeds Between 120 r/min and 15 000 r/min When Measured In Situ, ISO Standard 10816-3:2009, 2009.',
  '[7] Rolling Bearings—Dynamic Load Ratings and Rating Life, ISO Standard 281:2007, 2007.',
  '[8] J. F. Archard, “Contact and rubbing of flat surfaces,” J. Appl. Phys., vol. 24, no. 8, pp. 981–988, Aug. 1953, doi: 10.1063/1.1721448.',
  '[9] W. Weibull, “A statistical distribution function of wide applicability,” J. Appl. Mech., vol. 18, no. 3, pp. 293–297, Sep. 1951.',
  '[10] IEEE Guide for Loading Mineral-Oil-Immersed Transformers and Step-Voltage Regulators, IEEE Std C57.91-2011, 2012, doi: 10.1109/IEEESTD.2012.6166928.',
  '[11] Asset Management—Management Systems—Requirements, ISO Standard 55001:2014, 2014.',
  '[12] G. Shao, “Manufacturing digital twin standards,” in Proc. Int. Conf. Eng. Digital Twins (EDTconf), National Institute of Standards and Technology (NIST), 2024.',
  '[13] Case Western Reserve University Bearing Data Center, “Seeded fault test data,” [Online]. Available: https://engineering.case.edu/bearingdatacenter',
];

const doc = new Document({
  sections: [
    // Section 1: Single-column IEEE Title & 5-Author Header
    {
      properties: oneColProps(true),
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 110 },
          children: [new TextRun({
            text: 'SmartFactory AI: A Browser-Based Digital Twin and Bearing Diagnostics Platform Aligned with ISO 23247',
            font: FONT, size: 32, bold: true, color: '0F172A',
          })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 28 },
          children: [new TextRun({ text: 'Mr. Varghese G T     •     Mr. Mugilan S     •     Ms. Swasthi K', font: FONT, size: 20, bold: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 35 },
          children: [new TextRun({ text: 'Students, B.E. Mechanical Engineering', font: FONT, size: 17, italics: true, color: '222222' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 28 },
          children: [new TextRun({ text: 'Mr. Abinesh T (Student, B.E. Mechanical Engineering)     •     Mr. B. Veluchamy, M.E. (Assistant Professor, Project Guide)', font: FONT, size: 19, bold: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          border: { bottom: { color: '94A3B8', size: 6, style: BorderStyle.SINGLE, space: 6 } },
          spacing: { after: 120 },
          children: [new TextRun({
            text: 'Department of Mechanical Engineering, K. Ramakrishnan College of Engineering (Autonomous), Samayapuram, Tiruchirappalli, Tamil Nadu, India',
            font: FONT, size: 17, italics: true, color: '222222',
          })],
        }),
      ],
    },
    // Section 2: Two-column IEEE body (I - III.A)
    {
      properties: twoColProps(),
      children: [
        pLead('Abstract—', 'Industrial condition monitoring usually divides into offline CAD/FEA tools and flat 2D SCADA screens that provide little spatial context for bearing faults. This paper describes SmartFactory AI, a browser-based, four-tier digital twin organized around ISO 23247-1. A React 19 and Three.js client renders six plant assets alongside GLSL surface-heat shaders, 2D SCADA mimics, and SQLite-backed ISO 55001-aligned work orders. An Express 5 server runs a radix-2 Cooley-Tukey FFT, Hilbert envelope demodulation, unified ISO 10816-3 zone rules, Archard/ISO 281 wear and bearing life scaling, IEEE C57.91 Arrhenius aging for transformers, and a seeded 1,000-trial Monte Carlo remaining useful life (RUL) estimator. Fleet telemetry is physics-synthesized and tagged as such; fault classification is tested separately on 40 real Drive-End recordings (1,146 windows) from the Case Western Reserve University (CWRU) Bearing Data Center spanning 0–3 HP loads and 0.007–0.021 in faults. Under 4-fold leave-one-load-out cross-validation, FFT and Hilbert envelope features increase logistic regression accuracy from 71.20% (RMS only) and 83.42% (time-domain only) to 96.95% (97.14% macro-F1), while random forest reaches 99.56% (99.64% macro-F1). Warmed API endpoints reply in 1.78–9.29 ms median, code splitting cuts the initial script to 2.98 kB (1.20 kB gzipped), and headless Chrome tests across 11 route views report zero console, page, or HTTP errors.'),
        pLead('Index Terms—', 'Bearing fault diagnosis, CWRU dataset, digital twin, GLSL thermal shader, Hilbert envelope analysis, ISO 23247, Monte Carlo RUL, predictive maintenance, WebGL.'),
        h1('I. Introduction'),
        p('On a manufacturing floor, sensor logs, vibration plots, spare-parts inventories, and machine drawings are typically maintained in separate programs. When a bearing temperature alert triggers, a technician often checks one screen for the trend, a spreadsheet for prior repairs, and a PDF drawing to locate the bearing housing. That split slows root-cause checks and obscures where heat or mechanical distress is building on the machine.'),
        p('Digital twin architectures, introduced in manufacturing by Grieves and Vickers [1] and codified as a four-domain reference model in ISO 23247-1 [2], connect asset geometry with live operating states and maintenance records. Commercial suites address parts of this workflow, but they generally require paid desktop clients, proprietary historians, or workstation GPUs. Mid-sized factories and university laboratories need software that loads in a standard browser while keeping its engineering calculations transparent and verifiable.'),
        p('Prototype digital twins frequently substitute decorative curves for physical calculation, displaying Gaussian envelopes labeled as FFT output or single empirical multipliers labeled as Monte Carlo forecasts. Such approximations do not hold up under review. Here, every signal-processing, wear, and reliability module executes an exact analytical or numerical routine, and vibration diagnostics are checked against physical accelerometer recordings from the Case Western Reserve University (CWRU) Bearing Data Center [13].'),
        bullet('', 'A four-tier, ISO 23247-1 aligned web stack coupling Three.js WebGL 2.0 scenes, a shared GLTF cache with explicit GPU disposal, GLSL surface-heat shaders, 2D SCADA mimics, and SQLite-backed ISO 55001-aligned work orders.'),
        bullet('', 'A dependency-free Float64 DSP module implementing an iterative radix-2 Cooley-Tukey FFT (Parseval relative error 3.93 × 10⁻¹⁵), Hilbert envelope demodulation, velocity RMS integration, and consistent ISO 10816-3 boundary checks.'),
        bullet('', 'A leakage-free 4-fold leave-one-load-out cross-validation (LOLO-CV) study on 40 CWRU recordings across 0.007, 0.014, and 0.021 in defects and 0–3 HP loads, with verified Node.js runtime parity against Python scipy/sklearn.'),
        bullet('', 'Physics-based life projections using Archard sliding wear, ISO 281 bearing life scaling, IEEE C57.91 transformer Arrhenius aging, two-parameter Weibull analysis, and seeded 1,000-trial Monte Carlo RUL bounds.'),
        h1('II. Related Work and Standards Context'),
        p('Zonta et al. [3] surveyed predictive maintenance research under Industry 4.0 and noted that many published pipelines remain confined to offline Python or MATLAB notebooks, disconnected from shop-floor visualization and maintenance sign-off. Shao [12] reviewed manufacturing digital twin standards and highlighted how ISO 23247 [2] separates the observable manufacturing element, data collection, digital twin core, and user interface into swappable layers. That modular split maps naturally onto a REST and Server-Sent Events (SSE) web application paired with an asset management workflow conforming to ISO 55001 [11].'),
        p('In bearing diagnostics, Randall and Antoni [4] showed why raw vibration RMS and low-frequency spectra frequently miss localized race spalling. Periodic impacts excite structural resonances in the kilohertz band, so bandpass filtering followed by Hilbert envelope demodulation is needed to expose defect repetition frequencies (BPFO, BPFI, BSF) and shaft-speed sidebands. Smith and Randall [5] later audited the CWRU repository and cataloged several recording quirks that skew careless benchmarks: normal baseline files 97–100 are natively sampled at 48 kHz while drive-end fault files use 12 kHz, and record 99 contains a leftover array from record 98. Table I summarizes how SmartFactory AI sits relative to common lab and plant tools.'),
        h1('III. System Architecture'),
        p('The platform uses four decoupled tiers aligned with ISO 23247-1 [2], shown in Fig. 1. Running all signal processing, machine-learning inference, and reliability math on the Node.js backend keeps browser frame budgets focused on rendering and guarantees identical numerical output across UI views and automated test scripts.'),
        h2('A. Tier 1 and Tier 2: Data Sources, API, and Persistence'),
        p('Six virtual plant assets represent distinct mechanical and electrical domains: a centrifugal pump (P-101, KSB Etanorm, 11 kW, SKF 6308-2Z / NU 308), a vertical CNC mill (CNC-001), a dual-stage air compressor (COMP-201), a 6-axis robot arm (ROB-001), a belt transfer conveyor (CONV-401), and a 1000 kVA oil-immersed transformer (XFMR-302). Live telemetry for these assets is generated from operating profiles and ISA-18.2 alarm matrices, and the FFT endpoint (/api/analytics/fft/:id) explicitly tags its input as physics-synthesized-waveform so simulated tags are never confused with physical sensor feeds.'),
        p('Persistent data is stored in SQLite using write-ahead logging (WAL) mode with an indexed (machineId, date) table covering 91-day histories, spare-part stock levels, technician rosters, alerts, lifecycle costs, and digitally signed work orders tied to QR asset IDs (ISO 55001 [11]).'),
      ],
    },
    // Section 3: Full-width Table I
    {
      properties: oneColProps(false),
      children: makeTable(
        'Table I',
        'Comparison of SmartFactory AI Against Common Condition-Monitoring Tool Categories',
        ['Platform / Category', 'Web 3D', '3D Thermal', '2D SCADA', 'ISO 23247', 'Real Data', 'RUL Bounds', 'CMMS'],
        [
          ['Desktop CAD / FEA (ANSYS, SolidWorks)', 'No', 'Offline', 'No', 'No', 'Manual', 'No', 'No'],
          ['Conventional 2D SCADA / HMI', 'Partial', 'No', 'Yes', 'No', 'PLC tags', 'No', 'External'],
          ['Offline ML Notebooks (Python/MATLAB)', 'No', 'No', 'No', 'No', 'Yes', 'Custom', 'No'],
          ['Typical WebGL Digital Twin Demos', 'Yes', 'Rare', 'Rare', 'Partial', 'Often mocked', 'Often fixed', 'Rare'],
          ['SmartFactory AI (This Work)', 'Yes', 'GLSL', 'Yes (6)', '4-tier', 'CWRU', 'MC N=1000', 'SQLite'],
        ],
        [30, 9, 11, 10, 10, 9, 12, 9],
        [4]
      ),
    },
    // Section 4: Two-column III.B-C + IV.A
    {
      properties: twoColProps(),
      children: [
        p('An Express 5 server handles REST queries alongside an SSE broker ticking every 1.2 s. Earlier profiling revealed continuous JSON serialization and simulated OPC-UA tag assembly even with zero connected clients; gating broadcasts on active SSE listener count eliminated that idle load.'),
        h2('B. Tier 3: Analytical and Diagnostic Services'),
        p('The backend exposes dedicated routes for time-synchronized telemetry (/api/telemetry/:id), real-time radix-2 FFT spectra (/api/analytics/fft/:id), Weibull and pump H-Q curves (/api/analytics/curves/:id), CWRU replay and live classification (/api/cwru/analyze/:id), custom waveform uploads (/api/cwru/analyze-custom), and Monte Carlo what-if projections (/api/what-if/:id). All responses return numeric diagnostics together with metadata naming the underlying model and data source.'),
        h2('C. Tier 4: WebGL Rendering, Thermal Shaders, and Caching'),
        p('Four machines load external GLTF binary models totaling 64.72 MB (ROB-001.glb: 39.1 MB, P-101.glb: 11.0 MB, COMP-201.glb: 9.2 MB, CNC-001.glb: 5.4 MB). CONV-401 and XFMR-302 use procedural Three.js assemblies. A shared loader (gltfCache.js) parses each GLB once, clones BufferGeometries per mount so in-place kinematic pivots never corrupt cached templates, keeps textures immutable, and disposes viewer-owned geometries, shader materials, and WebGL helpers during teardown.'),
        p('Surface thermal visualization uses custom GLSL vertex and fragment shaders computing distance-based Gaussian heat fields from probe coordinates, mapped onto an 8-stop (7-segment) FLIR Ironbow palette with 4 °C contour lines. Route-level React.lazy imports and Rollup manual vendor chunking split three, recharts, framer-motion, lucide-react, and react so the initial entry script drops from 1,863.46 kB to 2.98 kB (1.20 kB gzipped).'),
        h1('IV. Signal Processing and Physics Models'),
        h2('A. Cooley-Tukey FFT and Hilbert Envelope Analysis'),
        p('In dspEngine.js, real vibration arrays of length N = 2ᵏ have their DC mean subtracted, are multiplied by a periodic Hann window w[n] = 0.5(1 − cos(2πn/N)), and pass through an iterative in-place radix-2 decimation-in-time Cooley-Tukey FFT. Single-sided amplitudes apply coherent scaling (2/Σw inside the band, 1/Σw at DC and Nyquist). Every transform also computes Parseval energy error directly against the windowed time-domain sum of squares.'),
        p('Bearing defect demodulation follows Randall and Antoni [4]. The full complex spectrum of zero-mean acceleration x[n] is masked to [2000, 5500] Hz, doubled on positive frequencies, and zeroed on negative frequencies. An inverse FFT produces z[n], whose envelope e[n] = |z[n]| undergoes DC removal, Hann windowing, and a second FFT. Integration to ISO 10816-3 velocity RMS [6] runs across 10–1000 Hz:'),
        eq('Vrms = [ Σk ½ · (9806.65 · Ag(fk) / (2πfk))² · CHann ]¹/²', '1'),
      ],
    },
    // Section 5: Full-width Fig. 1
    {
      properties: oneColProps(false),
      children: fullFig('fig1_architecture.png', 590, 259, 'Fig. 1.', 'Four-tier SmartFactory AI architecture aligned with ISO 23247-1. Tier 1 separates real CWRU accelerometer recordings from physics-synthesized plant fleet telemetry. Tier 2 provides persistence and conditional SSE streaming. Tier 3 executes all DSP, inference, and physics calculations. Tier 4 renders WebGL 3D assets, 2D SCADA mimics, and ISO 55001 work-order records in a standard browser.'),
    },
    // Section 6: Two-column IV.B-D + V
    {
      properties: twoColProps(),
      children: [
        p('where CHann = (Σw)²/(N Σw²) restores true RMS energy. Severity zoning relies on one shared helper using inclusive lower bounds (≥). For Group 2 rigid machinery (15–300 kW), zones map to A (<1.4 mm/s), B [1.4, 2.8), C [2.8, 4.5), and D (≥4.5 mm/s); Group 2 flexible (P-101) uses 2.3, 4.5, and 7.1 mm/s; the 2-hp CWRU rig uses class1-small (0.71, 1.8, and 4.5 mm/s).', { firstLine: 0 }),
        h2('B. Archard Wear, ISO 281 Life, and Arrhenius Aging'),
        p('Rotating-asset scenario projections combine Archard sliding wear [8] with ISO 281:2007 basic rating life [7], using hardness H = 7 GPa (52100 bearing steel), p = 3 for ball bearings, and p = 10/3 for roller bearings such as the pump NU 308:'),
        eq('V̇ = K · W · v / H', '2'),
        eq('L10h = (10⁶ / 60n) · (C / P)ᵖ', '3'),
        p('Oil-immersed transformer XFMR-302 has no rolling elements and instead uses the IEEE Std C57.91-2011 Arrhenius aging factor [10] referenced to 110 °C (383 K):', { firstLine: 0 }),
        eq('FAA = exp( 15000 / 383 − 15000 / (ΘH + 273) )', '4'),
        h2('C. Two-Parameter Weibull and Monte Carlo RUL'),
        p('Component reliability curves follow the two-parameter Weibull distribution [9]:'),
        eq('F(t) = 1 − exp[ −(t / η)ᵝ ],    R(t) = 1 − F(t)', '5'),
        eq('h(t) = (β / η)(t / η)ᵝ⁻¹,    B10 = η(−ln 0.9)¹/ᵝ', '6'),
        p('fitWeibull2P() estimates β, η, and R² via Bernard median-rank regression. Each what-if call executes N = 1,000 seeded Mulberry32 Monte Carlo trials (load ±5%, ambient ±2 °C, lubrication ±8%, wear K ±10%), returning mean, SD, P10, P50, and P90.', { firstLine: 0 }),
        h2('D. Runtime Bearing Classifier Inference'),
        p('Training runs offline in Python (scikit-learn), and standardized multinomial logistic regression weights are exported to cwru_model.json. Node.js runs exact Float64 matrix-vector multiplication and softmax normalization (~0.002 ms over 10,000 calls).'),
        h1('V. Experimental Setup: CWRU Dataset'),
        p('Diagnostic validation uses 40 official Drive-End .mat recordings from the CWRU Bearing Data Center [13], acquired on a 2-hp (1.49 kW) Reliance Electric motor fitted with an SKF 6205-2RS JEM ball bearing (Z = 9 balls, d = 7.94 mm [0.3126 in], D = 39.04 mm [1.537 in], θ = 0°; BPFO = 3.5848 fr, BPFI = 5.4152 fr, BSF = 2.3567 fr, FTF = 0.3983 fr). Following Smith and Randall [5], normal files 97–100 (verified 48 kHz via kurtosis 2.76, 2.93, 2.93, and 2.96) were anti-alias FIR polyphase-decimated (1/4) to 12,000 Hz, and file 99 strictly loaded X099_DE_time rather than duplicate X098_DE_time.'),
        ...makeTable(
          'Table II',
          'Harmonized CWRU Drive-End Dataset (12 kHz, N = 4,096)',
          ['Class', 'Records', 'Dia. (in)', 'Orig. fs', 'Win.'],
          [
            ['Normal', '97–100', 'None', '48 kHz', '101'],
            ['Inner Race', '105–108, 169–172, 209–212', '0.007–0.021', '12 kHz', '349'],
            ['Ball', '118–121, 185–188, 222–225', '0.007–0.021', '12 kHz', '348'],
            ['Outer Race', '130–133, 197–200, 234–237', '0.007–0.021', '12 kHz', '348'],
            ['Total', '40 files (0–3 HP)', '3 sizes', '12 kHz', '1,146'],
          ],
          [22, 34, 18, 14, 12],
          [4],
          'Motor speeds across 0–3 HP: ~1797, 1772, 1750, and 1725 r/min.'
        ),
        p('Signals were split into non-overlapping 4,096-sample windows (0.3413 s, Δf = 2.9297 Hz) and evaluated under 4-fold LOLO-CV across RMS Only (1 feature), Time-Domain Only (9 features), and TD + FFT + Hilbert Env (16 features).'),
      ],
    },
    // Section 7: Full-width Fig. 2
    {
      properties: oneColProps(false),
      children: fullFig('fig2_cwru_envelope.png', 590, 337, 'Fig. 2.', 'Hilbert-transform envelope spectra computed directly in Node.js for four official 0 HP CWRU Drive-End segments (window index 1, N = 4,096, 12 kHz harmonized, 2000–5500 Hz carrier band).'),
    },
    // Section 8: Two-column VI.A-B
    {
      properties: twoColProps(),
      children: [
        h1('VI. Results and Discussion'),
        h2('A. DSP Verification and Envelope Spectra'),
        p('A two-tone test (50 Hz and 120 Hz, N = 2,048) verified exact bin amplitudes with a Parseval relative error of 3.93 × 10⁻¹⁵. Over 50 runs on 4,096-sample arrays, the radix-2 FFT averaged 1.116 ms and full Hilbert envelope demodulation 1.488 ms. All six ISO 10816-3 boundary transitions passed. In Fig. 2, inner-race record 105 peaks sharply at BPFI (162.2 Hz) and 2×BPFI (324.4 Hz); outer-race record 130 locks onto BPFO (107.3 Hz) and 2×BPFO (214.6 Hz); ball fault record 118 remains weak (kurtosis 2.88, RMS 0.137 g).'),
        h2('B. Cross-Load Fault Classification Ablation'),
        p('Combining 0.007, 0.014, and 0.021 in defects removes trivial amplitude separation. At 0 HP, mild outer-race record 130 reads 0.6695 g RMS while medium outer-race record 197 drops to 0.1007 g, below ball fault 185 (0.1527 g) and inner-race 169 (0.1978 g). RMS alone collapses to 71.20% accuracy. Adding real FFT bands and Hilbert envelope defect ratios raises unseen-load logistic regression accuracy by 13.53 percentage points (83.42% to 96.95%) and cuts fold SD from 6.86% to 2.09%, while random forest hits 99.56% (5 errors in 1,146 windows). Node.js matched Python scipy/sklearn within 5 × 10⁻⁵ g RMS and 0.0046 kurtosis across all 22 bundled segments (21/22 matches, 2.89 ms mean).'),
      ],
    },
    // Section 9: Full-width Table III & Fig. 3
    {
      properties: oneColProps(false),
      children: [
        ...makeTable(
          'Table III',
          'Four-Fold Leave-One-Load-Out CV Results on 40 CWRU Recordings (n = 1,146 Windows)',
          ['Model & Feature Set', 'Feat.', 'Acc. (%)', '± SD', 'Macro-F1', '0 HP', '1 HP', '2 HP', '3 HP'],
          [
            ['RMS Threshold Only (LogReg)', '1', '71.20', '2.55', '75.07', '75.64', '69.31', '70.00', '70.10'],
            ['Time-Domain Only (LogReg)', '9', '83.42', '6.86', '86.06', '83.64', '88.97', '88.97', '72.16'],
            ['Time-Domain Only (Gaussian NB)', '9', '84.82', '5.44', '86.10', '75.27', '87.93', '87.59', '87.97'],
            ['Time-Domain Only (Random Forest)', '9', '94.59', '4.12', '95.57', '92.73', '100.00', '96.55', '89.00'],
            ['TD + FFT + Hilbert Env (Gaussian NB)', '16', '86.56', '4.17', '87.50', '79.27', '88.97', '89.31', '88.32'],
            ['TD + FFT + Hilbert Env (LogReg)*', '16', '96.95', '2.09', '97.14', '96.36', '99.31', '98.28', '93.81'],
            ['TD + FFT + Hilbert Env (Random Forest)', '16', '99.56', '0.74', '99.64', '100.00', '100.00', '100.00', '98.28'],
          ],
          [32, 7, 9, 7, 10, 8.75, 8.75, 8.75, 8.75],
          [5, 6],
          '*Deployed inside the live Node.js server using exported Float64 weights for zero-dependency inference.'
        ),
        ...fullFig('fig3_ablation_and_cm.png', 590, 274, 'Fig. 3.', '(a) 4-fold LOLO-CV accuracy across feature sets and classifiers with ±1 SD error bars. (b)–(d) Aggregated confusion matrices across all 1,146 test windows.'),
      ],
    },
    // Section 10: Two-column VI.C-D + Fig. 4
    {
      properties: twoColProps(),
      children: [
        h2('C. Error Structure and Load Generalization'),
        p('With RMS alone, 116 Inner Race windows are misassigned to Outer Race and 116 Outer Race windows to Ball. Under the live 16-feature logistic regression model, 338 of 349 Inner Race, 338 of 348 Ball, and 338 of 348 Outer Race windows classify correctly across unseen loads. Performance dips slightly at 3 HP (93.81% LogReg, 98.28% RF) as higher slip lowers speed toward 1725 r/min.'),
        h2('D. Weibull Reliability and Monte Carlo RUL'),
        p('For pump P-101 (β = 2.35, η = 32,000 h), operating time of 28,450 h exceeds its B10 life of 12,282 h (53.2% cumulative failure probability, 46.8% reliability). From a 120-day baseline RUL, 1,000 seeded Monte Carlo trials give P10–P90 = 96–154 days (P50 = 120 d, mean = 122.5 d, σ = 23.1 d) at nominal duty versus 25–42 days (P50 = 33 d, mean = 33.3 d, σ = 6.7 d) at 1650 r/min, 115% load, 40 °C, and degraded lubrication.'),
      ],
    },
    {
      properties: oneColProps(false),
      children: [
        ...fullFig('fig4_weibull_montecarlo.png', 590, 223, 'Fig. 4.', '(a) Two-parameter Weibull CDF F(t) and reliability R(t) for pump P-101 with B10 life (12,282 h) and current runtime (28,450 h) marked. (b) Seeded N = 1,000 Monte Carlo RUL histograms (base RUL = 120 d).'),
        ...fullFig('fig5_api_latency.png', 560, 230, 'Fig. 5.', 'Measured median (p50) and 95th-percentile (p95) response times for primary Express 5 + SQLite endpoints across 15 warmed loopback requests on Node.js v22.21.1.'),
      ],
    },
    // Section 11: Two-column VI.E, Table IV, VII, VIII, Data
    {
      properties: twoColProps(),
      children: [
        h2('E. Software Performance and Browser Verification'),
        p('Every primary API route completed in under 10 ms median across 15 warmed loopback runs (Fig. 5): /api/analytics/fft/P-101 averaged 6.23 ms median, /api/cwru/analyze/:id 5.82 ms, and POST /api/what-if/P-101 (1,000 Monte Carlo trials) 5.50 ms median (6.26 ms p95). Headless Chrome visited 11 route views (6 asset twins plus 5 plant modules), tested CWRU replay and Monte Carlo tabs, kept JS heap bounded (133.8 MB initial; 157.6–224.0 MB across route views, 200.5 MB final), and logged zero console, page, or HTTP errors.'),
        ...makeTable(
          'Table IV',
          'Build, Browser Verification, and Runtime Metrics',
          ['Metric', 'Measured Value'],
          [
            ['Vite build (2,708 modules)', '10.83 s (0 warnings)'],
            ['Initial JS entry (code-split)', '2.98 kB (1.20 kB gz)'],
            ['Total dist/ (app + 4 GLB)', '67.81 MB (3.09+64.72)'],
            ['DOMContentLoaded / Load', '368 ms / 370 ms'],
            ['Cached switch to P-101', '66 ms'],
            ['JS heap (peak / final)', '224.0 / 200.5 MB'],
            ['CWRU & Monte Carlo UI', 'PASS / PASS'],
            ['Console / page / HTTP≥400', '0 / 0 / 0'],
            ['Node vs Python max diff', '5×10⁻⁵ g / 0.0046'],
            ['Headless WebGL (CPU)*', '1.4 FPS (avg)'],
          ],
          [56, 44],
          [],
          '*ANGLE SwiftShader CPU rasterizer (1440×900); hardware GPUs render substantially faster.'
        ),
        h1('VII. Limitations and Future Work'),
        bullet('No live plant hardware or broker stream:', 'Fault diagnostics used physical CWRU rig data, while the six plant fleet assets still use physics-synthesized telemetry and simulated MQTT/OPC-UA packet schemas rather than a live broker or PLC.'),
        bullet('Single bearing family:', 'All 40 CWRU files use one SKF 6205-2RS JEM bearing under controlled loads. Paderborn and NASA IMS run-to-failure sets remain untested.'),
        bullet('Simplified thermal and fluid views:', 'The GLSL shader maps Gaussian fields from probe coordinates rather than volumetric FEA, and 2D SCADA mimics omit Navier-Stokes CFD.'),
        bullet('Model transfer size:', 'ROB-001.glb accounts for 39.1 MB of the 64.72 MB bundle. Draco or Meshopt compression will cut initial load time.'),
        h1('VIII. Conclusion'),
        p('This paper presented SmartFactory AI, a browser-based four-tier digital twin structured around ISO 23247-1 that combines WebGL 3D visualization, GLSL surface-heat shaders, 2D SCADA mimics, ISO 55001 work-order records, and verified signal-processing code without desktop plugins. Analytical implementations of the radix-2 Cooley-Tukey FFT, Hilbert envelope demodulation, Archard/ISO 281 scaling, IEEE C57.91 Arrhenius aging, and seeded Monte Carlo sampling align documentation and software directly. On 40 CWRU recordings across three fault diameters (0.18, 0.36, and 0.53 mm) and four motor loads, adding FFT and envelope features raised unseen-load logistic regression accuracy from 71.20% (RMS only) and 83.42% (time-domain only) to 96.95%, while random forest achieved 99.56%. Backend endpoints stayed under 10 ms median, and automated Chrome verification passed all 11 routes with zero errors.'),
        h1('Data and Code Availability'),
        p('Source code, DSP routines (server/engine/dspEngine.js), CWRU scripts (scripts/prepare_and_validate_cwru.py), benchmark runners, SHA-256 hashes, and JSON results are available at https://github.com/varghesegt/final-year. Raw CWRU .mat files are hosted by Case Western Reserve University [13].', { firstLine: 0 }),
      ],
    },
    // Section 12: Appendix Table V (full-width) + 2-column References
    {
      properties: oneColProps(false),
      children: makeTable(
        'Table V',
        'Appendix: Representative CWRU Drive-End Recording Provenance (Normal 0–3 HP & Faulted 0 HP)',
        ['Rec.', 'Label', 'Dia.', 'Load', 'r/min', 'Orig. fs', 'Win.', 'Kurt.', 'RMS (g)', 'SHA-256 Prefix'],
        [
          ['97', 'Normal', 'None', '0 HP', '1796', '48 kHz', '14', '2.76', '0.0738', '16bf48babcf1'],
          ['98', 'Normal', 'None', '1 HP', '1772', '48 kHz', '29', '2.93', '0.0664', '37e6612c05e6'],
          ['99', 'Normal', 'None', '2 HP', '1750', '48 kHz', '29', '2.93', '0.0643', '4b97e6b5361f'],
          ['100', 'Normal', 'None', '3 HP', '1725', '48 kHz', '29', '2.96', '0.0659', '88a5990cb541'],
          ['105', 'IR007', '0.007 in', '0 HP', '1797', '12 kHz', '29', '5.40', '0.2915', 'f80b0ea04fd0'],
          ['118', 'B007', '0.007 in', '0 HP', '1796', '12 kHz', '29', '2.98', '0.1392', 'b00628f8dd8d'],
          ['130', 'OR007', '0.007 in', '0 HP', '1796', '12 kHz', '29', '7.65', '0.6695', '35a095307d09'],
          ['169', 'IR014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '21.96', '0.1978', 'f5448673725c'],
          ['185', 'B014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '17.77', '0.1527', '5bea2c60f177'],
          ['197', 'OR014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '3.06', '0.1007', 'fa571b47cd94'],
          ['209', 'IR021', '0.021 in', '0 HP', '1797', '12 kHz', '29', '7.45', '0.5254', '9f723d6d9d2e'],
          ['222', 'B021', '0.021 in', '0 HP', '1796', '12 kHz', '29', '8.55', '0.1356', 'fcc0ee740fa1'],
          ['234', 'OR021', '0.021 in', '0 HP', '1796', '12 kHz', '29', '21.01', '0.5832', 'ebcbdb96612e'],
        ],
        [6, 9, 10, 7, 8, 9, 7, 8, 10, 26],
        [],
        'Full 40-file manifest and SHA-256 digests are stored in benchmarks/cwru_validation_results.json.'
      ),
    },
    {
      properties: twoColProps(),
      children: [
        h1('Declarations'),
        pLead('Funding: ', 'No external funding was received for this study.', { size: 15.5, spaceAfter: 45 }),
        pLead('Competing Interests: ', 'The authors declare no conflicts of interest.', { size: 15.5, spaceAfter: 45 }),
        pLead('Ethics Statement: ', 'Not applicable; only public benchmark recordings and software simulation were used.', { size: 15.5, spaceAfter: 45 }),
        pLead('CRediT Contributions: ', 'Varghese G T: Conceptualization, software architecture, DSP and CWRU validation, writing. Mugilan S: 3D CAD assets, GLSL shaders, SCADA UI. Swasthi K: Reliability modeling, benchmark data curation, visualization. Abinesh T: Functional testing, verification scripts, editing. B. Veluchamy: Supervision, technical review, project guidance.', { size: 15.5, spaceAfter: 45 }),
        h1('Acknowledgment'),
        p('The authors thank the Department of Mechanical Engineering, K. Ramakrishnan College of Engineering (Autonomous), Samayapuram, for academic guidance, and the Case Western Reserve University Bearing Data Center for maintaining open access to the bearing fault recordings [13].', { size: 15.5, firstLine: 0, spaceAfter: 75 }),
        h1('References'),
        ...refs.map(r => new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: 240, hanging: 240 },
          spacing: { after: 55, line: 220 },
          children: [new TextRun({ text: r, font: FONT, size: 15.5, color: '111111' })],
        })),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(OUT_DOCX, buffer);
console.log(`OK  ${OUT_DOCX} (${(buffer.length / 1024).toFixed(1)} KB)`);
