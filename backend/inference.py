"""Model loading, prediction and SHAP explanations."""
from __future__ import annotations

import functools
from pathlib import Path

import joblib
import numpy as np

from fallguard.config import FEATURE_NAMES, FS, WINDOW_N
from fallguard.features import extract_features, peak_acc_g

MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "rf_model.joblib"


@functools.lru_cache(maxsize=1)
def bundle() -> dict:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"{MODEL_PATH} missing - run ml/train.py first")
    return joblib.load(MODEL_PATH)


@functools.lru_cache(maxsize=1)
def explainer():
    import shap  # imported lazily: slow import
    return shap.TreeExplainer(bundle()["model"])


def predict_features(feats: np.ndarray) -> np.ndarray:
    model = bundle()["model"]
    fall_idx = list(model.classes_).index(1)
    return model.predict_proba(np.atleast_2d(feats))[:, fall_idx]


def windows_from_samples(samples: np.ndarray, step: int = FS // 2) -> list[tuple[int, np.ndarray]]:
    n = samples.shape[0]
    if n < WINDOW_N:
        return []
    return [(s, samples[s:s + WINDOW_N]) for s in range(0, n - WINDOW_N + 1, step)]


def analyze_window(window: np.ndarray) -> dict:
    f = extract_features(window)
    return {"features": f, "prob": float(predict_features(f)[0]), "peak_g": peak_acc_g(window)}


def shap_top(feats: np.ndarray, k: int = 8) -> list[dict]:
    sv = explainer().shap_values(np.atleast_2d(feats))
    model = bundle()["model"]
    fall_idx = list(model.classes_).index(1)
    # shap returns either a list per class or an array (n, features, classes)
    if isinstance(sv, list):
        vals = np.asarray(sv[fall_idx])[0]
    else:
        arr = np.asarray(sv)
        vals = arr[0, :, fall_idx] if arr.ndim == 3 else arr[0]
    order = np.argsort(-np.abs(vals))[:k]
    return [{"feature": FEATURE_NAMES[i], "value": round(float(feats[i]), 4),
             "contribution": round(float(vals[i]), 4)} for i in order]
