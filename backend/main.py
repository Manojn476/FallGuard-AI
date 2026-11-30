"""FallGuard AI - FastAPI backend.

Run from the project root:
    .venv\\Scripts\\uvicorn backend.main:app --host 0.0.0.0 --port 8000

Live detection runs ON the phone (offline-capable). This API adds:
  * server-side prediction for streamed windows or uploaded recordings
  * SHAP explanations
  * personalized threshold calibration / adaptation (stored in SQLite)
  * fall event history
  * optional Twilio SMS for alerts
  * model performance metrics
"""
from __future__ import annotations

import os
import time
import uuid
from typing import Literal

import numpy as np
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from fallguard.config import (DEFAULT_IMPACT_GATE_G, DEFAULT_THRESHOLD, FEATURE_NAMES, FS,
                              SISFALL_FS, WINDOW_N)
from fallguard.features import extract_features, peak_acc_g
from fallguard.sisfall import downsample, parse_raw
from fallguard.threshold import adapt_after_false_alarm, calibrate

from . import db, inference, notify

API_KEY = os.environ.get("FALLGUARD_API_KEY")
WINDOW_SECONDS_STR = f"{WINDOW_N / FS:.0f} s"


def require_key(x_api_key: str | None = Header(default=None)):
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(401, "invalid or missing X-API-Key")


