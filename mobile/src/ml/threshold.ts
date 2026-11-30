// Mirror of fallguard/threshold.py - personalized adaptive threshold.
import { DEFAULT_IMPACT_GATE_G, DEFAULT_THRESHOLD } from './config';

export const MIN_CAL_WINDOWS = 20;
const MARGIN = 0.15;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export type Calibration = {
  threshold: number;
  impactGateG: number;
  calibrated: boolean;
  windows: number;
  falseAlarms: number;
  normalProbMean?: number;
  normalProbP99?: number;
  updatedAt?: number;
};

export const DEFAULT_CALIBRATION: Calibration = {
  threshold: DEFAULT_THRESHOLD,
  impactGateG: DEFAULT_IMPACT_GATE_G,
  calibrated: false,
  windows: 0,
  falseAlarms: 0,
};

function percentile(values: number[], q: number) {
  const s = [...values].sort((a, b) => a - b);
  const pos = (q / 100) * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function calibrate(probs: number[], peaks: number[], prev?: Calibration): Calibration {
  if (probs.length < MIN_CAL_WINDOWS) {
    return { ...DEFAULT_CALIBRATION, windows: probs.length, falseAlarms: prev?.falseAlarms ?? 0 };
  }
  const p99 = percentile(probs, 99);
  return {
    threshold: round(clamp(p99 + MARGIN, 0.35, 0.9), 4),
    impactGateG: round(peaks.length ? clamp(percentile(peaks, 95) + 0.15, 1.3, 2.0) : DEFAULT_IMPACT_GATE_G, 3),
    calibrated: true,
    windows: probs.length,
    falseAlarms: prev?.falseAlarms ?? 0,
    normalProbMean: round(probs.reduce((a, b) => a + b, 0) / probs.length, 4),
    normalProbP99: round(p99, 4),
    updatedAt: Date.now(),
  };
}

export function adaptAfterFalseAlarm(cal: Calibration, prob: number): Calibration {
  const next = Math.max(cal.threshold, cal.threshold + 0.5 * (prob - cal.threshold)) + 0.02;
  return { ...cal, threshold: round(Math.min(0.92, next), 4), falseAlarms: cal.falseAlarms + 1, updatedAt: Date.now() };
}
