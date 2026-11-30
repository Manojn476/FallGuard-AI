"""Generate a SMALL SYNTHETIC dataset in SisFall's raw file format.

!! This is NOT real data. It only exists so the whole pipeline (parser ->
!! features -> Random Forest -> mobile export) can run end-to-end before you
!! download the real SisFall dataset. Metrics from a synthetic model mean nothing.

Usage:
    python ml/make_synthetic_sisfall.py --out data/synthetic_sisfall
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

FS = 200
G_LSB = (2 * 16) / (2 ** 13)
DPS_LSB = (2 * 2000) / (2 ** 16)


def _upright(n, rng):
    # SisFall waist device: gravity mostly on the y axis when standing.
    a = np.zeros((n, 3))
    a[:, 1] = -1.0
    a[:, 0] = 0.05 * rng.standard_normal()
    a[:, 2] = 0.1 + 0.05 * rng.standard_normal()
    return a


def _gait(n, rng, freq, amp, gyro_amp, t0=0.0):
    t = np.arange(n) / FS + t0
    a = _upright(n, rng)
    ph = rng.uniform(0, 2 * np.pi)
    a[:, 1] += amp * np.sin(2 * np.pi * freq * t + ph) + 0.4 * amp * np.sin(4 * np.pi * freq * t)
    a[:, 0] += 0.4 * amp * np.sin(np.pi * freq * t + ph)
    a[:, 2] += 0.3 * amp * np.cos(2 * np.pi * freq * t + ph)
    g = np.zeros((n, 3))
    g[:, 0] = gyro_amp * np.sin(2 * np.pi * freq * t + ph)
    g[:, 1] = 0.6 * gyro_amp * np.sin(np.pi * freq * t)
    g[:, 2] = 0.4 * gyro_amp * np.cos(2 * np.pi * freq * t)
    return a, g


def _bump(n, center, width):
    t = np.arange(n)
    return np.exp(-0.5 * ((t - center) / width) ** 2)


def adl(kind, seconds, rng, person):
    n = int(seconds * FS)
    if kind == "walk":
        a, g = _gait(n, rng, person["step_hz"], 0.25 * person["vigor"], 40 * person["vigor"])
    elif kind == "jog":
        a, g = _gait(n, rng, person["step_hz"] * 1.45, 0.85 * person["vigor"], 110 * person["vigor"])
    elif kind == "stairs":
        a, g = _gait(n, rng, person["step_hz"] * 0.8, 0.4 * person["vigor"], 55 * person["vigor"])
    elif kind == "sit":
        a, g = _upright(n, rng), np.zeros((n, 3))
        c = rng.uniform(0.3, 0.6) * n
        b = _bump(n, c, 0.25 * FS)
        a[:, 1] += 0.45 * person["vigor"] * b
        g[:, 0] += 70 * b
        tilt = np.clip((np.arange(n) - c) / (0.5 * FS), 0, 1) * 0.35
        a[:, 2] += tilt
        a[:, 1] *= np.cos(tilt)
    elif kind == "stumble":
        a, g = _gait(n, rng, person["step_hz"], 0.25 * person["vigor"], 40 * person["vigor"])
        c = rng.uniform(0.4, 0.6) * n
        b = _bump(n, c, 0.06 * FS)
        a[:, 1] += -rng.uniform(0.8, 1.4) * b
        a[:, 0] += rng.uniform(0.3, 0.6) * b
        g[:, 0] += rng.uniform(90, 160) * b
    else:  # stand
        a, g = _upright(n, rng), np.zeros((n, 3))
    return a, g


def fall(seconds, rng, person):
    n = int(seconds * FS)
    a, g = _gait(n, rng, person["step_hz"], 0.25 * person["vigor"], 40 * person["vigor"])
    t_imp = int(rng.uniform(0.35, 0.55) * n)
    ff = int(rng.uniform(0.25, 0.5) * FS)
    # free fall: |a| drops
    a[t_imp - ff:t_imp] *= np.linspace(1, 0.25, ff)[:, None]
    g[t_imp - ff:t_imp, 0] += np.linspace(0, rng.uniform(150, 350), ff)
    # impact spike with damped ringing
    peak = rng.uniform(2.4, 6.0)
    k = np.arange(n - t_imp)
    ring = peak * np.exp(-k / (0.04 * FS)) * np.cos(2 * np.pi * 9 * k / FS)
    dirv = rng.normal(size=3)
    dirv /= np.linalg.norm(dirv)
    a[t_imp:] += ring[:, None] * dirv[None, :]
    g[t_imp:] += (rng.uniform(150, 400) * np.exp(-k / (0.08 * FS)))[:, None] * rng.normal(size=3)[None, :]
    # lying afterwards: gravity moves from y to z, very little motion
    after = slice(t_imp + int(0.3 * FS), n)
    m = n - (t_imp + int(0.3 * FS))
    if m > 0:
        a[after] = 0
        a[after, 2] = rng.choice([-1, 1]) * 0.95
        a[after, 0] = 0.2 * rng.standard_normal()
        g[after] = 0
    return a, g


def to_raw(a, g, rng):
    a = a + 0.02 * rng.standard_normal(a.shape)
    g = g + 1.5 * rng.standard_normal(g.shape)
    raw = np.zeros((a.shape[0], 9), dtype=int)
    raw[:, 0:3] = np.round(a / G_LSB)
    raw[:, 3:6] = np.round(g / DPS_LSB)
    raw[:, 6:9] = np.round(a / ((2 * 8) / (2 ** 14)))
    return "\n".join(",".join(f"{v:5d}" for v in row) + ";" for row in raw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/synthetic_sisfall")
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()
    rng = np.random.default_rng(args.seed)
    out = Path(args.out)
    adls = {"D01": "walk", "D02": "jog", "D03": "stairs", "D04": "sit", "D05": "stand", "D06": "stumble"}
    falls = ["F01", "F02", "F03", "F04"]
    subjects = [f"SA{i:02d}" for i in range(1, 9)] + [f"SE{i:02d}" for i in range(1, 7)]
    count = 0
    for s in subjects:
        elderly = s.startswith("SE")
        person = {
            "step_hz": rng.uniform(1.4, 1.8) if elderly else rng.uniform(1.7, 2.1),
            "vigor": rng.uniform(0.6, 0.9) if elderly else rng.uniform(0.9, 1.3),
        }
        (out / s).mkdir(parents=True, exist_ok=True)
        for code, kind in adls.items():
            if elderly and kind == "jog":
                continue
            for r in range(1, 4):
                a, g = adl(kind, rng.uniform(10, 16), rng, person)
                (out / s / f"{code}_{s}_R{r:02d}.txt").write_text(to_raw(a, g, rng))
                count += 1
        for code in falls:
            for r in range(1, 4):
                a, g = fall(15, rng, person)
                (out / s / f"{code}_{s}_R{r:02d}.txt").write_text(to_raw(a, g, rng))
                count += 1
    (out / "SYNTHETIC_DATA_NOT_REAL.txt").write_text("Generated by ml/make_synthetic_sisfall.py\n")
    print(f"wrote {count} synthetic recordings to {out}")


if __name__ == "__main__":
    main()
