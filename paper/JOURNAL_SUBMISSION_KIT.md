# Journal & TechRxiv Submission Kit — SmartFactory AI

Everything needed to paste directly into **TechRxiv**, **JMES**, or **FME Transactions** submission forms.

---

## 1. Ready-to-Paste Cover Letter (for DOAJ ₹0 Journals)

```text
Subject: Manuscript Submission — "SmartFactory AI: A Browser-Based Digital Twin
         and Bearing Diagnostics Platform Aligned with ISO 23247"

Dear Editor-in-Chief,

We submit our original research manuscript titled "SmartFactory AI: A Browser-Based
Digital Twin and Bearing Diagnostics Platform Aligned with ISO 23247" for
consideration in your journal.

This work presents an open, zero-plugin four-tier web platform organized around
ISO 23247-1 that combines WebGL 3D visualization, GLSL surface-heat shaders,
2D SCADA mimics, ISO 55001 work-order records, and verified signal-processing
and reliability routines. Key findings include:

1. A dependency-free Float64 radix-2 Cooley-Tukey FFT (Parseval error 3.93e-15)
   and Hilbert envelope demodulator running in 1.12 ms and 1.49 ms (N = 4,096).
2. A leakage-free 4-fold leave-one-load-out cross-validation benchmark across
   40 official CWRU Drive-End recordings (1,146 windows, 0.007–0.021 in faults,
   0–3 HP loads), lifting logistic regression accuracy from 71.20% (RMS only)
   and 83.42% (time-domain only) to 96.95% (97.14% macro-F1), with random forest
   reaching 99.56% (99.64% macro-F1).
3. Physics-based RUL estimation combining Archard wear, ISO 281 bearing life
   scaling, IEEE C57.91 transformer Arrhenius aging, two-parameter Weibull
   curves, and seeded 1,000-trial Monte Carlo bounds.

All source code, SHA-256 dataset provenance records, and benchmark scripts are
openly available under the MIT License at:
https://github.com/varghesegt/final-year

We confirm that this manuscript is original, has not been published in a
peer-reviewed journal, and is not currently under consideration elsewhere.
All authors have approved the submitted version and report no conflicts of
interest or external funding.

Sincerely,

Mr. Varghese G T (Corresponding Author)
On behalf of Mugilan S, Swasthi K, Abinesh T, and Mr. B. Veluchamy, M.E.
Department of Mechanical Engineering
K. Ramakrishnan College of Engineering (Autonomous)
Samayapuram, Tiruchirappalli, Tamil Nadu, India
Email: [Your Real Email Here]
ORCID: [Your ORCID iD Here]
```

---

## 2. Research Highlights (≤ 85 characters each)

- Four-tier ISO 23247-1 web digital twin with GLSL heat shaders and SQLite CMMS
- Real radix-2 FFT and Hilbert envelope demodulation (Parseval err 3.93e-15)
- 40 CWRU recordings evaluated via strict 4-fold leave-one-load-out CV
- Envelope features lift LogReg accuracy from 71.20% to 96.95% (RF: 99.56%)
- Archard/ISO 281, IEEE C57.91 aging, and seeded N=1,000 Monte Carlo RUL bounds

---

## 3. Portal Metadata Fields (Copy-Paste)

- **Title:** SmartFactory AI: A Browser-Based Digital Twin and Bearing Diagnostics Platform Aligned with ISO 23247
- **Short Running Title:** Browser-Based Digital Twin and Bearing Diagnostics
- **Keywords:** Bearing fault diagnosis; CWRU dataset; digital twin; GLSL thermal shader; Hilbert envelope analysis; ISO 23247; Monte Carlo RUL; predictive maintenance; WebGL
- **Primary Subject Area (TechRxiv):** Mechanical Engineering / Industrial Engineering (Secondary: Signal Processing)
- **License (TechRxiv):** CC BY 4.0
- **Repository URL:** `https://github.com/varghesegt/final-year`
- **Funding:** None
- **Competing Interests:** None
- **Ethics:** Not applicable (public benchmark dataset + software simulation)

---

## 4. Note for Authors Before Clicking Submit
1. Enter real email addresses for all 5 authors + your ORCID iD (`https://orcid.org`).
2. Confirm spelling and honorifics (`Mr.` / `Ms.`) for every author (note: remove `Mr.`/`Ms.` if a journal's copyeditor requests standard IEEE byline formatting at proof stage).
3. If submitting to a peer-reviewed journal that enforces double-blind review, temporarily remove author names, KRCE affiliation, Acknowledgment, and GitHub username link from the blinded copy.
4. **Never** submit to two peer-reviewed journals simultaneously (*TechRxiv preprint + 1 journal* is fine).
