"""
Prepare & Validate Official CWRU Bearing Dataset (SKF 6205-2RS JEM, Drive-End)
-------------------------------------------------------------------------------
Provenance: Case Western Reserve University (CWRU) Bearing Data Center
Reference : Smith, W. A., & Randall, R. B. (2015), MSSP 64-65, pp. 100-131.
Notes     :
  - Normal baseline records 97-100 are natively sampled at 48 kHz (verified by
    exact kurtosis match: 2.76, 2.93, 2.93, 2.96). They are anti-alias filtered
    and polyphase-downsampled (factor 4) to 12,000 Hz so all 4 classes share an
    identical sampling rate and 6,000 Hz Nyquist band.
  - Record 99.mat contains both X098_DE_time and X099_DE_time; we strictly load
    the key matching the record ID (X099_DE_time) to prevent data leakage.
  - All evaluations use strict Leave-One-Load-Out Cross-Validation (LOLO-CV)
    across 0, 1, 2, and 3 HP loads (unseen motor load in every test fold).
"""

import hashlib
import json
import math
import os
import shutil
import numpy as np
import scipy.io
import scipy.signal
import scipy.stats
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.naive_bayes import GaussianNB
from sklearn.preprocessing import StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CWRU_DIR = os.path.join(ROOT, "server", "datasets", "cwru")
RAW_DIR = os.path.join(CWRU_DIR, "raw")
BENCH_DIR = os.path.join(ROOT, "benchmarks")
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(BENCH_DIR, exist_ok=True)

TARGET_FS = 12000
WIN_LEN = 4096  # 0.3413 s, df = 2.9297 Hz at 12 kHz

# SKF 6205-2RS JEM Drive-End bearing geometry (CWRU spec)
Z_BALLS = 9
BALL_DIA_IN = 0.3126
PITCH_DIA_IN = 1.537
BPFO_MULT = (Z_BALLS / 2.0) * (1.0 - BALL_DIA_IN / PITCH_DIA_IN)   # 3.5848
BPFI_MULT = (Z_BALLS / 2.0) * (1.0 + BALL_DIA_IN / PITCH_DIA_IN)   # 5.4152
FTF_MULT = 0.5 * (1.0 - BALL_DIA_IN / PITCH_DIA_IN)                # 0.3983
BSF_MULT = (PITCH_DIA_IN / (2.0 * BALL_DIA_IN)) * (1.0 - (BALL_DIA_IN / PITCH_DIA_IN) ** 2)  # 2.3567

