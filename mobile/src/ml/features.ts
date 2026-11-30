// TypeScript mirror of fallguard/features.py (8 channels x 15 stats = 120 features).
// Verified against Python by `node scripts/parity-test.ts`. No imports with side effects
// so the parity test can run it directly under Node.
const FS = 50;
const EPS = 1e-9;

/** A window is 6 parallel arrays: ax, ay, az [g], gx, gy, gz [deg/s]. */
export type Window = [number[], number[], number[], number[], number[], number[]];

function pct(sorted: Float64Array, q: number): number {
  const n = sorted.length;
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function channelStats(x: ArrayLike<number>): number[] {
  const n = x.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += x[i];
  const m = sum / n;
  let s2 = 0, s3 = 0, s4 = 0, sq = 0, sabs = 0, jerk = 0, maxJerk = 0, cross = 0;
  for (let i = 0; i < n; i++) {
    const c = x[i] - m;
    const c2 = c * c;
    s2 += c2;
    s3 += c2 * c;
    s4 += c2 * c2;
    sq += x[i] * x[i];
    sabs += Math.abs(x[i]);
    if (i > 0) {
      const d = Math.abs(x[i] - x[i - 1]);
      jerk += d;
      if (d > maxJerk) maxJerk = d;
      if ((x[i] - m) * (x[i - 1] - m) < 0) cross++;
    }
  }
  const std = Math.sqrt(s2 / n);
  const sorted = Float64Array.from(x as ArrayLike<number>).sort();
  const mn = sorted[0];
  const mx = sorted[n - 1];
  const ok = std > EPS;
  return [
    m, std, mn, mx, mx - mn,
    pct(sorted, 0.5), pct(sorted, 0.25), pct(sorted, 0.75), Math.sqrt(sq / n),
    ok ? s3 / n / std ** 3 : 0,
    ok ? s4 / n / std ** 4 - 3 : 0,
    (jerk / (n - 1)) * FS, maxJerk * FS, cross / (n - 1), sabs / n,
  ];
}

export function magnitude(a: number[], b: number[], c: number[]): number[] {
  const out = new Array<number>(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Math.sqrt(a[i] * a[i] + b[i] * b[i] + c[i] * c[i]);
  return out;
}

export function extractFeatures(w: Window): number[] {
  const [ax, ay, az, gx, gy, gz] = w;
  const chans = [ax, ay, az, magnitude(ax, ay, az), gx, gy, gz, magnitude(gx, gy, gz)];
  const out: number[] = [];
  for (const ch of chans) out.push(...channelStats(ch));
  return out;
}

export function peakAccG(w: Window): number {
  let peak = 0;
  for (let i = 0; i < w[0].length; i++) {
    const v = Math.sqrt(w[0][i] ** 2 + w[1][i] ** 2 + w[2][i] ** 2);
    if (v > peak) peak = v;
  }
  return peak;
}
