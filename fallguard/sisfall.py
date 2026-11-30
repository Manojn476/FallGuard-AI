"""SisFall dataset loader.

SisFall layout:  <root>/<SUBJECT>/<ACTIVITY>_<SUBJECT>_R<trial>.txt
  e.g. SisFall_dataset/SA01/D01_SA01_R01.txt
Each line: 9 comma-separated raw integers terminated by ';'
  cols 0-2  ADXL345 accelerometer  (+-16 g, 13 bit)
  cols 3-5  ITG3200 gyroscope      (+-2000 deg/s, 16 bit)
  cols 6-8  MMA8451Q accelerometer (unused here)
Activities D01-D19 are ADLs, F01-F15 are falls. Recorded at 200 Hz.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .config import FS, SISFALL_FS, WINDOW_N

ADXL_G_PER_LSB = (2 * 16) / (2 ** 13)
ITG_DPS_PER_LSB = (2 * 2000) / (2 ** 16)

_NAME_RE = re.compile(r"^([DF]\d{2})_(S[AE]\d{2})_R(\d{2})\.txt$", re.IGNORECASE)


@dataclass
class Recording:
    path: Path
    activity: str   # D01..D19 / F01..F15
    subject: str    # SA01.. (young) / SE01.. (elderly)
    trial: int
    is_fall: bool
    data: np.ndarray  # (N, 6) at FS Hz: ax ay az [g], gx gy gz [deg/s]


def parse_raw(text: str) -> np.ndarray:
    lines = [ln.replace(";", "").strip() for ln in text.splitlines()]
    lines = [ln for ln in lines if ln and ln[0] in "-0123456789 "]
    try:
        flat = np.array(",".join(lines).replace(" ", "").split(","), dtype=np.float64)
        raw = flat.reshape(len(lines), -1)[:, :6]
    except ValueError:  # ragged/corrupt lines: slow but tolerant path
        rows = []
        for ln in lines:
            parts = [p for p in ln.split(",") if p.strip()]
            try:
                rows.append([float(v) for v in parts[:6]])
            except ValueError:
                continue
        raw = np.asarray([r for r in rows if len(r) == 6], dtype=np.float64)
    if raw.size == 0:
        return np.zeros((0, 6))
    out = np.empty_like(raw)
    out[:, :3] = raw[:, :3] * ADXL_G_PER_LSB
    out[:, 3:6] = raw[:, 3:6] * ITG_DPS_PER_LSB
    return out


def downsample(data: np.ndarray, src_fs: int = SISFALL_FS, dst_fs: int = FS) -> np.ndarray:
    """Block-average downsampling (simple anti-aliasing)."""
    k = src_fs // dst_fs
    n = (data.shape[0] // k) * k
    if n == 0:
        return np.zeros((0, data.shape[1]))
    return data[:n].reshape(-1, k, data.shape[1]).mean(axis=1)


def load_file(path: Path) -> Recording | None:
    m = _NAME_RE.match(path.name)
    if not m:
        return None
    activity, subject, trial = m.group(1).upper(), m.group(2).upper(), int(m.group(3))
    data = downsample(parse_raw(path.read_text(errors="ignore")))
    return Recording(path, activity, subject, trial, activity.startswith("F"), data)


def iter_recordings(root: str | Path):
    for p in sorted(Path(root).rglob("*.txt")):
        rec = load_file(p)
        if rec is not None and rec.data.shape[0] >= WINDOW_N:
            yield rec


def windows_for_recording(rec: Recording, adl_step_s: float = 1.0,
                          fall_offsets=(0.3, 0.45, 0.6, 0.75)) -> list[np.ndarray]:
    """ADL trials -> sliding windows. Fall trials -> windows around the impact
    (peak |a|) at several positions, because live detection slides every 0.5 s
    and the impact can land anywhere inside the window."""
    d = rec.data
    n = d.shape[0]
    if not rec.is_fall:
        step = max(1, int(adl_step_s * FS))
        return [d[s:s + WINDOW_N] for s in range(0, n - WINDOW_N + 1, step)]
    mag = np.sqrt(np.sum(d[:, :3] ** 2, axis=1))
    peak = int(np.argmax(mag))
    out = []
    for off in fall_offsets:
        start = peak - int(off * WINDOW_N)
        start = min(max(0, start), n - WINDOW_N)
        out.append(d[start:start + WINDOW_N])
    return out
