"""Personalized adaptive threshold.

Mirror implementation: mobile/src/ml/threshold.ts.

1. Calibration: while the user does their normal activities the model scores
   every window. Their personal threshold sits a safety margin above the 99th
   percentile of those "normal" probabilities, so an energetic user who
   naturally scores 0.45 while walking gets a higher bar than a frail user
   whose normal movement scores 0.05.
2. Impact gate: the model only runs when the window's peak |a| exceeds a
   personal gate derived from the user's normal peaks (clamped so it can never
   hide a real fall).
3. Online adaptation: each "I'm OK" (false alarm) nudges the threshold toward
   the false-alarm probability.
"""
from __future__ import annotations

import numpy as np

from .config import DEFAULT_IMPACT_GATE_G, DEFAULT_THRESHOLD

MIN_CAL_WINDOWS = 20
MARGIN = 0.15
THR_MIN, THR_MAX = 0.35, 0.90
GATE_MIN, GATE_MAX = 1.3, 2.0
ADAPT_CAP = 0.92


def calibrate(normal_probs, normal_peaks_g) -> dict:
    probs = np.asarray(list(normal_probs), dtype=float)
    peaks = np.asarray(list(normal_peaks_g), dtype=float)
    if probs.size < MIN_CAL_WINDOWS:
        return {
            "threshold": DEFAULT_THRESHOLD,
            "impact_gate_g": DEFAULT_IMPACT_GATE_G,
            "calibrated": False,
            "windows": int(probs.size),
            "reason": f"need at least {MIN_CAL_WINDOWS} windows",
        }
    p99 = float(np.percentile(probs, 99))
    thr = float(np.clip(p99 + MARGIN, THR_MIN, THR_MAX))
    gate = float(np.clip(np.percentile(peaks, 95) + 0.15, GATE_MIN, GATE_MAX)) if peaks.size else DEFAULT_IMPACT_GATE_G
    return {
        "threshold": round(thr, 4),
        "impact_gate_g": round(gate, 3),
        "calibrated": True,
        "windows": int(probs.size),
        "normal_prob_mean": round(float(probs.mean()), 4),
        "normal_prob_p99": round(p99, 4),
    }


def adapt_after_false_alarm(threshold: float, prob: float) -> float:
    new = max(threshold, threshold + 0.5 * (prob - threshold)) + 0.02
    return round(float(min(ADAPT_CAP, new)), 4)