app = FastAPI(title="FallGuard AI API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
auth = [Depends(require_key)]


@app.on_event("startup")
def _startup():
    db.init()


def _user_cal(user_id: str | None) -> dict:
    cal = db.get_calibration(user_id) if user_id else None
    return cal or {"threshold": DEFAULT_THRESHOLD, "impact_gate_g": DEFAULT_IMPACT_GATE_G,
                   "calibrated": 0, "windows": 0, "false_alarms": 0}


# ---------- schemas ----------
class WindowIn(BaseModel):
    user_id: str | None = None
    samples: list[list[float]] = Field(..., description=f"{WINDOW_N}+ rows of [ax,ay,az (g), gx,gy,gz (deg/s)] at {FS} Hz")
    explain: bool = False


class FeaturesIn(BaseModel):
    features: list[float]
    top_k: int = 8


class CalibrateIn(BaseModel):
    user_id: str
    probs: list[float] | None = None
    peaks_g: list[float] | None = None
    samples: list[list[float]] | None = Field(None, description="raw 50 Hz normal-activity samples, alternative to probs")


class FeedbackIn(BaseModel):
    user_id: str
    event_id: str | None = None
    prob: float
    verdict: Literal["false_alarm", "confirmed_fall"]


class EventIn(BaseModel):
    id: str | None = None
    user_id: str
    ts: float | None = None
    prob: float
    threshold: float
    peak_g: float | None = None
    status: str = "alerted"
    lat: float | None = None
    lng: float | None = None
    explanation: list[dict] | None = None
    source: str = "mobile"


class SmsIn(BaseModel):
    to: list[str]
    message: str = Field(..., max_length=600)


# ---------- routes ----------
@app.get("/health")
def health():
    try:
        m = inference.bundle()["metrics"]
        model = {"loaded": True, "source": m.get("model_source"), "trained_at": m.get("trained_at")}
    except FileNotFoundError as e:
        model = {"loaded": False, "error": str(e)}
    return {"status": "ok", "model": model, "sms_configured": notify.sms_configured()}


@app.get("/model/metrics", dependencies=auth)
def model_metrics():
    return inference.bundle()["metrics"]


@app.post("/predict", dependencies=auth)
def predict(body: WindowIn):
    x = np.asarray(body.samples, dtype=float)
    if x.ndim != 2 or x.shape[1] != 6 or x.shape[0] < WINDOW_N:
        raise HTTPException(422, f"samples must be at least {WINDOW_N} rows x 6 columns")
    w = x[-WINDOW_N:]
    res = inference.analyze_window(w)
    cal = _user_cal(body.user_id)
    is_fall = res["prob"] >= cal["threshold"] and res["peak_g"] >= cal["impact_gate_g"]
    out = {"prob": res["prob"], "peak_g": res["peak_g"], "threshold": cal["threshold"],
           "impact_gate_g": cal["impact_gate_g"], "is_fall": bool(is_fall)}
    if body.explain:
        out["explanation"] = inference.shap_top(res["features"])
    return out


@app.post("/explain", dependencies=auth)
def explain(body: FeaturesIn):
    if len(body.features) != len(FEATURE_NAMES):
        raise HTTPException(422, f"expected {len(FEATURE_NAMES)} features")
    f = np.asarray(body.features, dtype=float)
    return {"prob": float(inference.predict_features(f)[0]),
            "explanation": inference.shap_top(f, body.top_k)}


@app.post("/upload", dependencies=auth)
async def upload(file: UploadFile = File(...), user_id: str | None = Form(None),
                 fmt: Literal["auto", "sisfall", "csv"] = Form("auto"), fs: int = Form(FS)):
    """Analyse an uploaded recording: SisFall raw .txt (200 Hz) or CSV with
    columns ax,ay,az,gx,gy,gz (g, deg/s) at `fs` Hz."""
    text = (await file.read()).decode(errors="ignore")
    if fmt == "auto":
        fmt = "sisfall" if ";" in text[:2000] else "csv"
    if fmt == "sisfall":
        data = downsample(parse_raw(text), SISFALL_FS, FS)
    else:
        rows = []
        for line in text.splitlines():
            parts = line.replace(";", ",").split(",")
            try:
                rows.append([float(p) for p in parts[:6]])
            except ValueError:
                continue  # header / bad line
        data = np.asarray([r for r in rows if len(r) == 6], dtype=float)
        if fs != FS and len(data):
            t_src = np.arange(len(data)) / fs
            t_dst = np.arange(0, t_src[-1], 1 / FS)
            data = np.column_stack([np.interp(t_dst, t_src, data[:, i]) for i in range(6)])
    if data.shape[0] < WINDOW_N:
        raise HTTPException(422, f"recording too short: need >= {WINDOW_SECONDS_STR} of data")
    cal = _user_cal(user_id)
    wins = inference.windows_from_samples(data)
    feats = np.vstack([extract_features(w) for _, w in wins])
    probs = inference.predict_features(feats)
    peaks = [peak_acc_g(w) for _, w in wins]
    timeline = [{"t": round(s / FS, 2), "prob": round(float(p), 4), "peak_g": round(pk, 3),
                 "fall": bool(p >= cal["threshold"] and pk >= cal["impact_gate_g"])}
                for (s, _), p, pk in zip(wins, probs, peaks)]
    best = int(np.argmax(probs))
    return {
        "duration_s": round(data.shape[0] / FS, 2),
        "windows": len(wins),
        "threshold": cal["threshold"],
        "impact_gate_g": cal["impact_gate_g"],
        "fall_detected": any(t["fall"] for t in timeline),
        "max_prob": round(float(probs[best]), 4),
        "max_prob_at_s": timeline[best]["t"],
        "explanation": inference.shap_top(feats[best]),
        "timeline": timeline,
    }




@app.get("/users/{user_id}/calibration", dependencies=auth)
def get_calibration(user_id: str):
    return _user_cal(user_id)


@app.post("/calibrate", dependencies=auth)
def do_calibrate(body: CalibrateIn):
    probs, peaks = body.probs, body.peaks_g or []
    if probs is None:
        if not body.samples:
            raise HTTPException(422, "send probs (+peaks_g) or samples")
        x = np.asarray(body.samples, dtype=float)
        wins = inference.windows_from_samples(x, step=FS)
        if not wins:
            raise HTTPException(422, "not enough samples")
        feats = np.vstack([extract_features(w) for _, w in wins])
        probs = inference.predict_features(feats).tolist()
        peaks = [peak_acc_g(w) for _, w in wins]
    res = calibrate(probs, peaks)
    db.save_calibration(body.user_id, res["threshold"], res["impact_gate_g"], res["calibrated"], res["windows"])
    return res


@app.post("/feedback", dependencies=auth)
def feedback(body: FeedbackIn):
    cal = _user_cal(body.user_id)
    thr = cal["threshold"]
    fa = cal.get("false_alarms", 0)
    if body.verdict == "false_alarm":
        thr = adapt_after_false_alarm(thr, body.prob)
        fa += 1
    db.save_calibration(body.user_id, thr, cal["impact_gate_g"], bool(cal["calibrated"]), cal["windows"], fa)
    if body.event_id:
        db.update_event_status(body.event_id, body.verdict)
    return {"threshold": thr, "false_alarms": fa}


@app.post("/events", dependencies=auth)
def add_event(body: EventIn):
    ev = body.model_dump()
    ev["id"] = ev["id"] or uuid.uuid4().hex
    ev["ts"] = ev["ts"] or time.time()
    db.add_event(ev)
    return {"id": ev["id"]}


@app.get("/users/{user_id}/events", dependencies=auth)
def list_events(user_id: str, limit: int = 100):
    return db.list_events(user_id, limit)


@app.post("/alert/sms", dependencies=auth)
def alert_sms(body: SmsIn):
    if len(body.to) > 5:
        raise HTTPException(422, "at most 5 recipients")
    return notify.send_sms(body.to, body.message)