RECORDS = [
    # Normal Baseline (48 kHz native, polyphase decimated 1/4 -> 12 kHz)
    ("97_Normal_0HP.mat",  97,  "X097_DE_time", "Normal", 0, 48000, 1796),
    ("98_Normal_1HP.mat",  98,  "X098_DE_time", "Normal", 1, 48000, 1772),
    ("99_Normal_2HP.mat",  99,  "X099_DE_time", "Normal", 2, 48000, 1750),
    ("100_Normal_3HP.mat", 100, "X100_DE_time", "Normal", 3, 48000, 1725),
    # 0.007" Fault Diameter (12 kHz DE)
    ("105_IR007_0HP.mat",  105, "X105_DE_time", "IR007",  0, 12000, 1797),
    ("106_IR007_1HP.mat",  106, "X106_DE_time", "IR007",  1, 12000, 1772),
    ("107_IR007_2HP.mat",  107, "X107_DE_time", "IR007",  2, 12000, 1748),
    ("108_IR007_3HP.mat",  108, "X108_DE_time", "IR007",  3, 12000, 1721),
    ("118_B007_0HP.mat",   118, "X118_DE_time", "B007",   0, 12000, 1796),
    ("119_B007_1HP.mat",   119, "X119_DE_time", "B007",   1, 12000, 1772),
    ("120_B007_2HP.mat",   120, "X120_DE_time", "B007",   2, 12000, 1748),
    ("121_B007_3HP.mat",   121, "X121_DE_time", "B007",   3, 12000, 1722),
    ("130_OR007_0HP.mat",  130, "X130_DE_time", "OR007",  0, 12000, 1796),
    ("131_OR007_1HP.mat",  131, "X131_DE_time", "OR007",  1, 12000, 1773),
    ("132_OR007_2HP.mat",  132, "X132_DE_time", "OR007",  2, 12000, 1750),
    ("133_OR007_3HP.mat",  133, "X133_DE_time", "OR007",  3, 12000, 1725),
    # 0.014" Fault Diameter (12 kHz DE)
    ("169_IR014_0HP.mat",  169, "X169_DE_time", "IR014",  0, 12000, 1797),
    ("170_IR014_1HP.mat",  170, "X170_DE_time", "IR014",  1, 12000, 1772),
    ("171_IR014_2HP.mat",  171, "X171_DE_time", "IR014",  2, 12000, 1748),
    ("172_IR014_3HP.mat",  172, "X172_DE_time", "IR014",  3, 12000, 1721),
    ("185_B014_0HP.mat",   185, "X185_DE_time", "B014",   0, 12000, 1796),
    ("186_B014_1HP.mat",   186, "X186_DE_time", "B014",   1, 12000, 1772),
    ("187_B014_2HP.mat",   187, "X187_DE_time", "B014",   2, 12000, 1748),
    ("188_B014_3HP.mat",   188, "X188_DE_time", "B014",   3, 12000, 1722),
    ("197_OR014_0HP.mat",  197, "X197_DE_time", "OR014",  0, 12000, 1796),
    ("198_OR014_1HP.mat",  198, "X198_DE_time", "OR014",  1, 12000, 1773),
    ("199_OR014_2HP.mat",  199, "X199_DE_time", "OR014",  2, 12000, 1750),
    ("200_OR014_3HP.mat",  200, "X200_DE_time", "OR014",  3, 12000, 1725),
    # 0.021" Fault Diameter (12 kHz DE)
    ("209_IR021_0HP.mat",  209, "X209_DE_time", "IR021",  0, 12000, 1797),
    ("210_IR021_1HP.mat",  210, "X210_DE_time", "IR021",  1, 12000, 1772),
    ("211_IR021_2HP.mat",  211, "X211_DE_time", "IR021",  2, 12000, 1748),
    ("212_IR021_3HP.mat",  212, "X212_DE_time", "IR021",  3, 12000, 1721),
    ("222_B021_0HP.mat",   222, "X222_DE_time", "B021",   0, 12000, 1796),
    ("223_B021_1HP.mat",   223, "X223_DE_time", "B021",   1, 12000, 1772),
    ("224_B021_2HP.mat",   224, "X224_DE_time", "B021",   2, 12000, 1748),
    ("225_B021_3HP.mat",   225, "X225_DE_time", "B021",   3, 12000, 1722),
    ("234_OR021_0HP.mat",  234, "X234_DE_time", "OR021",  0, 12000, 1796),
    ("235_OR021_1HP.mat",  235, "X235_DE_time", "OR021",  1, 12000, 1773),
    ("236_OR021_2HP.mat",  236, "X236_DE_time", "OR021",  2, 12000, 1750),
    ("237_OR021_3HP.mat",  237, "X237_DE_time", "OR021",  3, 12000, 1725),
]

FAULT_TYPE_MAP = {
    "Normal": ("Normal", "none"),
    "IR007": ("InnerRace", "0.007 in"),
    "IR014": ("InnerRace", "0.014 in"),
    "IR021": ("InnerRace", "0.021 in"),
    "B007":  ("Ball",      "0.007 in"),
    "B014":  ("Ball",      "0.014 in"),
    "B021":  ("Ball",      "0.021 in"),
    "OR007": ("OuterRace", "0.007 in"),
    "OR014": ("OuterRace", "0.014 in"),
    "OR021": ("OuterRace", "0.021 in"),
}
CLASSES = ["Normal", "InnerRace", "Ball", "OuterRace"]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_in_raw(filename):
    src = os.path.join(CWRU_DIR, filename)
    dst = os.path.join(RAW_DIR, filename)
    if os.path.exists(src) and not os.path.exists(dst):
        shutil.move(src, dst)
    elif os.path.exists(src) and os.path.exists(dst):
        os.remove(src)
    return dst


def peak_in_band(freqs, amps, target_hz, tol_hz=None):
    bw = tol_hz if tol_hz is not None else max(3.5, target_hz * 0.04)
    mask = (freqs >= target_hz - bw) & (freqs <= target_hz + bw)
    if not np.any(mask):
        return 0.0
    return float(np.max(amps[mask]))


