# Threadline Goal E Acceptance Pack v1.1

Product Acceptance and Synthetic Patient Journey Pack, final reconciliation. 28 November 2026.

**Synthetic data only. No test has been executed or passed.** Activate once Goals D3 and D4 are complete.

## Read in this order

1. `02-reconciliation-report-v1.1.md`: what changed from v1.0, and what is still limited.
2. `03-decision-register-v1.1.md`: the approved decisions applied.
3. `01-acceptance-plan-v1.1.md`: the plan itself.
4. `04-codex-handover-v1.1.md` (Codex) or `05-ken-qa-guide-v1.1.md` (Ken).

## Data

| File | Contents |
|---|---|
| `data/goal-e-synthetic-patients-v1.1.json` | Eight cases with expected results |
| `data/goal-e-acceptance-scripts-v1.1.json` | 47 scripts |
| `data/goal-e-starting-states-v1.1.json` | 21 starting states and the reset procedure |
| `data/goal-e-traceability-matrix-v1.1.csv` | 384 rows |
| `data/goal-e-decision-register-v1.1.json` | Decision register |
| `documents/` | Three synthetic PDFs and `FINGERPRINTS.sha256` |

## Verify

```
pip install -r generators/requirements.txt
python3 generators/verify_pack.py --rebuild
```

The verifier is read-only and touches no application. `MANIFEST.json` lists every file with its version, size and SHA-256.

## Regenerate

```
python3 generators/build_datasets.py
python3 generators/build_scripts.py
python3 generators/build_pack.py
```

All paths are relative. The inputs are bundled in `generators/inputs/`, with provenance recorded in `generators/inputs/INPUTS.json`.
