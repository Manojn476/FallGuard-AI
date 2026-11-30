// Keep in sync with fallguard/config.py
export const FS = 50;
export const WINDOW_SECONDS = 3;
export const WINDOW_N = FS * WINDOW_SECONDS; // 150
export const STEP_MS = 500;

export const CHANNELS = ['ax', 'ay', 'az', 'amag', 'gx', 'gy', 'gz', 'gmag'] as const;
export const STATS = [
  'mean', 'std', 'min', 'max', 'range',
  'median', 'q25', 'q75', 'rms', 'skew',
  'kurtosis', 'mean_abs_jerk', 'max_abs_jerk', 'mean_cross_rate', 'mean_abs',
] as const;
export const FEATURE_NAMES: string[] = CHANNELS.flatMap((c) => STATS.map((s) => `${c}_${s}`));

export const DEFAULT_THRESHOLD = 0.5;
export const DEFAULT_IMPACT_GATE_G = 1.5;
export const RAD_TO_DEG = 180 / Math.PI;