def mean_in_band(freqs, amps, lo, hi):
    mask = (freqs >= lo) & (freqs <= hi)
    if not np.any(mask):
        return 0.0
    return float(np.mean(amps[mask]))


def extract_features(seg, fs, rpm):
    """Extract identical feature vector to server/engine/dspEngine.js."""
    x = np.asarray(seg, dtype=np.float64)
    mean = float(np.mean(x))
    x0 = x - mean
    rms = float(np.sqrt(np.mean(x ** 2)))
    std = float(np.std(x0))
    abs_mean = float(np.mean(np.abs(x)))
    peak = float(np.max(np.abs(x)))
    p2p = float(np.max(x) - np.min(x))
    crest = peak / rms if rms > 1e-12 else 0.0
    skew = float(scipy.stats.skew(x)) if std > 1e-12 else 0.0
    kurt = float(scipy.stats.kurtosis(x, fisher=False)) if std > 1e-12 else 0.0
    shape_f = rms / abs_mean if abs_mean > 1e-12 else 0.0
    impulse_f = peak / abs_mean if abs_mean > 1e-12 else 0.0

    # Hann-windowed real FFT
    n = len(x0)
    win = np.hanning(n)
    win_sum = float(np.sum(win))
    spec = np.abs(np.fft.rfft(x0 * win))
    freqs = np.fft.rfftfreq(n, 1.0 / fs)
    amps = spec * (2.0 / win_sum)
    amps[0] *= 0.5
    amps[-1] *= 0.5

    # Spectral band energy ratios
    low_band = mean_in_band(freqs, amps, 10, 500)
    mid_band = mean_in_band(freqs, amps, 500, 2000)
    high_band = mean_in_band(freqs, amps, 2000, 4000)
    res_band = mean_in_band(freqs, amps, 4000, 5800)

    # ISO 10816-3 band-limited velocity RMS (mm/s, 10-1000 Hz)
    hann_power_corr = (win_sum ** 2) / (n * float(np.sum(win ** 2)))
    v_mask = (freqs >= 10) & (freqs <= 1000)
    v_peak = (9806.65 * amps[v_mask]) / (2.0 * np.pi * freqs[v_mask])
    vel_rms_mms = float(np.sqrt(np.sum(0.5 * (v_peak ** 2) * hann_power_corr)))

    # Hilbert-transform envelope spectrum in [2000, 5500] Hz resonance carrier band
    X = np.fft.fft(x0)
    ff = np.fft.fftfreq(n, 1.0 / fs)
    H = np.zeros(n, dtype=np.float64)
    H[(ff >= 2000) & (ff <= 5500)] = 2.0
    analytic = np.fft.ifft(X * H)
    env = np.abs(analytic)
    env0 = env - np.mean(env)
    env_spec = np.abs(np.fft.rfft(env0 * win)) * (2.0 / win_sum)
    env_spec[0] *= 0.5
    env_spec[-1] *= 0.5

    fr = rpm / 60.0
    bpfo = fr * BPFO_MULT
    bpfi = fr * BPFI_MULT
    bsf2 = fr * BSF_MULT * 2.0
    env_noise = max(1e-9, mean_in_band(freqs, env_spec, 15.0, 450.0))

    e_1x = peak_in_band(freqs, env_spec, fr) / env_noise
    e_2x = peak_in_band(freqs, env_spec, 2.0 * fr) / env_noise
    e_bpfo = (peak_in_band(freqs, env_spec, bpfo) + 0.5 * peak_in_band(freqs, env_spec, 2 * bpfo)) / env_noise
    e_bpfi = (peak_in_band(freqs, env_spec, bpfi) + 0.5 * peak_in_band(freqs, env_spec, 2 * bpfi)) / env_noise
    e_bsf = (peak_in_band(freqs, env_spec, bsf2) + 0.5 * peak_in_band(freqs, env_spec, fr * BSF_MULT)) / env_noise
    env_rms = float(np.sqrt(np.mean(env ** 2)))

    return {
        "rms_g": rms,
        "std_g": std,
        "peak_g": peak,
        "p2p_g": p2p,
        "crest": crest,
        "skew": skew,
        "kurtosis": kurt,
        "shape_factor": shape_f,
        "impulse_factor": impulse_f,
        "vel_rms_mms": vel_rms_mms,
        "fft_low": low_band,
        "fft_mid": mid_band,
        "fft_high": high_band,
        "fft_res": res_band,
        "env_rms": env_rms,
        "env_1x_ratio": e_1x,
        "env_2x_ratio": e_2x,
        "env_bpfo_ratio": e_bpfo,
        "env_bpfi_ratio": e_bpfi,
        "env_bsf_ratio": e_bsf,
    }


