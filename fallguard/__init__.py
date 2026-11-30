"""FallGuard AI core: SisFall loading, feature extraction and personalized thresholds.

This package is shared by the training pipeline (ml/) and the API (backend/).
The mobile app re-implements `features.py` in TypeScript (mobile/src/ml/features.ts);
`ml/make_parity_vectors.py` + `mobile/scripts/parity-test.ts` keep the two in sync.
"""
