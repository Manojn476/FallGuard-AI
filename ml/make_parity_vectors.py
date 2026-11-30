"""Write test vectors so the TypeScript feature extractor + forest can be checked
against Python/scikit-learn:  python ml/make_parity_vectors.py --data <dataset>
then:  cd mobile && node scripts/parity-test.ts
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from fallguard.features import extract_features  # noqa: E402
from fallguard.sisfall import iter_recordings, windows_for_recording  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--n", type=int, default=40)
    args = ap.parse_args()
    model = joblib.load(ROOT / "models" / "rf_model.joblib")["model"]
    wins = []
    for rec in iter_recordings(args.data):
        wins.extend(windows_for_recording(rec, adl_step_s=3.0)[:2])
    rng = np.random.default_rng(0)
    pick = rng.choice(len(wins), size=min(args.n, len(wins)), replace=False)
    cases = []
    for i in pick:
        w = wins[int(i)]
        f = extract_features(w)
        cases.append({
            "window": w.round(6).tolist(),
            "features": f.tolist(),
            "prob": float(model.predict_proba(f.reshape(1, -1))[0, 1]),
        })
    out = ROOT / "mobile" / "scripts" / "parity-vectors.json"
    out.write_text(json.dumps(cases))
    print(f"wrote {len(cases)} cases to {out}")


if __name__ == "__main__":
    main()