def eval_lolo(X, y, loads, model_fn):
    preds = np.zeros_like(y)
    fold_acc = {}
    for test_load in [0, 1, 2, 3]:
        tr = loads != test_load
        te = loads == test_load
        scaler = StandardScaler()
        X_tr = scaler.fit_transform(X[tr])
        X_te = scaler.transform(X[te])
        clf = model_fn()
        clf.fit(X_tr, y[tr])
        p = clf.predict(X_te)
        preds[te] = p
        fold_acc[f"{test_load}HP"] = round(float(accuracy_score(y[te], p)) * 100.0, 2)

    acc = float(accuracy_score(y, preds)) * 100.0
    p_mac, r_mac, f1_mac, _ = precision_recall_fscore_support(y, preds, average="macro", zero_division=0)
    p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(y, preds, labels=[0, 1, 2, 3], zero_division=0)
    cm = confusion_matrix(y, preds, labels=[0, 1, 2, 3]).tolist()
    fold_vals = list(fold_acc.values())

    return {
        "accuracyPct": round(acc, 2),
        "foldAccStdPct": round(float(np.std(fold_vals)), 2),
        "macroPrecisionPct": round(float(p_mac) * 100.0, 2),
        "macroRecallPct": round(float(r_mac) * 100.0, 2),
        "macroF1Pct": round(float(f1_mac) * 100.0, 2),
        "perLoadAccuracyPct": fold_acc,
        "perClass": {
            CLASSES[i]: {
                "precisionPct": round(float(p_cls[i]) * 100.0, 2),
                "recallPct": round(float(r_cls[i]) * 100.0, 2),
                "f1Pct": round(float(f1_cls[i]) * 100.0, 2),
                "support": int(sup_cls[i]),
            }
            for i in range(4)
        },
        "confusionMatrix": cm,
    }


