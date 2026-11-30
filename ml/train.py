"""Train the FallGuard Random Forest on SisFall and export it for the API + mobile app.

    python ml/train.py --data path/to/SisFall_dataset
    python ml/train.py --data data/synthetic_sisfall --synthetic   # pipeline smoke test

Outputs
    models/rf_model.joblib                 -> FastAPI backend (predict + SHAP)
    models/metrics.json                    -> backend /model/metrics
    mobile/assets/model/rf_model.json      -> on-device Random Forest (live detection)
    mobile/assets/model/metrics.json       -> "Model" screen in the app

Evaluation is subject-independent: whole subjects are held out, so the test
score reflects how the model does on a person it has never seen.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import warnings
from collections import Counter
from pathlib import Path

import joblib
from joblib import Parallel, delayed
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import GroupShuffleSplit

warnings.filterwarnings("ignore", message=".*sklearn.utils.parallel.delayed.*")

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from fallguard.config import FEATURE_NAMES, FS, WINDOW_N  # noqa: E402
from fallguard.features import extract_features, peak_acc_g  # noqa: E402
from fallguard.sisfall import load_file, windows_for_recording  # noqa: E402
from fallguard.threshold import calibrate  # noqa: E402


def _process(path: Path):
    rec = load_file(path)
    if rec is None or rec.data.shape[0] < WINDOW_N:
        return None
    ws = windows_for_recording(rec)
    return (rec.is_fall, rec.subject, [extract_features(w) for w in ws], [peak_acc_g(w) for w in ws])


def build_dataset(data_dir: str):
    files = sorted(Path(data_dir).rglob("*.txt"))
    results = Parallel(n_jobs=-1, batch_size=8)(delayed(_process)(p) for p in files)
    X, y, groups, peaks = [], [], [], []
    n_rec = Counter()
    for res in results:
        if res is None:
            continue
        is_fall, subject, feats, pk = res
        n_rec["fall" if is_fall else "adl"] += 1
        X.extend(feats)
        y.extend([int(is_fall)] * len(feats))
        groups.extend([subject] * len(feats))
        peaks.extend(pk)
    if not X:
        raise SystemExit(f"No SisFall recordings found under {data_dir!r}")
    return np.vstack(X), np.asarray(y), np.asarray(groups), np.asarray(peaks), n_rec


def export_forest(model: RandomForestClassifier, path: Path, meta: dict) -> int:
    """Compact JSON forest for the TypeScript inference engine (mobile/src/ml/forest.ts).
    For each tree, node i has feature f[i] (-1 = leaf), threshold t[i], children
    l[i]/r[i] and v[i] = P(fall) at that node (used for Saabas explanations)."""
    fall_idx = list(model.classes_).index(1)
    trees = []
    for est in model.estimators_:
        tr = est.tree_
        val = tr.value[:, 0, :]
        p = val[:, fall_idx] / np.maximum(val.sum(axis=1), 1e-12)
        leaf = tr.children_left == -1
        trees.append({
            "f": np.where(leaf, -1, tr.feature).astype(int).tolist(),
            "t": [0 if lf else float(f"{th:.7g}") for th, lf in zip(tr.threshold, leaf)],
            "l": tr.children_left.astype(int).tolist(),
            "r": tr.children_right.astype(int).tolist(),
            "v": [round(float(x), 4) for x in p],
        })
    payload = {**meta, "feature_names": FEATURE_NAMES, "trees": trees}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, separators=(",", ":")))
    return path.stat().st_size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="SisFall_dataset folder")
    ap.add_argument("--synthetic", action="store_true", help="label outputs as trained on synthetic data")
    ap.add_argument("--trees", type=int, default=60)
    ap.add_argument("--max-depth", type=int, default=12)
    ap.add_argument("--min-leaf", type=int, default=4)
    ap.add_argument("--test-size", type=float, default=0.25)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    t0 = time.time()
    X, y, groups, peaks, n_rec = build_dataset(args.data)
    print(f"windows={len(y)} falls={int(y.sum())} adl={int((1 - y).sum())} subjects={len(set(groups))} "
          f"recordings={dict(n_rec)} ({time.time() - t0:.1f}s)")

    gss = GroupShuffleSplit(n_splits=1, test_size=args.test_size, random_state=args.seed)
    tr_idx, te_idx = next(gss.split(X, y, groups))

    def make():
        return RandomForestClassifier(
            n_estimators=args.trees, max_depth=args.max_depth, min_samples_leaf=args.min_leaf,
            class_weight="balanced_subsample", n_jobs=-1, random_state=args.seed)

    clf = make().fit(X[tr_idx], y[tr_idx])
    prob = clf.predict_proba(X[te_idx])[:, 1]
    y_te = y[te_idx]
    pred = (prob >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_te, pred, labels=[0, 1]).ravel()

    # Effect of the personalized threshold: calibrate each held-out subject on
    # their own ADL windows, then score them with their personal threshold.
    personal = {"tp": 0, "fp": 0, "tn": 0, "fn": 0}
    rng = np.random.default_rng(args.seed)
    for subj in sorted(set(groups[te_idx])):
        idx = te_idx[groups[te_idx] == subj]
        adl_idx = idx[y[idx] == 0]
        if len(adl_idx) < 40:
            continue
        perm = rng.permutation(adl_idx)
        cal, rest_adl = perm[: len(perm) // 2], perm[len(perm) // 2:]
        cal_p = clf.predict_proba(X[cal])[:, 1]
        c = calibrate(cal_p, peaks[cal])
        ev = np.concatenate([rest_adl, idx[y[idx] == 1]])
        p_ev = clf.predict_proba(X[ev])[:, 1]
        hit = (p_ev >= c["threshold"]) & (peaks[ev] >= c["impact_gate_g"])
        yt = y[ev]
        personal["tp"] += int(np.sum(hit & (yt == 1)))
        personal["fn"] += int(np.sum(~hit & (yt == 1)))
        personal["fp"] += int(np.sum(hit & (yt == 0)))
        personal["tn"] += int(np.sum(~hit & (yt == 0)))

    def rates(tp, fp, tn, fn):
        return {
            "sensitivity": round(tp / max(tp + fn, 1), 4),
            "specificity": round(tn / max(tn + fp, 1), 4),
            "false_alarm_rate": round(fp / max(tn + fp, 1), 4),
        }

    curve = []
    for thr in np.round(np.arange(0.1, 0.951, 0.05), 2):
        pr = (prob >= thr).astype(int)
        curve.append({
            "threshold": float(thr),
            "precision": round(float(precision_score(y_te, pr, zero_division=0)), 4),
            "recall": round(float(recall_score(y_te, pr, zero_division=0)), 4),
            "false_alarm_rate": round(float(np.mean(pr[y_te == 0])) if np.any(y_te == 0) else 0.0, 4),
        })

    # Deploy a model fitted on all subjects; metrics above stay subject-independent.
    final = make().fit(X, y)
    imp = sorted(zip(FEATURE_NAMES, final.feature_importances_), key=lambda kv: -kv[1])[:20]

    source = "synthetic" if args.synthetic else "SisFall"
    metrics = {
        "model_source": source,
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "algorithm": "RandomForestClassifier",
        "params": {"n_estimators": args.trees, "max_depth": args.max_depth, "min_samples_leaf": args.min_leaf},
        "sampling_hz": FS, "window_samples": WINDOW_N, "n_features": len(FEATURE_NAMES),
        "dataset": {
            "windows": int(len(y)), "fall_windows": int(y.sum()), "adl_windows": int((1 - y).sum()),
            "subjects": int(len(set(groups))), "test_subjects": sorted(set(groups[te_idx].tolist())),
            "recordings": dict(n_rec),
        },
        "test": {
            "accuracy": round(float(accuracy_score(y_te, pred)), 4),
            "precision": round(float(precision_score(y_te, pred, zero_division=0)), 4),
            "recall": round(float(recall_score(y_te, pred, zero_division=0)), 4),
            "f1": round(float(f1_score(y_te, pred, zero_division=0)), 4),
            "roc_auc": round(float(roc_auc_score(y_te, prob)), 4) if len(set(y_te)) > 1 else None,
            "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
            "global_threshold": {"threshold": 0.5, **rates(int(tp), int(fp), int(tn), int(fn))},
            "personalized_threshold": rates(**personal),
        },
        "threshold_curve": curve,
        "top_features": [{"name": n, "importance": round(float(v), 4)} for n, v in imp],
    }

    models_dir = ROOT / "models"
    models_dir.mkdir(exist_ok=True)
    joblib.dump({"model": final, "feature_names": FEATURE_NAMES, "metrics": metrics}, models_dir / "rf_model.joblib")
    (models_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))
    mob = ROOT / "mobile" / "assets" / "model"
    size = export_forest(final, mob / "rf_model.json",
                         {"model_source": source, "trained_at": metrics["trained_at"], "fs": FS, "window": WINDOW_N})
    (mob / "metrics.json").write_text(json.dumps(metrics, indent=2))

    print(json.dumps(metrics["test"], indent=2))
    print(f"exported mobile forest: {size / 1024:.0f} KB  ({source})")
    if args.synthetic:
        print("WARNING: trained on SYNTHETIC data - retrain on the real SisFall dataset before any real use.")


if __name__ == "__main__":
    main()
