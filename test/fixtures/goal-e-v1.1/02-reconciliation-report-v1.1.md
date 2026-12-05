# Goal E Acceptance Pack: Reconciliation Report v1.0 to v1.1

28 November 2026. No repository was modified, nothing was deployed, no Goal E test was started, and no acceptance test is marked passed.

## Decisions applied

| Decision | Change in v1.1 |
|---|---|
| E-01 Clinician preparation | AS-04 (30 seconds), AS-20 (2 and 5 minutes) and AS-29 (UT-K2 to K4) are timed against a deterministic C5 answer key, so speed counts only with correct answers. Labelled internal usability targets. Benchmark 14.01 moves to human usability testing |
| E-02 Burden | AS-11 now measures actual completion times against the ceilings (10 and 5 minutes) and reports the preferred-range share with denominators. v1.0 checked displayed estimates, which E-02 rules out. A collection over the ceiling needs a recorded clinical purpose; instruments are never split |
| E-03 Usability | AS-29 becomes a defined study: 11 essential and 7 safety-critical tasks drawn from existing scripts, 95%, 100%, zero repeated entry, mean of 4 or more, 2 minutes to connect, 30 seconds per observation. Minimum participants per role, k of n reporting, Wilson intervals, limitations note. Benchmark 14.04 and 15.02 move to human usability testing |
| E-04 Clinical evaluation | No clinical threshold or performance claim. Rows 10.15 and 15.13 marked as clinical evaluation with Prof Coghill and UoM, not blocking technical acceptance |
| E-05 Clinical acceptance | All 15 clinical-judgement scripts are split into a technical component (runs now) and a clinical component (pending clinical review). A named clinical reviewer is no longer an entry criterion. Separate exit criteria for technical and clinical acceptance. 13.13 is required before real-patient use, not for Goal E |
| E-06 Report naming | AS-35 is now School Progress Summary. Internal key `school_monitoring_summary` is preserved. A report approved before the rename keeps its original title and bytes. The old name appears nowhere user-facing (checked by `verify_pack.py`) |

## Required corrections

| # | Correction | What changed |
|---|---|---|
| 1 | SWAN | v1.0 scored an incomplete teacher form (C2, 2026-10-16) as a mean of 8 items. Under the approved conservative complete-response rule that is unsupported. v1.1 expects that submission to be **refused with no score for either domain**, then adds the completed session on 2026-10-19. Item keys corrected to `swan_01` to `swan_18`; domain key to `hyperactivity_impulsivity`; rounding to Monitor's 2 decimals |
| 2 | WFIRS-P | v1.0 used wrong domain keys (`social`, `risky`) and item key format, and gave means only. v1.1 uses `wfirsp_<domain>_NN`, full configured outputs (mean, total, count rated 2 or 3, school combined, overall), n/a as "na", blank as a distinct state, and no minimum-completion claim. Because Monitor's definition marks every item required, the blank case accepts documented outcome A (refused) or B (accepted, blank retained) and lists the conditions that always fail (Q-01) |
| 3 | AAP | v1.0 AS-15 expected an "AAP BP comparison". Removed. No acceptance criterion depends on an AAP value. `SYN-BP-STRUCT-1` (invented values, five vectors) tests only the lookup mechanics |
| 4 | Starting states and reset | 21 named states (ST-00 to ST-20), each with clock, case cut-offs, accounts and open sessions; every script references one. A nine-step reset with a baseline state fingerprint |
| 5 | Isolation | All records are new, in namespace `goal-e-v1.1`, named "(synthetic, Goal E)". v1.0 told Codex to extend the existing personas; v1.1 forbids it. Frozen demonstrator records are fingerprinted read-only before and after every run (E-F09) |
| 6 | SNAP-5 brand | AS-30 no longer expects "one consistent brand" across all three products. SNAP-5 keeps its own identity; nothing Threadline-branded is assumed on snap5.org. PD-8 consistency is structural, in each product's own branding |
| 7 | Optional D4 | The welcome-back summary (O-01) is no longer asserted in AS-27 or the C8 timeline. Optional O-01 to O-05 are listed in the matrix as "not asserted". T-01 to T-07 apply only within the approved D4 scope (Q-03) |
| 8 | Factual summaries | v1.0 AS-04 required "no AI-generated statements", a categorical ban. v1.1 permits factual summaries, including approved factual AI summarisation (10.17). It requires every statement to trace to a source and bars only unsupported clinical interpretation and storing AI text as confirmed fact |
| 9 | Traceability | v1.0's single "release gate" class lumped unfinished engineering with third-party dependencies. v1.1 has separate columns for engineering remaining, external dependency and clinical review. D3, D4 and PD rows are "engineering pending", not external. Benchmark split: 3 engineering, 21 external, 7 clinical, 5 usability, 2 owner decision |
| 10 | SNAP-5 lanes | Three lanes. L1 contract stub (rehearsal). L2: the real SNAP-5 application running a permitted synthetic instrument fixture `tl-synthetic-screening-v1`, which proves application-to-application integration (PD-3). L3: authoritative SNAP-5 instrument acceptance (blocked). Applied to AS-37, 40, 41, 44, 45, 46 and the harness task |
| 11 | Boundaries | Instrument permissions are listed per instrument in the dataset. AS-37 includes SNAP-5 results only where the export permission register permits. The real-document guard is stated. Severity 1 now includes any frozen-record change |
| 12 | Portable generators | No absolute paths. Inputs are bundled with provenance and hashes (`generators/inputs/INPUTS.json`). `--out` is optional. `verify_pack.py --rebuild` regenerates into a temporary directory and confirms identical bytes |