def main():
    manifest = []
    all_rows = []
    exported_segments = []

    for fname, rec_id, mat_key, label, load_hp, orig_fs, fallback_rpm in RECORDS:
        fpath = ensure_in_raw(fname)
        sha = sha256_file(fpath)
        fsize = os.path.getsize(fpath)
        mat = scipy.io.loadmat(fpath)
        if mat_key not in mat:
            raise KeyError(f"{mat_key} not found in {fname}; available={list(mat.keys())}")
        raw_sig = mat[mat_key].ravel().astype(np.float64)

        rpm_keys = [k for k in mat.keys() if f"{rec_id:03d}" in k and "RPM" in k]
        rpm = int(mat[rpm_keys[0]].ravel()[0]) if rpm_keys else fallback_rpm

        raw_kurt = float(scipy.stats.kurtosis(raw_sig, fisher=False))
        raw_rms = float(np.sqrt(np.mean(raw_sig ** 2)))
        fault_class, fault_size = FAULT_TYPE_MAP[label]

        if orig_fs == 48000:
            # Polyphase FIR anti-aliasing filter + decimation by 4 -> 12,000 Hz
            sig12k = scipy.signal.resample_poly(raw_sig, 1, 4)
            resamp_note = "Polyphase anti-alias decimated 48 kHz -> 12 kHz (1/4)"
        else:
            sig12k = raw_sig
            resamp_note = "Native 12 kHz Drive-End channel"

        n_wins = len(sig12k) // WIN_LEN
        # Export one representative steady-state segment for 0.007", 0.014", 0.021" at 0HP & 1HP (compact ~1 MB JSON)
        if load_hp in (0, 1) or fault_class == "Normal":
            rep_idx = min(1, n_wins - 1)
            rep_seg = sig12k[rep_idx * WIN_LEN : (rep_idx + 1) * WIN_LEN]
            rep_feats = extract_features(rep_seg, TARGET_FS, rpm)

            exported_segments.append({
                "id": f"CWRU-{rec_id}-{label}-{load_hp}HP",
                "recordId": rec_id,
                "file": fname,
                "matKey": mat_key,
                "rawLabel": label,
                "label": fault_class,
                "faultDiameter": fault_size,
                "labelIndex": CLASSES.index(fault_class),
                "loadHp": load_hp,
                "rpm": rpm,
                "sampleRateHz": TARGET_FS,
                "originalSampleRateHz": orig_fs,
                "windowLength": WIN_LEN,
                "bearingSpec": "SKF 6205-2RS JEM (DE)",
                "bearingGeometry": {
                    "balls": Z_BALLS,
                    "ballDiaIn": BALL_DIA_IN,
                    "pitchDiaIn": PITCH_DIA_IN,
                    "bpfoMult": round(BPFO_MULT, 4),
                    "bpfiMult": round(BPFI_MULT, 4),
                    "bsfMult": round(BSF_MULT, 4),
                    "ftfMult": round(FTF_MULT, 4),
                },
                "expectedFeatures": {k: round(v, 5) for k, v in rep_feats.items()},
                "samplesG": [round(float(v), 5) for v in rep_seg],
            })

        for w in range(n_wins):
            seg = sig12k[w * WIN_LEN : (w + 1) * WIN_LEN]
            feats = extract_features(seg, TARGET_FS, rpm)
            all_rows.append({
                "recordId": rec_id,
                "rawLabel": label,
                "label": fault_class,
                "faultDiameter": fault_size,
                "y": CLASSES.index(fault_class),
                "loadHp": load_hp,
                "rpm": rpm,
                "windowIdx": w,
                "features": feats,
            })

        manifest.append({
            "recordId": rec_id,
            "file": fname,
            "matKey": mat_key,
            "sha256": sha,
            "sizeBytes": fsize,
            "rawLabel": label,
            "faultClass": fault_class,
            "faultDiameter": fault_size,
            "loadHp": load_hp,
            "rpm": rpm,
            "originalSampleRateHz": orig_fs,
            "originalSamples": int(len(raw_sig)),
            "resampledSamples12k": int(len(sig12k)),
            "windowsUsed4096": int(n_wins),
            "rawKurtosisPearson": round(raw_kurt, 2),
            "rawRmsG": round(raw_rms, 4),
            "processingNote": resamp_note,
        })

    # Feature sets for ablation & baseline comparison
    FEATURE_SETS = {
        "rms_only": ["rms_g"],
        "time_domain": ["rms_g", "std_g", "peak_g", "p2p_g", "crest", "skew", "kurtosis", "shape_factor", "impulse_factor"],
        "td_fft_env": [
            "rms_g", "crest", "kurtosis", "skew", "shape_factor", "impulse_factor",
            "fft_low", "fft_mid", "fft_high", "fft_res",
            "env_rms", "env_1x_ratio", "env_2x_ratio", "env_bpfo_ratio", "env_bpfi_ratio", "env_bsf_ratio",
        ],
    }

    y = np.array([r["y"] for r in all_rows], dtype=np.int64)
    loads = np.array([r["loadHp"] for r in all_rows], dtype=np.int64)

    def make_X(cols):
        return np.array([[r["features"][c] for c in cols] for r in all_rows], dtype=np.float64)

    baselines = [
        ("RMS Threshold Only (LogReg)", "rms_only", lambda: LogisticRegression(max_iter=1000, random_state=42)),
        ("Time-Domain Only (Gaussian NB)", "time_domain", lambda: GaussianNB()),
        ("Time-Domain Only (LogReg)", "time_domain", lambda: LogisticRegression(max_iter=1000, random_state=42)),
        ("Time-Domain Only (Random Forest)", "time_domain", lambda: RandomForestClassifier(n_estimators=150, random_state=42)),
        ("TD + FFT + Hilbert Env (Gaussian NB)", "td_fft_env", lambda: GaussianNB()),
        ("TD + FFT + Hilbert Env (LogReg)", "td_fft_env", lambda: LogisticRegression(max_iter=1000, random_state=42)),
        ("TD + FFT + Hilbert Env (Random Forest)", "td_fft_env", lambda: RandomForestClassifier(n_estimators=150, random_state=42)),
    ]

    results = []
    for name, fset_key, mfn in baselines:
        cols = FEATURE_SETS[fset_key]
        metrics = eval_lolo(make_X(cols), y, loads, mfn)
        results.append({
            "model": name,
            "featureSet": fset_key,
            "featureCount": len(cols),
            "features": cols,
            **metrics,
        })
        print(f"{name:40s} Acc={metrics['accuracyPct']:6.2f}% (±{metrics['foldAccStdPct']:.2f}%)  MacroF1={metrics['macroF1Pct']:6.2f}%  Loads={metrics['perLoadAccuracyPct']}")

    # Fit full runtime multinomial Logistic Regression (on td_fft_env) for live Node.js inference
    rt_cols = FEATURE_SETS["td_fft_env"]
    X_full = make_X(rt_cols)
    scaler_full = StandardScaler()
    X_full_s = scaler_full.fit_transform(X_full)
    lr_full = LogisticRegression(max_iter=1000, random_state=42)
    lr_full.fit(X_full_s, y)

    runtime_model = {
        "modelType": "MultinomialLogisticRegression",
        "featureNames": rt_cols,
        "classes": CLASSES,
        "scalerMean": [round(float(v), 8) for v in scaler_full.mean_],
        "scalerStd": [round(float(v), 8) for v in scaler_full.scale_],
        "coef": [[round(float(c), 8) for c in row] for row in lr_full.coef_],
        "intercept": [round(float(b), 8) for b in lr_full.intercept_],
        "trainedWindows": int(len(all_rows)),
        "note": "Fitted on all 4 loads purely for live demo inference; reported metrics above are strictly Leave-One-Load-Out CV.",
    }

    class_counts = {CLASSES[i]: int(np.sum(y == i)) for i in range(4)}

    validation_report = {
        "dataset": {
            "name": "Case Western Reserve University (CWRU) Bearing Data Center",
            "sourceUrl": "https://engineering.case.edu/bearingdatacenter",
            "reference": "Smith, W. A., & Randall, R. B. (2015). Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study. MSSP, 64-65, 100-131.",
            "bearing": "SKF 6205-2RS JEM (Drive-End)",
            "geometry": {
                "balls": Z_BALLS,
                "ballDiaIn": BALL_DIA_IN,
                "pitchDiaIn": PITCH_DIA_IN,
                "bpfoMult": round(BPFO_MULT, 4),
                "bpfiMult": round(BPFI_MULT, 4),
                "bsfMult": round(BSF_MULT, 4),
                "ftfMult": round(FTF_MULT, 4),
            },
            "classes": CLASSES,
            "loadsHp": [0, 1, 2, 3],
            "harmonizedSampleRateHz": TARGET_FS,
            "windowLength": WIN_LEN,
            "windowDurationSec": round(WIN_LEN / TARGET_FS, 4),
            "freqResolutionHz": round(TARGET_FS / WIN_LEN, 4),
            "totalRecordings": len(manifest),
            "totalWindows": int(len(all_rows)),
            "classWindowCounts": class_counts,
            "validationProtocol": "Leave-One-Load-Out Cross-Validation (LOLO-CV: 4 folds, zero load overlap between train and test)",
        },
        "manifest": manifest,
        "benchmarkResults": results,
    }

    seg_out = {
        "datasetVersion": "CWRU-DE-12k-v1",
        "source": "Case Western Reserve University Bearing Data Center",
        "reference": "Smith & Randall (2015), MSSP 64-65, 100-131",
        "sampleRateHz": TARGET_FS,
        "windowLength": WIN_LEN,
        "classes": CLASSES,
        "segments": exported_segments,
    }

    with open(os.path.join(CWRU_DIR, "cwru_segments.json"), "w", encoding="utf-8") as f:
        json.dump(seg_out, f, separators=(",", ":"))
    with open(os.path.join(CWRU_DIR, "cwru_model.json"), "w", encoding="utf-8") as f:
        json.dump(runtime_model, f, indent=2)
    with open(os.path.join(BENCH_DIR, "cwru_validation_results.json"), "w", encoding="utf-8") as f:
        json.dump(validation_report, f, indent=2)

    seg_kb = os.path.getsize(os.path.join(CWRU_DIR, "cwru_segments.json")) / 1024
    print(f"\nSaved cwru_segments.json ({seg_kb:.1f} KB, {len(exported_segments)} real segments)")
    print(f"Saved cwru_model.json ({len(rt_cols)} features, {len(all_rows)} windows)")
    print(f"Saved benchmarks/cwru_validation_results.json")
    print(f"Total non-overlapping windows: {len(all_rows)} | Class counts: {class_counts}")


if __name__ == "__main__":
    main()
