"""120 statistical features per 3 s window.

Mirror implementation: mobile/src/ml/features.ts. If you change anything here,
change it there too and re-run the parity test (see README).
"""
from __future__ import annotations

import numpy as np

from .config import FS, FEATURE_NAMES, STATS

_EPS = 1e-9


def channel_stats_matrix(chs: np.ndarray) -> np.ndarray:
    """chs: (C, N) -> (C, 15) statistics, vectorised over channels."""
    x = chs.astype(np.float64)
    n = x.shape[1]
    m = x.mean(axis=1, keepdims=True)
    c = x - m
    var = np.mean(c * c, axis=1)
    std = np.sqrt(var)
    s = np.sort(x, axis=1)
    mn, mx = s[:, 0], s[:, -1]

    def pct(q):
        pos = q * (n - 1)
        lo = int(np.floor(pos))
        hi = min(lo + 1, n - 1)
        return s[:, lo] + (s[:, hi] - s[:, lo]) * (pos - lo)

    rms = np.sqrt(np.mean(x * x, axis=1))
    ok = std > _EPS
    safe = np.where(ok, std, 1.0)
    skew = np.where(ok, np.mean(c ** 3, axis=1) / safe ** 3, 0.0)
    kurt = np.where(ok, np.mean(c ** 4, axis=1) / safe ** 4 - 3.0, 0.0)
    d = np.abs(np.diff(x, axis=1))
    mean_jerk = d.mean(axis=1) * FS
    max_jerk = d.max(axis=1) * FS
    mcr = np.count_nonzero(c[:, 1:] * c[:, :-1] < 0, axis=1) / (n - 1)
    mean_abs = np.mean(np.abs(x), axis=1)
    out = np.stack([
        m[:, 0], std, mn, mx, mx - mn,
        pct(0.5), pct(0.25), pct(0.75), rms, skew,
        kurt, mean_jerk, max_jerk, mcr, mean_abs,
    ], axis=1)
    assert out.shape[1] == len(STATS)
    return out


def derive_channels(window: np.ndarray) -> np.ndarray:
    """window: (N, 6) = ax, ay, az [g], gx, gy, gz [deg/s] -> (8, N)."""
    w = np.asarray(window, dtype=np.float64)
    amag = np.sqrt(np.sum(w[:, :3] ** 2, axis=1))
    gmag = np.sqrt(np.sum(w[:, 3:6] ** 2, axis=1))
    return np.stack([w[:, 0], w[:, 1], w[:, 2], amag, w[:, 3], w[:, 4], w[:, 5], gmag])


def extract_features(window: np.ndarray) -> np.ndarray:
    """Order: for each channel (CHANNELS) all 15 stats (STATS)."""
    arr = channel_stats_matrix(derive_channels(window)).reshape(-1)
    assert arr.shape[0] == len(FEATURE_NAMES)
    return arr


def peak_acc_g(window: np.ndarray) -> float:
    w = np.asarray(window, dtype=np.float64)
    return float(np.max(np.sqrt(np.sum(w[:, :3] ** 2, axis=1))))
