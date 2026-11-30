"""Shared constants. Keep in sync with mobile/src/ml/config.ts."""

# Sampling: SisFall is recorded at 200 Hz; phones stream reliably at ~50 Hz,
# so everything (training + live) runs on 50 Hz data.
FS = 50
SISFALL_FS = 200
WINDOW_SECONDS = 3.0
WINDOW_N = int(FS * WINDOW_SECONDS)  # 150 samples
LIVE_STEP_SECONDS = 0.5

# Input columns of a window: accelerometer in g, gyroscope in deg/s.
RAW_COLUMNS = ["ax", "ay", "az", "gx", "gy", "gz"]

# 8 derived channels x 15 statistics = 120 features.
CHANNELS = ["ax", "ay", "az", "amag", "gx", "gy", "gz", "gmag"]
STATS = [
    "mean", "std", "min", "max", "range",
    "median", "q25", "q75", "rms", "skew",
    "kurtosis", "mean_abs_jerk", "max_abs_jerk", "mean_cross_rate", "mean_abs",
]
FEATURE_NAMES = [f"{c}_{s}" for c in CHANNELS for s in STATS]
assert len(FEATURE_NAMES) == 120

# Personalized threshold defaults (used until a user calibrates).
DEFAULT_THRESHOLD = 0.5
DEFAULT_IMPACT_GATE_G = 1.5