## Other changes

- **AS-01:** v1.0 invented a 60-second pass threshold with no approved basis. It is removed; the time is recorded only.
- **AS-26:** the C5 weight is loaded uncorrected in ST-01 so the correction can be applied in the script.
- **Matrix:** 373 rows become 384, adding E-01 to E-06 and O-01 to O-05.
- **Documents:** the three PDFs are byte-identical to v1.0. Fingerprints are unchanged:
  - `651acc33...` mateo-school-note;
  - `35ec8dcb...` priya-paediatric-letter;
  - `1c98f5df...` priya-school-report-2025.
- **Numeric fixture values:** regenerated, because the SWAN generator now draws a value for every item before masking. v1.0 numeric values are superseded. Seed 20261128 is unchanged.

## Verification done

- `verify_pack.py --rebuild` passes:
  - manifest hashes;
  - document fingerprints in three places;
  - independent recomputation of all SWAN (32) and WFIRS-P (11) expectations;
  - 47 scripts not executed and 15 clinical components pending;
  - no traceability gaps;
  - no old report name and no welcome-back assertion;
  - no em dashes;
  - byte-identical rebuild from a temporary directory.
- It also passes after the pack is copied to another path and after extraction from the ZIP. It fails, as it should, when a planted scoring error is introduced.
- Rounding mirrors Monitor's `Math.round(v * 100) / 100`, and domain and item keys match Monitor d426b666 (`swan.ts`, `wfirs-p.json`). This was checked by reading the code, not by running Monitor's scorer. E-F02 does that.

## Remaining limitations

1. **SNAP-5 L3 can't pass.** It has no definition, scoring or licence. L2 depends on Q-02: whether the real SNAP-5 app can run a non-SNAP-5 synthetic fixture.
2. **The WFIRS-P blank behaviour is unresolved in Monitor** (Q-01). The approved rule describes blanks as retained states, but the definition refuses them at submission. Both outcomes are accepted; the conditions that always fail are fixed.
3. **The SNAP-5 repository has not been seen,** so its fixtures and lanes are specified from the D3 contracts only.
4. **Navigator has no canonical requirement register.** AS-39 traces to approved decisions and Navigator's own criteria.
5. **Usability targets are provisional.** At the planned sample sizes, 95% is effectively all-or-nearly-all. Results are indicative, with denominators, not validated claims.
6. **Clinical acceptance needs advisors** for the 15 clinical components. Real-patient use needs an appointed clinical safety owner. Neither blocks technical acceptance.
7. **Licensing findings stand** and are not resolved by this pack: Navigator's SNAP-IV rights labelling, RCADS commercial use, PROMIS terms, SDQ electronic authorisation, the WFIRS-P rights holder and AAP permission.
8. **The D4 scope isn't confirmed** (Q-03), so AS-30 asserts only the Thread items that end up in approved D4 scope.
