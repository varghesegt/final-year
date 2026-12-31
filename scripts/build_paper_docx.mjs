/* ===================================================================
   Build Publication-Ready True 2-Column IEEE Word (.docx) Manuscript
   Strict OOXML & IEEEtran compliance:
     - A4 (11906 x 16838 twips), balanced margins (top/bot 1008, L/R 864)
     - Header/footer offsets 432 twips (< top/bottom margin: zero overlap)
     - titlePage set ONLY on Section 1 (first-page header suppressed cleanly)
     - Right-aligned tab stop at CONTENT_W in running header + centered PAGE footer
     - Borderless 5-author grid (explicit insideH/insideV = NONE)
     - Fixed DXA columnWidths on every table (Word, Docs, LibreOffice safe)
     - Proper booktabs rules (top/header/bottom) with zero unwanted vertical lines
     - Borderless 2-cell equation tables with real italic/sub/sup OOXML runs
     - Proper IEEE reference italics and strict [1]-[13] citation order
     - Strict integer half-point font sizes (<w:sz>), en-US language tag
     - Zero AI buzzwords, zero em-dashes, no unnecessary prose hyphens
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
  TableLayoutType,
  WidthType,
  BorderStyle,
  ShadingType,
  SectionType,
  Header,
  Footer,
  PageNumber,
  TabStopType,
  VerticalAlign,
  PageOrientation,
  ColumnBreak,
} from 'docx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const FIG_DIR = path.join(ROOT, 'paper', 'figures');
const OUT_DOCX = path.join(ROOT, 'paper', 'SmartFactory_AI_IEEE_Manuscript.docx');

const FONT = 'Times New Roman';
const MONO = 'Courier New';

// A4 geometry in twips (1 inch = 1440 twips)
const PAGE_W = 11906;
const PAGE_H = 16838;
const MARGIN_TOP = 1008;    // 0.70 in
const MARGIN_BOT = 1008;    // 0.70 in
const MARGIN_LEFT = 864;    // 0.60 in
const MARGIN_RIGHT = 864;   // 0.60 in
const HDR_DIST = 432;       // 0.30 in (strictly < top margin)
const FTR_DIST = 432;       // 0.30 in (strictly < bottom margin)
const CONTENT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT; // 10178 twips = 7.07 in
const COL_GAP = 360;        // 0.25 in gutter
const COL_W = Math.floor((CONTENT_W - COL_GAP) / 2);   // 4909 twips = 3.41 in

const MARGIN_OBJ = {
  top: MARGIN_TOP,
  right: MARGIN_RIGHT,
  bottom: MARGIN_BOT,
  left: MARGIN_LEFT,
  header: HDR_DIST,
  footer: FTR_DIST,
  gutter: 0,
};

const NO_BD = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
// Explicitly set insideHorizontal/insideVertical (docx v9 key names) so no viewer draws gridlines
const NO_BORDERS = {
  top: NO_BD,
  bottom: NO_BD,
  left: NO_BD,
  right: NO_BD,
  insideHorizontal: NO_BD,
  insideVertical: NO_BD,
};
const THIN_BD = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
const THICK_BD = { style: BorderStyle.SINGLE, size: 8, color: '111111' };
const MID_BD = { style: BorderStyle.SINGLE, size: 6, color: '111111' };

const BODY_LINE = 246;      // ~1.025x uniform IEEE leading for 9 pt Times New Roman
const INDENT_1EM = 200;     // ~10 pt standard IEEEtran paragraph indent

const makeHeader = () => new Header({
  children: [
    new Paragraph({
      tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
      border: { bottom: { color: '94A3B8', size: 4, style: BorderStyle.SINGLE, space: 3 } },
      spacing: { before: 0, after: 0 },
      children: [
        new TextRun({ text: 'SMARTFACTORY AI: BROWSER BASED DIGITAL TWIN AND BEARING DIAGNOSTICS', font: FONT, size: 15, color: '334155' }),
        new TextRun({ text: '\tVarghese G T et al.', font: FONT, size: 15, italics: true, color: '334155' }),
      ],
    }),
  ],
});

const emptyHeader = () => new Header({
  children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: [] })],
});

const makeFooter = () => new Footer({
  children: [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0 },
      children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '334155' })],
    }),
  ],
});

const oneColSection = (children, isFirst = false) => {
  const props = {
    type: isFirst ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
    page: {
      size: { width: PAGE_W, height: PAGE_H, orientation: PageOrientation.PORTRAIT },
      margin: MARGIN_OBJ,
    },
    column: { count: 1 },
  };
  if (isFirst) props.titlePage = true;
  return {
    properties: props,
    headers: isFirst
      ? { first: emptyHeader(), default: makeHeader() }
      : { default: makeHeader() },
    footers: isFirst
      ? { first: makeFooter(), default: makeFooter() }
      : { default: makeFooter() },
    children,
  };
};

const twoColSection = (children) => ({
  properties: {
    type: SectionType.CONTINUOUS,
    page: {
      size: { width: PAGE_W, height: PAGE_H, orientation: PageOrientation.PORTRAIT },
      margin: MARGIN_OBJ,
    },
    column: { count: 2, space: COL_GAP, equalWidth: true },
  },
  headers: { default: makeHeader() },
  footers: { default: makeFooter() },
  children,
});

// Helper to convert run descriptor objects to TextRun instances (strict integer <w:sz>)
function toRuns(runs, defaultSz = 18) {
  return runs.map(r => new TextRun({
    text: r.t,
    font: r.mono ? MONO : FONT,
    size: r.sz ?? (r.mono ? Math.max(14, defaultSz - 3) : defaultSz),
    bold: Boolean(r.b),
    italics: Boolean(r.i),
    subScript: Boolean(r.sub),
    superScript: Boolean(r.sup),
    color: r.color || '111111',
  }));
}

function p(text, { size = 18, bold = false, italic = false, firstLine = INDENT_1EM, spaceBefore = 0, spaceAfter = 68, align = AlignmentType.JUSTIFIED, line = BODY_LINE } = {}) {
  return new Paragraph({
    alignment: align,
    indent: firstLine ? { firstLine } : undefined,
    spacing: { before: spaceBefore, after: spaceAfter, line },
    children: [new TextRun({ text, font: FONT, size, bold, italics: italic, color: '111111' })],
  });
}

function pRuns(runs, { firstLine = 0, spaceBefore = 0, spaceAfter = 68, align = AlignmentType.JUSTIFIED, line = BODY_LINE, size = 18 } = {}) {
  return new Paragraph({
    alignment: align,
    indent: firstLine ? { firstLine } : undefined,
    spacing: { before: spaceBefore, after: spaceAfter, line },
    children: toRuns(runs, size),
  });
}

function h1(text, { spaceBefore = 156, spaceAfter = 56, align = AlignmentType.CENTER } = {}) {
  return new Paragraph({
    alignment: align,
    keepNext: true,
    spacing: { before: spaceBefore, after: spaceAfter, line: 230 },
    children: [new TextRun({ text: text.toUpperCase(), font: FONT, size: 19, bold: true, color: '111111' })],
  });
}

function h2(text, { spaceBefore = 104, spaceAfter = 40 } = {}) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    keepNext: true,
    spacing: { before: spaceBefore, after: spaceAfter, line: 225 },
    children: [new TextRun({ text, font: FONT, size: 18, bold: true, italics: true, color: '111111' })],
  });
}

function bullet(lead, bodyRuns) {
  const kids = [new TextRun({ text: '•  ', font: FONT, size: 17, bold: true, color: '111111' })];
  if (lead) kids.push(new TextRun({ text: `${lead} `, font: FONT, size: 17, bold: true, color: '111111' }));
  if (Array.isArray(bodyRuns)) {
    kids.push(...toRuns(bodyRuns, 17));
  } else {
    kids.push(new TextRun({ text: bodyRuns, font: FONT, size: 17, color: '111111' }));
  }
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { left: 220, hanging: 130 },
    spacing: { before: 8, after: 44, line: 232 },
    children: kids,
  });
}

// Borderless 2-cell IEEE equation block sized exactly to a single column (4909 twips)
function eqBlock(runs, num) {
  const eqW = COL_W - 440;
  const numW = 440;
  return new Table({
    width: { size: COL_W, type: WidthType.DXA },
    columnWidths: [eqW, numW],
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: eqW, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 48, bottom: 48, left: 20, right: 20 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: toRuns(runs, 18),
              }),
            ],
          }),
          new TableCell({
            width: { size: numW, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 48, bottom: 48, left: 0, right: 0 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: `(${num})`, font: FONT, size: 17, color: '111111' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

// Borderless 5-author IEEE title grid (exact centered layout in Word/Docs/LibreOffice)
function authorGrid() {
  const w3 = Math.floor(CONTENT_W / 3);
  const w3Last = CONTENT_W - w3 * 2;
  const w2 = Math.floor(CONTENT_W / 2);
  const w2Last = CONTENT_W - w2;

  const cell = (name, role, widthDxa) => new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    borders: NO_BORDERS,
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 32, bottom: 32, left: 40, right: 40 },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 14 },
        children: [new TextRun({ text: name, font: FONT, size: 20, bold: true, color: '111111' })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [new TextRun({ text: role, font: FONT, size: 16, italics: true, color: '222222' })],
      }),
    ],
  });

  return [
    new Table({
      width: { size: CONTENT_W, type: WidthType.DXA },
      columnWidths: [w3, w3, w3Last],
      layout: TableLayoutType.FIXED,
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell('Mr. Varghese G T', 'Student, B.E. Mechanical Engineering', w3),
            cell('Mr. Mugilan S', 'Student, B.E. Mechanical Engineering', w3),
            cell('Ms. Swasthi K', 'Student, B.E. Mechanical Engineering', w3Last),
          ],
        }),
      ],
    }),
    new Table({
      width: { size: CONTENT_W, type: WidthType.DXA },
      columnWidths: [w2, w2Last],
      layout: TableLayoutType.FIXED,
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell('Mr. Abinesh T', 'Student, B.E. Mechanical Engineering', w2),
            cell('Mr. B. Veluchamy, M.E.', 'Assistant Professor (Project Guide)', w2Last),
          ],
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      border: { bottom: { color: '94A3B8', size: 6, style: BorderStyle.SINGLE, space: 6 } },
      spacing: { before: 42, after: 110 },
      children: [new TextRun({
        text: 'Department of Mechanical Engineering, K. Ramakrishnan College of Engineering (Autonomous), Samayapuram, Tiruchirappalli, Tamil Nadu, India',
        font: FONT, size: 16, italics: true, color: '222222',
      })],
    }),
  ];
}

// Exact aspect-ratio PNG figure with hanging IEEE caption
function fullFig(filename, widthPx, heightPx, label, captionBody) {
  const buf = fs.readFileSync(path.join(FIG_DIR, filename));
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 120, after: 44 },
      children: [new ImageRun({ data: buf, transformation: { width: widthPx, height: heightPx }, type: 'png' })],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { before: 0, after: 108, line: 212 },
      children: [
        new TextRun({ text: `${label} `, font: FONT, size: 16, bold: true, color: '111111' }),
        ...(Array.isArray(captionBody)
          ? toRuns(captionBody, 16)
          : [new TextRun({ text: captionBody, font: FONT, size: 16, color: '222222' })]),
      ],
    }),
  ];
}

// Strict fixed-DXA booktabs table (zero vertical lines; cells may be string or run array)
function makeTable(totalWidthDxa, tblNo, title, headers, rows, pctWidths, alignMap, highlightRows = [], note = '') {
  const colWidths = pctWidths.map(pct => Math.floor((totalWidthDxa * pct) / 100));
  colWidths[colWidths.length - 1] += totalWidthDxa - colWidths.reduce((a, b) => a + b, 0);

  const cellRuns = (val, bold, sz) => {
    if (Array.isArray(val)) {
      return toRuns(val.map(r => ({ ...r, b: r.b ?? bold, sz: r.sz ?? (r.mono ? 14 : sz) })), sz);
    }
    return [new TextRun({ text: String(val), font: FONT, size: sz, bold, color: '111111' })];
  };

  const out = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 128, after: 18 },
      children: [new TextRun({ text: tblNo.toUpperCase(), font: FONT, size: 16, bold: true, color: '111111' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 0, after: 42 },
      children: [new TextRun({ text: title, font: FONT, size: 15, bold: false, italics: true, color: '111111' })],
    }),
    new Table({
      width: { size: totalWidthDxa, type: WidthType.DXA },
      columnWidths: colWidths,
      layout: TableLayoutType.FIXED,
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: headers.map((h, i) => new TableCell({
            width: { size: colWidths[i], type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
            borders: { top: THICK_BD, bottom: MID_BD, left: NO_BD, right: NO_BD },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 44, bottom: 44, left: 46, right: 46 },
            children: [new Paragraph({
              alignment: alignMap[i] || AlignmentType.CENTER,
              spacing: { before: 0, after: 0, line: 196 },
              children: cellRuns(h, true, 15),
            })],
          })),
        }),
        ...rows.map((row, ri) => {
          const isLast = ri === rows.length - 1;
          const isHl = highlightRows.includes(ri);
          return new TableRow({
            cantSplit: true,
            children: row.map((cell, ci) => new TableCell({
              width: { size: colWidths[ci], type: WidthType.DXA },
              shading: isHl ? { type: ShadingType.CLEAR, fill: 'F1F5F9' } : undefined,
              borders: { top: THIN_BD, bottom: isLast ? THICK_BD : THIN_BD, left: NO_BD, right: NO_BD },
              verticalAlign: VerticalAlign.CENTER,
              margins: { top: 38, bottom: 38, left: 46, right: 46 },
              children: [new Paragraph({
                alignment: alignMap[ci] || AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: 194 },
                children: cellRuns(cell, isHl, 15),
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
      spacing: { before: 30, after: 108, line: 196 },
      children: Array.isArray(note)
        ? toRuns(note.map(r => ({ ...r, color: r.color || '334155', sz: r.sz ?? (r.mono ? 13 : 14) })), 14)
        : [new TextRun({ text: note, font: FONT, size: 14, color: '334155' })],
    }));
  } else {
    out.push(new Paragraph({ spacing: { before: 0, after: 88 }, children: [] }));
  }
  return out;
}

const L = AlignmentType.LEFT;
const C = AlignmentType.CENTER;
const R = AlignmentType.RIGHT;

// Strict IEEE references in EXACT order of first citation in the text ([1]..[13])
// Italicized journal, book, conference, and standard titles; official titles retained.
const refs = [
  [
    { t: '[1] M. Grieves and J. Vickers, “Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems,” in ' },
    { t: 'Transdisciplinary Perspectives on Complex Systems', i: true },
    { t: '. Cham, Switzerland: Springer, 2017, pp. 85–113, doi: 10.1007/978-3-319-38756-7_4.' },
  ],
  [
    { t: '[2] ' },
    { t: 'Automation Systems and Integration: Digital Twin Framework for Manufacturing, Part 1: Overview and General Principles', i: true },
    { t: ', ISO Standard 23247-1:2021, 2021.' },
  ],
  [
    { t: '[3] Case Western Reserve University Bearing Data Center, “Seeded fault test data,” [Online]. Available: https://engineering.case.edu/bearingdatacenter' },
  ],
  [
    { t: '[4] T. Zonta, C. A. da Costa, R. da Rosa Righi, M. J. de Lima, E. S. da Trindade, and G. P. Li, “Predictive maintenance in Industry 4.0: A systematic literature review,” ' },
    { t: 'Comput. Ind. Eng.', i: true },
    { t: ', vol. 150, Art. no. 106889, 2020, doi: 10.1016/j.cie.2020.106889.' },
  ],
  [
    { t: '[5] G. Shao, “Manufacturing digital twin standards,” in ' },
    { t: 'Proc. Int. Conf. Eng. Digital Twins (EDTconf)', i: true },
    { t: ', National Institute of Standards and Technology (NIST), 2024.' },
  ],
  [
    { t: '[6] ' },
    { t: 'Asset Management: Management Systems: Requirements', i: true },
    { t: ', ISO Standard 55001:2014, 2014.' },
  ],
  [
    { t: '[7] R. B. Randall and J. Antoni, “Rolling element bearing diagnostics: A tutorial,” ' },
    { t: 'Mech. Syst. Signal Process.', i: true },
    { t: ', vol. 25, no. 2, pp. 485–520, Feb. 2011, doi: 10.1016/j.ymssp.2010.07.017.' },
  ],
  [
    { t: '[8] W. A. Smith and R. B. Randall, “Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study,” ' },
    { t: 'Mech. Syst. Signal Process.', i: true },
    { t: ', vols. 64–65, pp. 100–131, Dec. 2015, doi: 10.1016/j.ymssp.2015.04.021.' },
  ],
  [
    { t: '[9] ' },
    { t: 'Mechanical Vibration: Evaluation of Machine Vibration by Measurements on Non-Rotating Parts, Part 3: Industrial Machines With Nominal Power Above 15 kW and Nominal Speeds Between 120 r/min and 15 000 r/min When Measured In Situ', i: true },
    { t: ', ISO Standard 10816-3:2009, 2009.' },
  ],
  [
    { t: '[10] J. F. Archard, “Contact and rubbing of flat surfaces,” ' },
    { t: 'J. Appl. Phys.', i: true },
    { t: ', vol. 24, no. 8, pp. 981–988, Aug. 1953, doi: 10.1063/1.1721448.' },
  ],
  [
    { t: '[11] ' },
    { t: 'Rolling Bearings: Dynamic Load Ratings and Rating Life', i: true },
    { t: ', ISO Standard 281:2007, 2007.' },
  ],
  [
    { t: '[12] ' },
    { t: 'IEEE Guide for Loading Mineral-Oil-Immersed Transformers and Step-Voltage Regulators', i: true },
    { t: ', IEEE Std C57.91-2011, 2012, doi: 10.1109/IEEESTD.2012.6166928.' },
  ],
  [
    { t: '[13] W. Weibull, “A statistical distribution function of wide applicability,” ' },
    { t: 'J. Appl. Mech.', i: true },
    { t: ', vol. 18, no. 3, pp. 293–297, Sep. 1951.' },
  ],
];

const doc = new Document({
  creator: 'Varghese G T, Mugilan S, Swasthi K, Abinesh T, B. Veluchamy',
  title: 'SmartFactory AI: A Browser Based Digital Twin and Bearing Diagnostics Platform Aligned with ISO 23247',
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 18, color: '111111', language: { value: 'en-US' } },
      },
    },
  },
  sections: [
    // 1. Title & 5-Author Header (single column, header suppressed on p. 1)
    oneColSection([
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 105, line: 270 },
        children: [new TextRun({
          text: 'SmartFactory AI: A Browser Based Digital Twin and Bearing Diagnostics Platform Aligned with ISO 23247',
          font: FONT, size: 36, bold: true, color: '0F172A',
        })],
      }),
      ...authorGrid(),
    ], true),

    // 2. Two-column body: Abstract, Keywords, I, II, III.A
    twoColSection([
      pRuns([
        { t: 'Abstract: ', b: true, i: true, sz: 17 },
        { t: 'Industrial condition monitoring usually divides into offline CAD/FEA tools and flat 2D SCADA screens that provide little spatial context for bearing faults. This paper describes SmartFactory AI, a web based four tier digital twin organized around ISO 23247-1. A React 19 and Three.js client renders six plant assets alongside GLSL surface heat shaders, 2D SCADA mimics, and SQLite work orders aligned with ISO 55001. An Express 5 server runs a radix 2 Cooley-Tukey FFT, Hilbert envelope demodulation, unified ISO 10816-3 zone rules, Archard and ISO 281 wear and bearing life scaling, IEEE C57.91 Arrhenius aging for transformers, and a seeded 1,000 trial Monte Carlo remaining useful life (RUL) estimator. Fleet telemetry is physics synthesized and tagged as such on the FFT route; fault classification is tested separately on 40 real Drive End recordings (1,146 windows) from the Case Western Reserve University (CWRU) Bearing Data Center spanning 0 to 3 HP loads and 0.007 to 0.021 in faults. Under 4 fold leave one load out cross validation, FFT and Hilbert envelope features increase logistic regression accuracy from 71.20% (RMS only) and 83.42% (time domain only) to 96.95% (97.14% macro F1), while random forest reaches 99.56% (99.64% macro F1). Warmed API endpoints reply in 1.78 to 9.29 ms median, code splitting cuts the initial script to 2.98 kB (1.20 kB gzipped), and headless Chrome tests across 11 route views report zero console, page, or HTTP errors.', sz: 17 },
      ], { spaceAfter: 60, line: 222 }),
      pRuns([
        { t: 'Keywords: ', b: true, i: true, sz: 17 },
        { t: 'Bearing fault diagnosis, CWRU dataset, digital twin, GLSL thermal shader, Hilbert envelope analysis, ISO 23247, Monte Carlo RUL, predictive maintenance, WebGL.', sz: 17 },
      ], { spaceAfter: 82, line: 222 }),

      h1('I. Introduction', { spaceBefore: 86 }),
      p('On a manufacturing floor, sensor logs, vibration plots, spare parts inventories, and machine drawings are typically maintained in separate programs. When a bearing temperature alert triggers, a technician checks one screen for the trend, a spreadsheet for prior repairs, and a PDF drawing to locate the bearing housing. That split slows root cause checks and obscures where heat or mechanical distress is building on the machine.'),
      p('Digital twin architectures, introduced in manufacturing by Grieves and Vickers [1] and codified as a four domain reference model in ISO 23247-1 [2], connect asset geometry with live operating states and maintenance records. Commercial suites cover parts of this workflow, but they generally require paid desktop clients, proprietary historians, or workstation GPUs. Mid sized factories and university laboratories need software that loads in a standard browser while keeping its engineering calculations transparent and verifiable.'),
      p('Prototype digital twins frequently substitute decorative curves for physical calculation, displaying Gaussian envelopes labeled as FFT output or single empirical multipliers labeled as Monte Carlo forecasts. Such approximations do not hold up under review. Here, every signal processing, wear, and reliability module executes an exact analytical or numerical routine, and vibration diagnostics are checked against physical accelerometer recordings from the Case Western Reserve University (CWRU) Bearing Data Center [3].'),
      bullet('', 'A four tier, ISO 23247-1 aligned web stack coupling Three.js WebGL 2.0 scenes, a shared GLTF cache with explicit GPU disposal, GLSL surface heat shaders, 2D SCADA mimics, and SQLite work orders aligned with ISO 55001.'),
      bullet('', [
        { t: 'A dependency free Float64 DSP module implementing an iterative radix 2 Cooley-Tukey FFT (Parseval relative error 3.93 × 10' },
        { t: '−15', sup: true },
        { t: '), Hilbert envelope demodulation, velocity RMS integration, and consistent ISO 10816-3 boundary checks.' },
      ]),
      bullet('', [
        { t: 'A leakage free 4 fold leave one load out cross validation (LOLO CV) study on 40 CWRU recordings across 0.007, 0.014, and 0.021 in defects and 0 to 3 HP loads, with verified Node.js runtime parity against Python ' },
        { t: 'scipy', mono: true },
        { t: ' and ' },
        { t: 'sklearn', mono: true },
        { t: '.' },
      ]),
      bullet('', 'Physics based life projections using Archard sliding wear, ISO 281 bearing life scaling, IEEE C57.91 transformer Arrhenius aging, two parameter Weibull analysis, and seeded 1,000 trial Monte Carlo RUL bounds.'),

      h1('II. Related Work and Standards Context'),
      p('Zonta et al. [4] surveyed predictive maintenance research under Industry 4.0 and noted that many published pipelines remain confined to offline Python or MATLAB notebooks, disconnected from shop floor visualization and maintenance sign off. Shao [5] reviewed manufacturing digital twin standards and highlighted how ISO 23247 [2] separates the observable manufacturing element, data collection, digital twin core, and user interface into swappable layers. That modular split maps naturally onto a REST and Server Sent Events (SSE) web application paired with a maintenance workflow aligned with ISO 55001 [6].'),
      p('In bearing diagnostics, Randall and Antoni [7] showed why raw vibration RMS and low frequency spectra frequently miss localized race spalling. Periodic impacts excite structural resonances in the kilohertz band, so bandpass filtering followed by Hilbert envelope demodulation is needed to expose defect repetition frequencies (BPFO, BPFI, BSF) and shaft speed sidebands. Smith and Randall [8] later audited the CWRU repository and cataloged several recording quirks that skew careless benchmarks: normal baseline files 97 to 100 are natively sampled at 48 kHz while drive end fault files use 12 kHz, and record 99 contains a leftover array from record 98. Table I summarizes how SmartFactory AI compares with common lab and plant tools.'),

      h1('III. System Architecture'),
      p('The platform uses four decoupled tiers aligned with ISO 23247-1 [2], shown in Fig. 1. Running all signal processing, machine learning inference, and reliability math on the Node.js backend keeps browser frame budgets focused on rendering and guarantees identical numerical output across UI views and automated test scripts.'),
      h2('A. Tier 1 and Tier 2: Data Sources, API, and Persistence'),
      pRuns([
        { t: 'Six virtual plant assets represent distinct mechanical and electrical domains: a centrifugal pump (P-101, KSB Etanorm, 11 kW, SKF 6308-2Z / NU 308), a vertical CNC mill (CNC-001), a dual stage air compressor (COMP-201), a 6 axis robot arm (ROB-001), a belt transfer conveyor (CONV-401), and a 1000 kVA oil immersed transformer (XFMR-302). Live telemetry is generated from operating profiles and ISA-18.2 alarm matrices, and the FFT endpoint (' },
        { t: '/api/analytics/fft/:id', mono: true },
        { t: ') explicitly tags its input as ' },
        { t: 'physics-synthesized-waveform', mono: true },
        { t: ' so simulated tags are never confused with physical sensor feeds.' },
      ], { firstLine: INDENT_1EM }),
      pRuns([
        { t: 'Persistent data is stored in SQLite using write ahead logging (WAL) mode with an indexed ' },
        { t: '(machineId, date)', mono: true },
        { t: ' table covering 91 day histories, spare part stock levels, technician rosters, alerts, lifecycle costs, and digitally signed work orders tied to QR asset IDs (aligned with ISO 55001 [6]).' },
      ], { firstLine: INDENT_1EM }),
    ]),

    // 3. Full-width Table I
    oneColSection(
      makeTable(
        CONTENT_W,
        'Table I',
        'Comparison of SmartFactory AI Against Common Condition Monitoring Tool Categories',
        ['Platform / Category', 'Web 3D', '3D Thermal', '2D SCADA', 'ISO 23247', 'Real Data', 'RUL Bounds', 'CMMS'],
        [
          ['Desktop CAD / FEA (ANSYS, SolidWorks)', 'No', 'Offline', 'No', 'No', 'Manual', 'No', 'No'],
          ['Conventional 2D SCADA / HMI', 'Partial', 'No', 'Yes', 'No', 'PLC tags', 'No', 'External'],
          ['Offline ML Notebooks (Python / MATLAB)', 'No', 'No', 'No', 'No', 'Yes', 'Custom', 'No'],
          ['Typical WebGL Digital Twin Demos', 'Yes', 'Rare', 'Rare', 'Partial', 'Often mocked', 'Often fixed', 'Rare'],
          ['SmartFactory AI (This Work)', 'Yes', 'GLSL', 'Yes (6)', '4 tier', 'CWRU', 'MC N = 1000', 'SQLite'],
        ],
        [30, 8, 10, 10, 9, 12, 12, 9],
        [L, C, C, C, C, C, C, C],
        [4]
      )
    ),

    // 4. Two-column III.B-C + IV.A
    twoColSection([
      p('An Express 5 server handles REST queries alongside an SSE broker ticking every 1.2 s. Earlier profiling revealed continuous JSON serialization and simulated OPC-UA tag assembly even with zero connected clients; gating broadcasts on active SSE listener count eliminated that idle load.'),
      h2('B. Tier 3: Analytical and Diagnostic Services'),
      pRuns([
        { t: 'The backend exposes dedicated routes for telemetry (' },
        { t: '/api/telemetry/:id', mono: true, sz: 13 },
        { t: '), radix 2 FFT spectra (' },
        { t: '/api/analytics/fft/:id', mono: true, sz: 13 },
        { t: '), Weibull and pump head flow curves (' },
        { t: '/api/analytics/curves/:id', mono: true, sz: 13 },
        { t: '), CWRU replay (' },
        { t: '/api/cwru/analyze/:id', mono: true, sz: 13 },
        { t: '), waveform uploads (' },
        { t: '/api/cwru/analyze-custom', mono: true, sz: 13 },
        { t: '), and Monte Carlo projections (' },
        { t: '/api/what-if/:id', mono: true, sz: 13 },
        { t: '). Each JSON response pairs numeric diagnostics with model and source metadata.' },
      ], { firstLine: INDENT_1EM, align: AlignmentType.LEFT }),
      h2('C. Tier 4: WebGL Rendering, Thermal Shaders, and Caching'),
      pRuns([
        { t: 'Four machines load external GLTF binary models totaling 64.72 MB (ROB-001.glb: 39.1 MB, P-101.glb: 11.0 MB, COMP-201.glb: 9.2 MB, CNC-001.glb: 5.4 MB). CONV-401 and XFMR-302 use procedural Three.js assemblies. A shared loader (' },
        { t: 'gltfCache.js', mono: true },
        { t: ') parses each GLB once, clones BufferGeometries per mount so in place kinematic pivots never corrupt cached templates, keeps textures immutable, and disposes viewer owned geometries, shader materials, and WebGL helpers on teardown.' },
      ], { firstLine: INDENT_1EM }),
      pRuns([
        { t: 'Surface thermal visualization uses custom GLSL vertex and fragment shaders computing distance based Gaussian heat fields from probe coordinates, mapped onto an 8 stop (7 segment) FLIR Ironbow palette with 4 °C contour lines. Route level ' },
        { t: 'React.lazy', mono: true },
        { t: ' imports and Rollup manual vendor chunking split ' },
        { t: 'three', mono: true },
        { t: ', ' },
        { t: 'recharts', mono: true },
        { t: ', ' },
        { t: 'framer-motion', mono: true },
        { t: ', ' },
        { t: 'lucide-react', mono: true },
        { t: ', and ' },
        { t: 'react', mono: true },
        { t: ' so the initial entry script drops from 1,863.46 kB to 2.98 kB (1.20 kB gzipped).' },
      ], { firstLine: INDENT_1EM }),
      h1('IV. Signal Processing and Physics Models'),
      h2('A. Cooley-Tukey FFT and Hilbert Envelope Analysis'),
      pRuns([
        { t: 'In ' },
        { t: 'dspEngine.js', mono: true },
        { t: ', real vibration arrays of length ' },
        { t: 'N', i: true },
        { t: ' = 2' },
        { t: 'k', i: true, sup: true },
        { t: ' have their DC mean subtracted, are multiplied by a periodic Hann window ' },
        { t: 'w', i: true },
        { t: '[' },
        { t: 'n', i: true },
        { t: '] = 0.5(1 − cos(2π' },
        { t: 'n', i: true },
        { t: '/' },
        { t: 'N', i: true },
        { t: ')), and pass through an iterative in place radix 2 decimation in time Cooley-Tukey FFT. Single sided amplitudes apply coherent scaling (2/Σ' },
        { t: 'w', i: true },
        { t: ' inside the band, 1/Σ' },
        { t: 'w', i: true },
        { t: ' at DC and Nyquist). Every transform computes Parseval energy error directly against the windowed time domain sum of squares.' },
      ], { firstLine: INDENT_1EM }),
      pRuns([
        { t: 'Bearing defect demodulation follows Randall and Antoni [7]. The complex spectrum of zero mean acceleration ' },
        { t: 'x', i: true },
        { t: '[' },
        { t: 'n', i: true },
        { t: '] is masked to [2000, 5500] Hz, doubled on positive frequencies, and zeroed on negative frequencies. An inverse FFT produces the analytic signal ' },
        { t: 'z', i: true },
        { t: '[' },
        { t: 'n', i: true },
        { t: '], whose envelope ' },
        { t: 'e', i: true },
        { t: '[' },
        { t: 'n', i: true },
        { t: '] = |' },
        { t: 'z', i: true },
        { t: '[' },
        { t: 'n', i: true },
        { t: ']| undergoes DC removal, Hann windowing, and a second FFT. Integration to ISO 10816-3 velocity RMS [9] runs across 10 to 1000 Hz:' },
      ], { firstLine: INDENT_1EM }),
      eqBlock([
        { t: 'V', i: true }, { t: 'rms', sub: true },
        { t: ' = [ Σ' }, { t: 'k', i: true, sub: true },
        { t: ' ½ (9806.65 ' }, { t: 'A', i: true }, { t: 'g', i: true, sub: true },
        { t: '(' }, { t: 'f', i: true }, { t: 'k', i: true, sub: true },
        { t: ') / (2π' }, { t: 'f', i: true }, { t: 'k', i: true, sub: true },
        { t: '))' }, { t: '2', sup: true }, { t: ' · ' },
        { t: 'C', i: true }, { t: 'Hann', sub: true }, { t: ' ]' }, { t: '1/2', sup: true },
      ], '1'),
    ]),

    // 5. Full-width Fig. 1 (exact aspect ratio 1960x860 = 2.2791)
    oneColSection(
      fullFig('fig1_architecture.png', 656, 288, 'Fig. 1.', 'Four tier SmartFactory AI architecture aligned with ISO 23247-1. Tier 1 separates real CWRU accelerometer recordings from physics synthesized plant fleet telemetry. Tier 2 provides SQLite persistence, simulated MQTT/OPC-UA schemas, and conditional SSE streaming. Tier 3 executes all DSP, inference, and physics calculations. Tier 4 renders WebGL 3D assets, 2D SCADA mimics, and ISO 55001 aligned work orders.')
    ),

    // 6. Two-column IV.B-D + V
    twoColSection([
      pRuns([
        { t: 'where ' },
        { t: 'C', i: true }, { t: 'Hann', sub: true },
        { t: ' = (Σ' }, { t: 'w', i: true }, { t: ')' }, { t: '2', sup: true },
        { t: ' / (' }, { t: 'N', i: true }, { t: ' Σ' },
        { t: 'w', i: true }, { t: '2', sup: true },
        { t: ') restores true RMS energy. Severity zoning uses one shared helper with inclusive lower bounds (≥). For Group 2 rigid machinery (15 to 300 kW), zones map to A (<1.4 mm/s), B [1.4, 2.8), C [2.8, 4.5), and D (≥4.5 mm/s). Group 2 flexible (P-101, labeled Class II / Flexible Base in ' },
        { t: 'industrialDatasets.js', mono: true },
        { t: ') uses 2.3, 4.5, and 7.1 mm/s; the 2 hp CWRU rig uses ' },
        { t: 'class1-small', mono: true },
        { t: ' (0.71, 1.8, and 4.5 mm/s). ISO 10816-3:2009 formally covers machines above 15 kW; P-101 (11 kW) applies the Group 2 flexible limits configured in its dataset profile.' },
      ], { firstLine: 0 }),
      h2('B. Archard Wear, ISO 281 Life, and Arrhenius Aging'),
      pRuns([
        { t: 'Rotating asset projections combine Archard sliding wear [10] with ISO 281:2007 basic rating life [11]. Given normal load ' },
        { t: 'W', i: true },
        { t: ' (N), sliding speed ' },
        { t: 'v', i: true },
        { t: ' (m/s), hardness ' },
        { t: 'H', i: true },
        { t: ' = 7 GPa (52100 bearing steel), and wear coefficient ' },
        { t: 'K', i: true },
        { t: ', volumetric wear rate and fatigue life scale as:' },
      ], { firstLine: INDENT_1EM }),
      eqBlock([
        { t: 'dV', i: true }, { t: ' / ' }, { t: 'dt', i: true },
        { t: ' = ' }, { t: 'K', i: true }, { t: ' · ' }, { t: 'W', i: true },
        { t: ' · ' }, { t: 'v', i: true }, { t: ' / ' }, { t: 'H', i: true },
      ], '2'),
      eqBlock([
        { t: 'L', i: true }, { t: '10h', sub: true }, { t: ' = (10' }, { t: '6', sup: true }, { t: ' / 60' }, { t: 'n', i: true }, { t: ') · (' }, { t: 'C', i: true }, { t: ' / ' }, { t: 'P', i: true }, { t: ')' }, { t: 'p', i: true, sup: true },
      ], '3'),
      pRuns([
        { t: 'using exponent ' },
        { t: 'p', i: true },
        { t: ' = 3 for ball bearings and ' },
        { t: 'p', i: true },
        { t: ' = 10/3 for roller bearings such as the pump NU 308. Lubrication quality adjusts the multiplier across 0.6 (degraded), 1.0 (standard), and 1.35 (synthetic). The combined acceleration weights ISO 281 scaling at 0.7 and the normalized Archard rate at 0.3, with a thermal bias above 35 °C ambient. Oil immersed transformer XFMR-302 has no rolling elements and instead uses the IEEE Std C57.91-2011 Arrhenius aging factor [12] referenced to 110 °C (383 K):' },
      ], { firstLine: 0 }),
      eqBlock([
        { t: 'F', i: true }, { t: 'AA', sub: true }, { t: ' = exp( 15000 / 383 − 15000 / (Θ' }, { t: 'H', i: true, sub: true }, { t: ' + 273) )' },
      ], '4'),
      pRuns([
        { t: 'where hot spot temperature Θ' },
        { t: 'H', i: true, sub: true },
        { t: ' sums ambient temperature, top oil rise 35(' },
        { t: 'L', i: true }, { t: '/' }, { t: 'L', i: true }, { t: '0', sub: true },
        { t: ')' }, { t: '1.6', sup: true },
        { t: ', and winding gradient 23(' },
        { t: 'L', i: true }, { t: '/' }, { t: 'L', i: true }, { t: '0', sub: true },
        { t: ')' }, { t: '1.8', sup: true },
        { t: ' (adjusted by 1.25 for poor and 0.92 for synthetic coolant).' },
      ], { firstLine: 0 }),
      h2('C. Two Parameter Weibull and Monte Carlo RUL'),
      p('Component reliability curves follow the two parameter Weibull distribution [13]:'),
      eqBlock([
        { t: 'F', i: true }, { t: '(' }, { t: 't', i: true }, { t: ') = 1 − exp[ −(' }, { t: 't', i: true }, { t: ' / η)' }, { t: 'β', sup: true }, { t: ' ],  ' },
        { t: 'R', i: true }, { t: '(' }, { t: 't', i: true }, { t: ') = 1 − ' }, { t: 'F', i: true }, { t: '(' }, { t: 't', i: true }, { t: ')' },
      ], '5'),
      eqBlock([
        { t: 'h', i: true }, { t: '(' }, { t: 't', i: true }, { t: ') = (β / η)(' }, { t: 't', i: true }, { t: ' / η)' }, { t: 'β−1', sup: true },
        { t: ',  ' }, { t: 'B', i: true }, { t: '10', sub: true }, { t: ' = η(−ln 0.9)' }, { t: '1/β', sup: true },
      ], '6'),
      pRuns([
        { t: 'fitWeibull2P()', mono: true },
        { t: ' estimates β, η, and ' },
        { t: 'R', i: true }, { t: '2', sup: true },
        { t: ' via Bernard median rank regression, ' },
        { t: 'F', i: true }, { t: 'i', i: true, sub: true },
        { t: ' = (' }, { t: 'i', i: true }, { t: ' − 0.3)/(' }, { t: 'n', i: true }, { t: ' + 0.4). Each what if call runs ' },
        { t: 'N', i: true },
        { t: ' = 1,000 trials using a seeded Mulberry32 generator and Box-Muller normal draws (load ±5%, ambient ±2 °C, lubrication ±8%, wear ' },
        { t: 'K', i: true },
        { t: ' ±10%), returning mean, SD, P10, P50, and P90.' },
      ], { firstLine: 0 }),
      h2('D. Runtime Bearing Classifier Inference'),
      pRuns([
        { t: 'Training runs offline in Python (' },
        { t: 'scikit-learn', mono: true },
        { t: '), and standardized multinomial logistic regression weights are exported to ' },
        { t: 'cwru_model.json', mono: true },
        { t: '. Node.js executes exact Float64 matrix vector multiplication and softmax normalization (~0.002 ms over 10,000 calls).' },
      ], { firstLine: INDENT_1EM }),
      h1('V. Experimental Setup: CWRU Dataset'),
      pRuns([
        { t: 'Diagnostic validation uses 40 official Drive End ' },
        { t: '.mat', mono: true },
        { t: ' recordings from the CWRU Bearing Data Center [3], acquired on a 2 hp (1.49 kW) Reliance Electric motor fitted with an SKF 6205-2RS JEM ball bearing (' },
        { t: 'Z', i: true }, { t: ' = 9 balls, ' },
        { t: 'd', i: true }, { t: ' = 7.94 mm [0.3126 in], ' },
        { t: 'D', i: true }, { t: ' = 39.04 mm [1.537 in], θ = 0°; BPFO = 3.5848 ' },
        { t: 'f', i: true }, { t: 'r', i: true, sub: true },
        { t: ', BPFI = 5.4152 ' },
        { t: 'f', i: true }, { t: 'r', i: true, sub: true },
        { t: ', BSF = 2.3567 ' },
        { t: 'f', i: true }, { t: 'r', i: true, sub: true },
        { t: ', FTF = 0.3983 ' },
        { t: 'f', i: true }, { t: 'r', i: true, sub: true },
        { t: '). Following Smith and Randall [8], normal files 97 to 100 (verified 48 kHz via kurtosis 2.76, 2.93, 2.93, and 2.96) were anti alias FIR polyphase decimated (1/4) to 12,000 Hz, and file 99 strictly loaded ' },
        { t: 'X099_DE_time', mono: true },
        { t: ' rather than duplicate ' },
        { t: 'X098_DE_time', mono: true },
        { t: '.' },
      ], { firstLine: INDENT_1EM }),
      ...makeTable(
        COL_W,
        'Table II',
        'Harmonized CWRU Drive End Dataset (12 kHz, N = 4,096)',
        [
          'Class',
          'Records',
          'Dia. (in)',
          [{ t: 'Orig. ' }, { t: 'f', i: true }, { t: 's', i: true, sub: true }],
          'Win.',
        ],
        [
          ['Normal', '97 to 100', 'None', '48 kHz', '101'],
          ['Inner Race', '105 to 108, 169 to 172, 209 to 212', '0.007 to 0.021', '12 kHz', '349'],
          ['Ball', '118 to 121, 185 to 188, 222 to 225', '0.007 to 0.021', '12 kHz', '348'],
          ['Outer Race', '130 to 133, 197 to 200, 234 to 237', '0.007 to 0.021', '12 kHz', '348'],
          ['Total', '40 files (0 to 3 HP)', '3 sizes', '12 kHz', '1,146'],
        ],
        [18, 36, 22, 13, 11],
        [L, L, C, C, R],
        [4],
        'Outer Race at 6:00 load zone. Motor speeds across 0 to 3 HP: ~1797, 1772, 1750, and 1725 r/min.'
      ),
      p('Signals were split into non overlapping 4,096 sample windows (0.3413 s, Δf = 2.9297 Hz) and tested under 4 fold LOLO CV across three feature sets:'),
      bullet('RMS Only (1 feature):', 'raw acceleration RMS (g).'),
      bullet('Time Domain Only (9 features):', 'RMS, SD, peak, peak to peak, crest factor, skewness, kurtosis, shape factor, and impulse factor.'),
      bullet('TD + FFT + Hilbert Env (16 features):', '6 time domain features, 4 Hann FFT band means (10 to 5800 Hz), envelope RMS, and 5 noise normalized envelope harmonic ratios (1X, 2X, BPFO+2×BPFO, BPFI+2×BPFI, BSF+2×BSF).'),
      pRuns([
        { t: 'Tests ran on Node.js v22.21.1 and Python 3.14.4 (' },
        { t: 'scipy', mono: true }, { t: ' 1.17.1, ' },
        { t: 'numpy', mono: true }, { t: ' 2.4.4, ' },
        { t: 'scikit-learn', mono: true }, { t: ' 1.8.0) on Windows 11. Twenty two real segments (753.5 kB JSON) are bundled for live replay.' },
      ], { firstLine: INDENT_1EM }),
    ]),

    // 7. Full-width Fig. 2 (exact aspect ratio 1960x1120 = 1.75)
    oneColSection(
      fullFig('fig2_cwru_envelope.png', 644, 368, 'Fig. 2.', [
        { t: 'Hilbert transform envelope spectra computed directly in Node.js for four official 0 HP CWRU Drive End segments (window index 1, ' },
        { t: 'N', i: true },
        { t: ' = 4,096, 12 kHz harmonized, 2000 to 5500 Hz carrier band). Dashed vertical guides indicate theoretical SKF 6205-2RS defect frequencies.' },
      ])
    ),

    // 8. Two-column VI.A-B
    twoColSection([
      h1('VI. Results and Discussion'),
      h2('A. DSP Verification and Envelope Spectra'),
      pRuns([
        { t: 'A two tone test (50 Hz and 120 Hz, ' },
        { t: 'N', i: true },
        { t: ' = 2,048) verified exact bin amplitudes with a Parseval relative error of 3.93 × 10' },
        { t: '−15', sup: true },
        { t: '. Over 50 runs on 4,096 sample arrays, the radix 2 FFT averaged 1.116 ms and full Hilbert envelope demodulation 1.488 ms. All six ISO 10816-3 boundary transitions passed. In Fig. 2, inner race record 105 peaks sharply at BPFI (162.2 Hz) and 2×BPFI (324.4 Hz); outer race record 130 locks onto BPFO (107.3 Hz) and 2×BPFO (214.6 Hz); ball fault record 118 remains weak (kurtosis 2.88, RMS 0.137 g).' },
      ], { firstLine: INDENT_1EM }),
      h2('B. Cross Load Fault Classification Ablation'),
      pRuns([
        { t: 'Combining 0.007, 0.014, and 0.021 in defects removes trivial amplitude separation. At 0 HP, mild outer race record 130 reads 0.6695 g RMS while medium outer race record 197 drops to 0.1007 g, below ball fault 185 (0.1527 g) and inner race 169 (0.1978 g). RMS alone collapses to 71.20% accuracy. Adding real FFT bands and Hilbert envelope defect ratios raises unseen load logistic regression accuracy by 13.53 percentage points (83.42% to 96.95%) and cuts fold SD from 6.86% to 2.09%, while random forest hits 99.56% (5 errors in 1,146 windows). Node.js matched Python ' },
        { t: 'scipy', mono: true }, { t: ' and ' }, { t: 'sklearn', mono: true },
        { t: ' within 5 × 10' }, { t: '−5', sup: true },
        { t: ' g RMS and 0.0046 kurtosis across all 22 bundled segments and correctly classified 21 of 22 (95.45%, with CWRU-185-B014-0HP mislabeled as Outer Race at 85.6% confidence) in 2.89 ms mean total time.' },
      ], { firstLine: INDENT_1EM }),
    ]),

    // 9. Full-width Table III & Fig. 3 (exact aspect ratio 1960x910 = 2.1538)
    oneColSection([
      ...makeTable(
        CONTENT_W,
        'Table III',
        'Four Fold Leave One Load Out CV Results on 40 CWRU Recordings (n = 1,146 Windows)',
        ['Model & Feature Set', 'Feat.', 'Acc. (%)', '± SD', 'Macro F1', '0 HP', '1 HP', '2 HP', '3 HP'],
        [
          ['RMS Threshold Only (LogReg)', '1', '71.20', '2.55', '75.07', '75.64', '69.31', '70.00', '70.10'],
          ['Time Domain Only (LogReg)', '9', '83.42', '6.86', '86.06', '83.64', '88.97', '88.97', '72.16'],
          ['Time Domain Only (Gaussian NB)', '9', '84.82', '5.44', '86.10', '75.27', '87.93', '87.59', '87.97'],
          ['Time Domain Only (Random Forest)', '9', '94.59', '4.12', '95.57', '92.73', '100.00', '96.55', '89.00'],
          ['TD + FFT + Hilbert Env (Gaussian NB)', '16', '86.56', '4.17', '87.50', '79.27', '88.97', '89.31', '88.32'],
          ['TD + FFT + Hilbert Env (LogReg)*', '16', '96.95', '2.09', '97.14', '96.36', '99.31', '98.28', '93.81'],
          ['TD + FFT + Hilbert Env (Random Forest)', '16', '99.56', '0.74', '99.64', '100.00', '100.00', '100.00', '98.28'],
        ],
        [32, 7, 9, 7, 10, 8.75, 8.75, 8.75, 8.75],
        [L, R, R, R, R, R, R, R, R],
        [5, 6],
        '*Deployed inside the live Node.js server using exported Float64 weights for zero dependency inference.'
      ),
      ...fullFig('fig3_ablation_and_cm.png', 656, 305, 'Fig. 3.', '(a) 4 fold LOLO CV accuracy across feature sets and classifiers with ±1 SD error bars. (b) to (d) Aggregated confusion matrices across all 1,146 test windows.'),
    ]),

    // 10. Two-column VI.C-D
    twoColSection([
      h2('C. Error Structure and Load Generalization'),
      p('With RMS alone, 116 Inner Race windows are misassigned to Outer Race and 116 Outer Race windows to Ball. Under the live 16 feature logistic regression model, 338 of 349 Inner Race, 338 of 348 Ball, and 338 of 348 Outer Race windows classify correctly across unseen loads. Performance dips slightly at 3 HP (93.81% LogReg, 98.28% RF) as higher slip lowers speed toward 1725 r/min.'),
      h2('D. Weibull Reliability and Monte Carlo RUL'),
      pRuns([
        { t: 'For pump P-101 (β = 2.35, η = 32,000 h), operating time of 28,450 h exceeds its ' },
        { t: 'B', i: true }, { t: '10', sub: true },
        { t: ' life of 12,282 h (53.2% cumulative failure probability, 46.8% reliability). From a 120 day baseline RUL, 1,000 seeded Monte Carlo trials give P10 to P90 = 96 to 154 days (P50 = 120 d, mean = 122.5 d, σ = 23.1 d) at nominal duty (1450 r/min, 100% load, 32 °C, standard lubrication) versus 25 to 42 days (P50 = 33 d, mean = 33.3 d, σ = 6.7 d) at 1650 r/min, 115% load, 40 °C, and degraded lubrication.' },
      ], { firstLine: INDENT_1EM }),
    ]),

    // 11. Full-width Fig. 4 (1960x740 = 2.6486) & Fig. 5 (1800x740 = 2.4324)
    oneColSection([
      ...fullFig('fig4_weibull_montecarlo.png', 656, 248, 'Fig. 4.', [
        { t: '(a) Two parameter Weibull CDF ' },
        { t: 'F', i: true }, { t: '(' }, { t: 't', i: true },
        { t: ') and reliability ' },
        { t: 'R', i: true }, { t: '(' }, { t: 't', i: true },
        { t: ') for pump P-101 with ' },
        { t: 'B', i: true }, { t: '10', sub: true },
        { t: ' life (12,282 h) and current runtime (28,450 h) marked. (b) Seeded ' },
        { t: 'N', i: true },
        { t: ' = 1,000 Monte Carlo RUL histograms (base RUL = 120 d).' },
      ]),
      ...fullFig('fig5_api_latency.png', 632, 260, 'Fig. 5.', 'Measured median (p50) and 95th percentile (p95) response times for primary Express 5 + SQLite endpoints across warmed loopback requests on Node.js v22.21.1 (n = 15 for GET routes; n = 10 for POST /api/what-if/P-101).'),
    ]),

    // 12. Two-column VI.E, Table IV, VII, VIII, Data
    twoColSection([
      h2('E. Software Performance and Browser Verification'),
      pRuns([
        { t: 'Every primary API route completed in under 10 ms median across warmed loopback runs (n = 15 GET; n = 10 POST, Fig. 5): ' },
        { t: '/api/analytics/fft/P-101', mono: true }, { t: ' averaged 6.23 ms median, ' },
        { t: '/api/cwru/analyze/:id', mono: true }, { t: ' 5.82 ms, and ' },
        { t: 'POST /api/what-if/P-101', mono: true },
        { t: ' (1,000 Monte Carlo trials) 5.50 ms median (6.26 ms p95). Headless Chrome visited 11 route views (6 asset twins plus 5 plant modules), tested CWRU replay and Monte Carlo tabs, kept JS heap bounded (133.8 MB initial; 157.6 to 224.0 MB across route views, 200.5 MB final), and logged zero console, page, or HTTP errors.' },
      ], { firstLine: INDENT_1EM }),
      ...makeTable(
        COL_W,
        'Table IV',
        'Build, Browser Verification, and Runtime Metrics',
        ['Metric', 'Measured Value'],
        [
          ['Vite build (2,708 modules)', '10.83 s (0 warnings)'],
          ['Initial JS entry (code split)', '2.98 kB (1.20 kB gz)'],
          ['Total dist/ (app + 4 GLB)', '67.81 MB (3.09 + 64.72)'],
          ['DOMContentLoaded / Load', '368 ms / 370 ms'],
          ['Cached switch to P-101', '66 ms'],
          ['JS heap (peak / final)', '224.0 / 200.5 MB'],
          ['CWRU & Monte Carlo UI', 'PASS / PASS'],
          ['Console / page / HTTP ≥ 400', '0 / 0 / 0'],
          ['Node vs Python max diff', [{ t: '5 × 10' }, { t: '−5', sup: true }, { t: ' g / 0.0046' }]],
          ['Headless WebGL (CPU)*', '1.4 FPS (avg)'],
        ],
        [56, 44],
        [L, R],
        [],
        '*ANGLE SwiftShader CPU rasterizer (1440×900); hardware GPUs render faster.'
      ),
      h1('VII. Limitations and Future Work', { spaceBefore: 140 }),
      bullet('No live plant hardware or broker stream:', 'Fault diagnostics used physical CWRU rig data, while the six plant fleet assets still use physics synthesized telemetry and simulated MQTT/OPC-UA schemas rather than a live broker or PLC.'),
      bullet('Single bearing family:', 'All 40 CWRU files use one SKF 6205-2RS JEM bearing under controlled loads. Paderborn and NASA IMS run to failure sets remain untested.'),
      bullet('Simplified thermal and fluid views:', 'The GLSL shader maps Gaussian fields from probe coordinates rather than volumetric FEA, and 2D SCADA mimics omit Navier-Stokes CFD.'),
      bullet('Model transfer size:', 'ROB-001.glb accounts for 39.1 MB of the 64.72 MB bundle. Draco or Meshopt compression will cut initial load time.'),
      h1('VIII. Conclusion'),
      p('This paper presented SmartFactory AI, a browser based four tier digital twin structured around ISO 23247-1 that combines WebGL 3D visualization, GLSL surface heat shaders, 2D SCADA mimics, ISO 55001 aligned work order records, and verified signal processing code without desktop plugins. Analytical implementations of the radix 2 Cooley-Tukey FFT, Hilbert envelope demodulation, Archard and ISO 281 scaling, IEEE C57.91 Arrhenius aging, and seeded Monte Carlo sampling align documentation and software directly. On 40 CWRU recordings across three fault diameters (0.18, 0.36, and 0.53 mm) and four motor loads, adding FFT and envelope features raised unseen load logistic regression accuracy from 71.20% (RMS only) and 83.42% (time domain only) to 96.95%, while random forest achieved 99.56%. Backend endpoints stayed under 10 ms median, and automated Chrome verification passed all 11 route views with zero errors.'),
    ]),

    // 13. Appendix Table V (full-width)
    oneColSection(
      makeTable(
        CONTENT_W,
        'Table V',
        'Appendix: Representative CWRU Drive End Recording Provenance (Normal 0 to 3 HP and Faulted 0 HP)',
        [
          'Rec.',
          'Label',
          'Dia.',
          'Load',
          'r/min',
          [{ t: 'Orig. ' }, { t: 'f', i: true }, { t: 's', i: true, sub: true }],
          'Win.',
          'Kurt.',
          'RMS (g)',
          'SHA-256 Prefix',
        ],
        [
          ['97', 'Normal', 'None', '0 HP', '1796', '48 kHz', '14', '2.76', '0.0738', [{ t: '16bf48babcf1', mono: true }]],
          ['98', 'Normal', 'None', '1 HP', '1772', '48 kHz', '29', '2.93', '0.0664', [{ t: '37e6612c05e6', mono: true }]],
          ['99', 'Normal', 'None', '2 HP', '1750', '48 kHz', '29', '2.93', '0.0643', [{ t: '4b97e6b5361f', mono: true }]],
          ['100', 'Normal', 'None', '3 HP', '1725', '48 kHz', '29', '2.96', '0.0659', [{ t: '88a5990cb541', mono: true }]],
          ['105', 'IR007', '0.007 in', '0 HP', '1797', '12 kHz', '29', '5.40', '0.2915', [{ t: 'f80b0ea04fd0', mono: true }]],
          ['118', 'B007', '0.007 in', '0 HP', '1796', '12 kHz', '29', '2.98', '0.1392', [{ t: 'b00628f8dd8d', mono: true }]],
          ['130', 'OR007', '0.007 in', '0 HP', '1796', '12 kHz', '29', '7.65', '0.6695', [{ t: '35a095307d09', mono: true }]],
          ['169', 'IR014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '21.96', '0.1978', [{ t: 'f5448673725c', mono: true }]],
          ['185', 'B014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '17.77', '0.1527', [{ t: '5bea2c60f177', mono: true }]],
          ['197', 'OR014', '0.014 in', '0 HP', '1796', '12 kHz', '29', '3.06', '0.1007', [{ t: 'fa571b47cd94', mono: true }]],
          ['209', 'IR021', '0.021 in', '0 HP', '1797', '12 kHz', '29', '7.45', '0.5254', [{ t: '9f723d6d9d2e', mono: true }]],
          ['222', 'B021', '0.021 in', '0 HP', '1796', '12 kHz', '29', '8.55', '0.1356', [{ t: 'fcc0ee740fa1', mono: true }]],
          ['234', 'OR021', '0.021 in', '0 HP', '1796', '12 kHz', '29', '21.01', '0.5832', [{ t: 'ebcbdb96612e', mono: true }]],
        ],
        [6, 9, 10, 7, 8, 9, 7, 8, 10, 26],
        [C, L, C, C, R, C, R, R, R, C],
        [],
        [
          { t: 'Full 40 file manifest including 1, 2, and 3 HP faulted records (106 to 108, 119 to 121, 131 to 133, 170 to 172, 186 to 188, 198 to 200, 210 to 212, 223 to 225, 235 to 237) and complete SHA-256 digests are stored in ' },
          { t: 'benchmarks/cwru_validation_results.json', mono: true },
          { t: '.' },
        ]
      )
    ),

    // 14. Balanced two-column References [1]-[10] | [11]-[13] + Declarations + Acknowledgment + Data
    twoColSection([
      h1('References', { spaceBefore: 70, align: AlignmentType.LEFT }),
      ...refs.slice(0, 10).map(rRuns => new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { left: 260, hanging: 260 },
        spacing: { after: 58, line: 218 },
        children: toRuns(rRuns, 15),
      })),
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [new ColumnBreak()],
      }),
      ...refs.slice(10).map((rRuns, i) => new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { left: 260, hanging: 260 },
        spacing: { before: i === 0 ? 180 : 0, after: 58, line: 218 },
        children: toRuns(rRuns, 15),
      })),
      h1('Declarations', { spaceBefore: 130, align: AlignmentType.LEFT }),
      pRuns([{ t: 'Funding: ', b: true, sz: 16 }, { t: 'No external funding was received for this study.', sz: 16 }], { align: AlignmentType.LEFT, spaceAfter: 46, line: 218 }),
      pRuns([{ t: 'Competing Interests: ', b: true, sz: 16 }, { t: 'The authors declare no conflicts of interest.', sz: 16 }], { align: AlignmentType.LEFT, spaceAfter: 46, line: 218 }),
      pRuns([{ t: 'Ethics Statement: ', b: true, sz: 16 }, { t: 'Not applicable; only public benchmark recordings and software simulation were used.', sz: 16 }], { align: AlignmentType.LEFT, spaceAfter: 46, line: 218 }),
      pRuns([
        { t: 'CRediT Contributions: ', b: true, sz: 16 },
        { t: 'Varghese G T', i: true, sz: 16 }, { t: ': Conceptualization, software architecture, DSP and CWRU validation, writing. ', sz: 16 },
        { t: 'Mugilan S', i: true, sz: 16 }, { t: ': 3D CAD assets, GLSL shaders, SCADA UI. ', sz: 16 },
        { t: 'Swasthi K', i: true, sz: 16 }, { t: ': Reliability modeling, benchmark data curation, visualization. ', sz: 16 },
        { t: 'Abinesh T', i: true, sz: 16 }, { t: ': Functional testing, verification scripts, editing. ', sz: 16 },
        { t: 'B. Veluchamy', i: true, sz: 16 }, { t: ': Supervision, technical review, project guidance.', sz: 16 },
      ], { align: AlignmentType.LEFT, spaceAfter: 46, line: 218 }),
      h1('Acknowledgment', { spaceBefore: 112, align: AlignmentType.LEFT }),
      p('The authors thank the Department of Mechanical Engineering, K. Ramakrishnan College of Engineering (Autonomous), Samayapuram, for academic guidance, and the Case Western Reserve University Bearing Data Center for maintaining open access to the bearing fault recordings [3].', { size: 16, firstLine: 0, align: AlignmentType.LEFT, line: 218, spaceAfter: 46 }),
      h1('Data and Code Availability', { spaceBefore: 112, align: AlignmentType.LEFT }),
      pRuns([
        { t: 'Source code, DSP routines (', sz: 16 },
        { t: 'server/engine/dspEngine.js', mono: true, sz: 13 },
        { t: '), CWRU scripts (', sz: 16 },
        { t: 'scripts/prepare_and_validate_cwru.py', mono: true, sz: 13 },
        { t: '), benchmark runners, SHA-256 hashes, and JSON results are available at ', sz: 16 },
        { t: 'https://github.com/varghesegt/final-year', mono: true, sz: 13 },
        { t: '. Raw CWRU ', sz: 16 },
        { t: '.mat', mono: true, sz: 13 },
        { t: ' files are hosted by Case Western Reserve University [3].', sz: 16 },
      ], { firstLine: 0, align: AlignmentType.LEFT, line: 218, spaceAfter: 0 }),
    ]),
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(OUT_DOCX, buffer);
console.log(`OK  ${OUT_DOCX} (${(buffer.length / 1024).toFixed(1)} KB)`);
