// Live sensor buffer -> uniform 50 Hz windows -> features -> Random Forest.
import { FS, WINDOW_N, WINDOW_SECONDS } from './config';
import { extractFeatures, peakAccG, type Window } from './features';
import { Forest, type ForestJson } from './forest';

const forestJson: ForestJson = require('../../assets/model/rf_model.json');
export const forest = new Forest(forestJson);

export type Sample = { t: number; ax: number; ay: number; az: number; gx: number; gy: number; gz: number };

export type WindowResult = {
  t: number;
  prob: number;
  peakG: number;
  features: number[];
};

const KEEP_MS = (WINDOW_SECONDS + 2) * 1000;

export class SampleBuffer {
  private samples: Sample[] = [];

  push(s: Sample) {
    this.samples.push(s);
    const cutoff = s.t - KEEP_MS;
    let drop = 0;
    while (drop < this.samples.length && this.samples[drop].t < cutoff) drop++;
    if (drop > 0) this.samples.splice(0, drop);
  }

  clear() {
    this.samples = [];
  }

  get length() {
    return this.samples.length;
  }

  /** Observed sensor rate over the last second. */
  rateHz(): number {
    const n = this.samples.length;
    if (n < 2) return 0;
    const end = this.samples[n - 1].t;
    let i = n - 1;
    while (i > 0 && end - this.samples[i].t < 1000) i--;
    const span = end - this.samples[i].t;
    return span > 0 ? ((n - 1 - i) * 1000) / span : 0;
  }

  /** Last `seconds` of |a| for the live chart. */
  recentMagnitudes(seconds = 4, points = 120): { acc: number[]; gyro: number[] } {
    const n = this.samples.length;
    if (!n) return { acc: [], gyro: [] };
    const end = this.samples[n - 1].t;
    const recent = this.samples.filter((s) => s.t >= end - seconds * 1000);
    const step = Math.max(1, Math.floor(recent.length / points));
    const acc: number[] = [];
    const gyro: number[] = [];
    for (let i = 0; i < recent.length; i += step) {
      const s = recent[i];
      acc.push(Math.sqrt(s.ax * s.ax + s.ay * s.ay + s.az * s.az));
      gyro.push(Math.sqrt(s.gx * s.gx + s.gy * s.gy + s.gz * s.gz));
    }
    return { acc, gyro };
  }

  /** Linear interpolation onto exactly WINDOW_N points at FS Hz ending at the newest sample.
   * Phones deliver sensor events at irregular intervals; the model expects 50 Hz. */
  window(): Window | null {
    const n = this.samples.length;
    if (n < 10) return null;
    const end = this.samples[n - 1].t;
    const start = end - (WINDOW_SECONDS * 1000 - 1000 / FS);
    if (this.samples[0].t > start) return null;
    const w: Window = [[], [], [], [], [], []];
    let j = 0;
    for (let k = 0; k < WINDOW_N; k++) {
      const t = start + (k * 1000) / FS;
      while (j < n - 2 && this.samples[j + 1].t < t) j++;
      const a = this.samples[j];
      const b = this.samples[Math.min(j + 1, n - 1)];
      const span = b.t - a.t;
      const f = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
      w[0].push(a.ax + (b.ax - a.ax) * f);
      w[1].push(a.ay + (b.ay - a.ay) * f);
      w[2].push(a.az + (b.az - a.az) * f);
      w[3].push(a.gx + (b.gx - a.gx) * f);
      w[4].push(a.gy + (b.gy - a.gy) * f);
      w[5].push(a.gz + (b.gz - a.gz) * f);
    }
    return w;
  }
}

export function analyze(w: Window, t = Date.now()): WindowResult {
  const features = extractFeatures(w);
  return { t, prob: forest.predict(features), peakG: peakAccG(w), features };
}
