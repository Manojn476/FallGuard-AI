// Human-readable names for the 120 features (used in explanations).
const CH: Record<string, string> = {
  ax: 'X-axis acceleration',
  ay: 'Y-axis acceleration',
  az: 'Z-axis acceleration',
  amag: 'Total acceleration',
  gx: 'X-axis rotation',
  gy: 'Y-axis rotation',
  gz: 'Z-axis rotation',
  gmag: 'Total rotation speed',
};
const ST: Record<string, string> = {
  mean: 'average',
  std: 'variability',
  min: 'minimum',
  max: 'peak',
  range: 'range',
  median: 'median',
  q25: 'lower quartile',
  q75: 'upper quartile',
  rms: 'intensity (RMS)',
  skew: 'asymmetry',
  kurtosis: 'spikiness',
  mean_abs_jerk: 'average jerk',
  max_abs_jerk: 'sudden jerk',
  mean_cross_rate: 'oscillation rate',
  mean_abs: 'mean magnitude',
};

export function featureLabel(name: string): string {
  const i = name.indexOf('_');
  const ch = name.slice(0, i);
  const st = name.slice(i + 1);
  return `${CH[ch] ?? ch} · ${ST[st] ?? st}`;
}
