// On-device Random Forest inference for the JSON exported by ml/train.py.
// Matches scikit-learn: features are cast to float32 and a sample goes left when x <= threshold.

export type Tree = { f: number[]; t: number[]; l: number[]; r: number[]; v: number[] };
export type ForestJson = {
  model_source: string;
  trained_at: string;
  feature_names: string[];
  trees: Tree[];
};

export type Contribution = { index: number; feature: string; value: number; contribution: number };

export class Forest {
  private readonly json: ForestJson;
  constructor(json: ForestJson) {
    this.json = json;
  }

  get source() {
    return this.json.model_source;
  }
  get trainedAt() {
    return this.json.trained_at;
  }
  get featureNames() {
    return this.json.feature_names;
  }
  get size() {
    return this.json.trees.length;
  }

  predict(features: number[]): number {
    const x = features.map(Math.fround);
    let total = 0;
    for (const tr of this.json.trees) {
      let node = 0;
      while (tr.f[node] !== -1) node = x[tr.f[node]] <= tr.t[node] ? tr.l[node] : tr.r[node];
      total += tr.v[node];
    }
    return total / this.json.trees.length;
  }

  /** Tree-path (Saabas) attribution: how much each feature moved P(fall) along the
   * decision paths. A fast on-device approximation of SHAP for tree ensembles. */
  explain(features: number[], topK = 6): { prob: number; base: number; factors: Contribution[] } {
    const x = features.map(Math.fround);
    const contrib = new Float64Array(features.length);
    let base = 0, total = 0;
    for (const tr of this.json.trees) {
      let node = 0;
      base += tr.v[0];
      while (tr.f[node] !== -1) {
        const next = x[tr.f[node]] <= tr.t[node] ? tr.l[node] : tr.r[node];
        contrib[tr.f[node]] += tr.v[next] - tr.v[node];
        node = next;
      }
      total += tr.v[node];
    }
    const n = this.json.trees.length;
    const factors = Array.from(contrib, (c, i) => ({
      index: i,
      feature: this.json.feature_names[i],
      value: features[i],
      contribution: c / n,
    }))
      .filter((c) => c.contribution !== 0)
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
      .slice(0, topK);
    return { prob: total / n, base: base / n, factors };
  }
}
