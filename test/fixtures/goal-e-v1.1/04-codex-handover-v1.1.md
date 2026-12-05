# Codex Handover: Goal E Fixtures, Reset and Runners v1.1

For after Goals D3 and D4. Don't interrupt current work.

These tasks add test fixtures, runners and reset tooling only:
- no product functionality;
- no product schema change;
- no change to frozen demonstrator records.

## Inputs

- `data/goal-e-synthetic-patients-v1.1.json`: 8 cases in namespace `goal-e-v1.1`.
- `documents/`: 3 PDFs, with fingerprints in `FINGERPRINTS.sha256`.
- `data/goal-e-acceptance-scripts-v1.1.json`: 47 scripts.
- `data/goal-e-starting-states-v1.1.json`: 21 states and the common reset procedure.
- `data/goal-e-traceability-matrix-v1.1.csv`.
- D3 v1.2 scenarios, bundled in `generators/inputs/`.

To regenerate and check, from any directory:

```
pip install -r generators/requirements.txt
python3 generators/verify_pack.py --rebuild
```

`verify_pack.py --rebuild` reruns both generators into a temporary directory and confirms byte-identical output.

## Tasks

| ID | Task | Repository | Notes |
|---|---|---|---|
| E-F01 | Loader that creates the eight cases as **new isolated records** in namespace `goal-e-v1.1`, through each product's own APIs or RPCs so server-side scoring and audit run | Monitor, Navigator, SNAP-5 | Refuse to run unless every target is synthetic and non-production. Refuse on any namespace collision with an existing record |
| E-F02 | Loader self-check: recompute SWAN and WFIRS-P with the production scorer and compare with `fixtureExpected` | Monitor | Mismatches are findings. Never edit the fixture to match. For WFIRS-P blanks, record outcome A or B (Q-01) |
| E-F03 | Map fixture vocabularies to the real models: SWAN option keys (`swanOptionValues`), goal ratings, tolerability keys, diary states, placeholder medication | Monitor | Commit the mapping beside the loader |
| E-F04 | Runners for the automated parts of the 36 scripts that have them, tagged with script ID | Each | JUnit or JSON into the evidence layout |
| E-F05 | Three-app harness entry point that runs the D3 scenarios grouped as AS-41 to AS-46, selectable by lane (`--lane L1` or `--lane L2`) | Monitor harness | L1 uses the stub. L2 uses the real SNAP-5 application with `tl-synthetic-screening-v1` (Q-02). L3 stays disabled until the SNAP-5 definition and licence exist |
| E-F06 | Report and document hash capture for AS-31 to AS-38, including Navigator seal verification for Evidence Report v1 and v2 | Monitor, Navigator | |
| E-F07 | Rendered-text scans for forbidden wording: causal, recommendation, unsupported interpretation, absolute privacy, the old user-facing report name | Each | Reuse Navigator's copy-guard patterns. Factual summary wording is allowed |
| E-F08 | `goal-e reset --state ST-xx`, implementing the nine-step common procedure | Each | Records a baseline state fingerprint on first reset; every later reset must match |
| E-F09 | Frozen-record guard: read-only canonical fingerprint of Monitor's historically frozen demonstrator records, taken before and after every reset and run | Monitor | Any difference is severity 1 and stops the run |

## Rules

- Synthetic data only. Never run write-capable tests against hosted apps or Navigator's prod-linked project.
- Item keys only. No restricted instrument wording in fixtures. No AAP values anywhere: `SYN-BP-STRUCT-1` is invented and test-harness only.
- Don't mark anything passed. Runners produce evidence; outcomes are recorded during Goal E.
- Don't extend or reseed existing demonstrator personas. Goal E records are new.
- SNAP-5 is touched only in a synthetic environment and in its own branding. No Threadline branding goes onto snap5.org.
- Navigator changes that touch the content mirror or schema follow Jesse's protected-surface approvals.

## Open questions for Codex

| ID | Question | Effect if unanswered |
|---|---|---|
| Q-01 | WFIRS-P blank items: does Monitor refuse the submission (outcome A) or accept with the blank retained (outcome B)? Its definition marks every item required | Either passes AS-08; record which |
| Q-02 | Can the real SNAP-5 application run the non-SNAP-5 synthetic instrument fixture `tl-synthetic-screening-v1` in a synthetic environment? | If not, SNAP-5's owners supply an approved synthetic test fixture for L2; L2 can't run until one exists |
| Q-03 | Which Thread essentials T-01 to T-07 are in the approved D4 scope? | AS-30 checks only the approved ones |
| Q-04 | Do SNAP-5's owners approve any Thread element on snap5.org? | Assume no. AS-30 checks only that SNAP-5's own identity is intact |
