// Checks the TypeScript feature extractor + forest against Python/scikit-learn.
//   python ml/make_parity_vectors.py --data <dataset>   (from the project root)
//   node scripts/parity-test.ts                          (from mobile/)
import { readFileSync } from 'node:fs';
import { extractFeatures, type Window } from '../src/ml/features.ts';
import { Forest } from '../src/ml/forest.ts';

type Case = { window: number[][]; features: number[]; prob: number };
const cases: Case[] = JSON.parse(readFileSync(new URL('./parity-vectors.json', import.meta.url), 'utf8'));
const forest = new Forest(JSON.parse(readFileSync(new URL('../assets/model/rf_model.json', import.meta.url), 'utf8')));

let maxFeatErr = 0;
let maxProbErr = 0;
for (const c of cases) {
  const w = [0, 1, 2, 3, 4, 5].map((j) => c.window.map((row) => row[j])) as Window;
  const f = extractFeatures(w);
  f.forEach((v, i) => {
    const rel = Math.abs(v - c.features[i]) / Math.max(1, Math.abs(c.features[i]));
    maxFeatErr = Math.max(maxFeatErr, rel);
  });
  // Use Python's features so this isolates the forest; window rounding to 6 dp is already covered above.
  maxProbErr = Math.max(maxProbErr, Math.abs(forest.predict(c.features) - c.prob));
}
console.log(`cases=${cases.length} max feature rel.err=${maxFeatErr.toExponential(2)} max prob err=${maxProbErr.toExponential(2)}`);
if (maxFeatErr > 1e-4 || maxProbErr > 1e-3) {
  console.error('PARITY FAILED');
  process.exit(1);
}
console.log('PARITY OK');
