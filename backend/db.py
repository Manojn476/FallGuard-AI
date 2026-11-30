"""SQLite storage: per-user calibration + fall events."""
from __future__ import annotations

import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(os.environ.get("FALLGUARD_DB", Path(__file__).resolve().parents[1] / "data" / "fallguard.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS calibration (
    user_id TEXT PRIMARY KEY,
    threshold REAL NOT NULL,
    impact_gate_g REAL NOT NULL,
    calibrated INTEGER NOT NULL DEFAULT 0,
    windows INTEGER NOT NULL DEFAULT 0,
    false_alarms INTEGER NOT NULL DEFAULT 0,
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    ts REAL NOT NULL,
    prob REAL NOT NULL,
    threshold REAL NOT NULL,
    peak_g REAL,
    status TEXT NOT NULL,
    lat REAL,
    lng REAL,
    explanation TEXT,
    source TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, ts DESC);
"""


@contextmanager
def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()


def init():
    with connect() as con:
        con.executescript(SCHEMA)


def get_calibration(user_id: str) -> dict | None:
    with connect() as con:
        row = con.execute("SELECT * FROM calibration WHERE user_id=?", (user_id,)).fetchone()
        return dict(row) if row else None


def save_calibration(user_id: str, threshold: float, gate: float, calibrated: bool, windows: int,
                     false_alarms: int | None = None):
    with connect() as con:
        con.execute(
            """INSERT INTO calibration(user_id, threshold, impact_gate_g, calibrated, windows, false_alarms, updated_at)
               VALUES(?,?,?,?,?,COALESCE(?,0),?)
               ON CONFLICT(user_id) DO UPDATE SET threshold=excluded.threshold,
                 impact_gate_g=excluded.impact_gate_g, calibrated=excluded.calibrated,
                 windows=excluded.windows,
                 false_alarms=COALESCE(?, calibration.false_alarms), updated_at=excluded.updated_at""",
            (user_id, threshold, gate, int(calibrated), windows, false_alarms, time.time(), false_alarms))


def add_event(ev: dict):
    with connect() as con:
        con.execute(
            """INSERT OR REPLACE INTO events(id,user_id,ts,prob,threshold,peak_g,status,lat,lng,explanation,source)
               VALUES(:id,:user_id,:ts,:prob,:threshold,:peak_g,:status,:lat,:lng,:explanation,:source)""",
            {**ev, "explanation": json.dumps(ev.get("explanation") or [])})


def update_event_status(event_id: str, status: str):
    with connect() as con:
        con.execute("UPDATE events SET status=? WHERE id=?", (status, event_id))


def list_events(user_id: str, limit: int = 100) -> list[dict]:
    with connect() as con:
        rows = con.execute("SELECT * FROM events WHERE user_id=? ORDER BY ts DESC LIMIT ?", (user_id, limit)).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["explanation"] = json.loads(d["explanation"] or "[]")
        out.append(d)
    return out
