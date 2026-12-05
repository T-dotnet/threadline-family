# Threadline Product Acceptance and Synthetic Patient Journey Pack - Acceptance Plan v1.1

28 November 2026. Synthetic data only. Prepared for Goal E. **No test described here has been run or passed.**

Activates once Goals D3 and D4 are reported complete. Supersedes v1.0.

## 1. Summary

The pack gives Goal E:

- **eight synthetic families** whose journeys cross all three products, each held as isolated, resettable records in their own namespace (`goal-e-v1.1`);
- **longitudinal datasets** with expected results that follow the approved Goal D2.1 scoring rules;
- **three synthetic PDF documents** with verified SHA-256 fingerprints (unchanged from v1.0);
- **47 acceptance scripts**, each with a reproducible starting state and a reset command;
- **separate technical and clinical components** for the 15 scripts with clinical judgement (E-05);
- **a 384-row traceability matrix** that says, for every requirement, whether what remains is engineering, an external dependency, clinical review, human usability testing or organisational evidence;
- **an approved decision register** (E-01 to E-06, plus PD-1 to PD-13);
- **portable generators and a verifier** that rebuild every data file byte for byte.

| Deliverable | Where |
|---|---|
| Acceptance plan | This file |
| Synthetic datasets | `data/goal-e-synthetic-patients-v1.1.json` |
| Acceptance scripts | `data/goal-e-acceptance-scripts-v1.1.json` |
| Starting states and reset | `data/goal-e-starting-states-v1.1.json` |
| Traceability matrix | `data/goal-e-traceability-matrix-v1.1.csv` |
| Fixture generation scripts | `generators/` |
| Original documents and fingerprints | `documents/`, `documents/FINGERPRINTS.sha256` |
| Approved decision register | `03-decision-register-v1.1.md`, `data/goal-e-decision-register-v1.1.json` |
| Codex and Ken handover | `04-codex-handover-v1.1.md`, `05-ken-qa-guide-v1.1.md` |
| Changes from v1.0 | `02-reconciliation-report-v1.1.md` |

## 2. Purpose and boundary

**Purpose:** to verify, after Goals D3 and D4, that the three products deliver the approved scope, using synthetic data only.

**Boundary:**
- No new scope.
- Approved decisions are not reopened.
- Benchmark statuses are reproduced, not changed. Only Goal E execution evidence can change them, through the normal reconciliation.

### Two kinds of acceptance (E-05)

| | Technical and functional acceptance | Clinical acceptance |
|---|---|---|
| Who | Codex (automated) and Ken (browser and usability) | Clinical advisors |
| What | Behaviour, data, permissions, scoring against fixtures, usability measures | Scientific methodology, clinical workflows, measurement presentation, safety boundaries |
| Scripts | All 47 | The clinical components of 15 scripts |
| Gate | Required for synthetic technical acceptance | Required before clinical acceptance; never a precondition for technical acceptance |
| Before real-patient use | | A formally appointed clinical safety owner (13.13) |

The 15 scripts with a clinical component are AS-04, 07, 13, 14, 18, 20, 31 to 35, 37, 43, 46 and 47. Each one's technical part runs on its own. Its clinical questions are recorded as "pending clinical review".

Clinical evaluation methodology and performance targets will be developed with Professor David Coghill and the University of Melbourne (E-04). This pack sets no clinical effectiveness threshold and makes no clinical performance claim.

### Four test modes

| Mode | Who | Scripts | Examples |
|---|---|---|---|
| Automated | CI and the Codex harness | 36 | Scoring against fixtures, access refusals, contracts, D3 harness, hashes |
| Browser inspection | Ken | 39 | What a family or clinician actually sees |
| Human usability review | Ken with participants | 10 | Task success, times, ratings (E-01 to E-03) |
| Clinical judgement | Clinical advisor | 15 | Accuracy, audience suitability, no unsupported interpretation |

A script's technical outcome needs every technical mode it lists to pass.

### Three SNAP-5 test lanes

Six scripts involve SNAP-5: AS-37, 40, 41, 44, 45 and 46. The lanes are not interchangeable.

| Lane | What runs | What it proves | Status |
|---|---|---|---|
| L1 Contract stub | Stub in CI | Contract handling only. Rehearsal, never acceptance (PD-3) | Usable now |
| L2 Application to application | The real SNAP-5 application, in a synthetic environment, running the permitted synthetic instrument fixture `tl-synthetic-screening-v1` (6 items, keys only, no SNAP-5, SNAP-IV or SWAN content) | Genuine integration between the real applications (PD-3) | Activates after D3 |
| L3 Authoritative SNAP-5 | Real SNAP-5 instrument content | SNAP-5 instrument acceptance | Blocked until the SNAP-5 definition, scoring and licence are issued |

Integration can be accepted at L2 before L3 is possible. An L1 pass is recorded as rehearsal only.

### Environments

| Environment | Use | Rule |
|---|---|---|
| Local three-app harness: SNAP-5, Navigator on `@supabase/lite`, Monitor on its synthetic Supabase | All write-capable tests | Synthetic data and per-pair credentials only |
| Dedicated non-production instances, if Codex provisions them | Browser and usability sessions | Reset to the script's starting state before each run |
| Hosted private demonstrators (Monitor gate, snap5.org gate) | Read-only inspection only | No write-capable test is run against a hosted app. Never Navigator's prod-linked project |

### Isolation, starting states and reset

- Every Goal E record has an external ID starting `goal-e-v1.1:` and a name ending "(synthetic, Goal E)".
- Monitor's historically frozen demonstrator personas and their existing acceptance evidence are never modified, reseeded or deleted. The loader fingerprints them read-only before and after every reset. Any change is a severity 1 defect and stops the run.
- 21 named starting states (ST-00 to ST-20) cover all 47 scripts. Each has a test-clock date, per-case timeline cut-offs, accounts and open sessions.
- The command is `goal-e reset --state ST-xx`. It runs a nine-step common procedure (in the starting-states file):
  - delete namespace records only;
  - load through the products' own APIs or RPCs, so server-side scoring and audit run;
  - set the clock;
  - run the self-check;
  - record a state fingerprint that must match its baseline on every later reset.
- Reset before every run and, for usability, before every participant.

### Entry criteria

- Goals D3 and D4 are reported complete by Codex, with their own suites green.
- E-F01 to E-F08 (handover) are delivered: loader, self-check, reset and runners.
- The loader self-check reports zero unexplained mismatches against the fixtures.
- The frozen-record fingerprint check is in place.
- Evidence storage is ready (section 9).

A clinical advisor being named is **not** an entry criterion for technical acceptance (E-05).

### Exit criteria

**Technical acceptance:**
- every script's technical component is passed with evidence, failed with a defect, or blocked with a named dependency from the matrix;
- no open severity 1 or 2 defect;
- every traceability row has a recorded outcome;
- AS-47's technical review is signed by Oli and Ken.

**Clinical acceptance (separate):**
- every clinical component is reviewed, with the advisor's answers recorded;
- AS-47's clinical review is recorded.

**Real-patient use (not part of Goal E):**
- a clinical safety owner is appointed;
- the release gates in the licensing readiness package are met.

### Severity

| Severity | Meaning | Effect |
|---|---|---|
| 1 | Safety, privacy, cross-product disclosure, data loss or corruption, unsupported clinical interpretation, any change to a frozen record | Blocks; fix and re-run the whole affected journey |
| 2 | A core journey can't be completed | Blocks |
| 3 | Works, but confusing, inconsistent or slow | Product owner decides |
| 4 | Cosmetic | Logged |

## 3. Synthetic patient journey catalogue

Everything here is fictional. These are not clinical cases, evidence or treatment guidance. Medication appears only as "Medication A (synthetic placeholder)", dose levels 1 to 3. Names echo Monitor's evaluation personas for familiarity only. The Goal E records are separate and new.

| Case | Child | Journey | Starts in | What it tests |
|---|---|---|---|---|
| C1 | Mateo, 6 | Initial concerns, begins with screening | SNAP-5 | Teacher higher than parent; onward sharing off; teacher-note PDF |
| C2 | Priya, 9 | Assessment preparation, then ongoing care (flagship) | Navigator | Evidence Report v1 then v2 with SNAP-5 section; two PDFs; clinician request; refused incomplete SWAN then completed; relay duplicate |
| C3 | Anika, 10 | Independent family monitoring | Monitor | Holiday fluctuation; diary with two nights not recorded; clinician joins later |
| C4 | Eli, 7 | Newly diagnosed, beginning treatment | Monitor | Two households who disagree; work-up; WFIRS-P with n/a items; CGI-S |
| C5 | Noah, 9 | Medication titration | Monitor | Six reviews; tolerability, weight, BP and pulse change; holiday gap; weight correction; E-01 answer key |
| C6 | Zoe, 12 | Stable symptoms, persistent impairment | Monitor | Flat SWAN, social impairment; blank WFIRS-P item; School Progress and Family Review summaries |
| C7 | Kai, 15 | Adolescent perspective, confidentiality | Monitor | Clinician-only content; teacher declined; RCADS-25 refused; SNAP-5 adolescent variant (L3 blocked) |
| C8 | Ruby, 13 | Change of clinician, return after 14 months | Monitor | Discharge Summary; previous clinician loses access; sync gap reconciled; new teacher is a new series |

### Dataset rules

**SWAN (interim, PhenX px121502).**
- Items `swan_01` to `swan_18`, domains `inattention` and `hyperactivity_impulsivity`.
- Domain means only, 2 decimals, rounded as Monitor rounds.
- All 18 items are required (conservative complete-response configuration). An incomplete submission is refused and neither domain is scored. Missing is never zero.
- C2 tests this with a teacher session refused on 2026-10-16 and completed on 2026-10-19.

**WFIRS-P (2011-10).**
- Configured aggregates per domain: mean, total, and count of items rated 2 or 3. Also school combined and overall, 2 decimals.
- n/a is an answered state with raw value "na", excluded from every number.
- A blank is its own state. It is never recoded to 0 or n/a and is reported separately. No minimum-completion claim is made.
- Monitor's current definition marks every item required, so a blank may be refused at submission. The fixture accepts either documented outcome:
  - A: refused, no score;
  - B: accepted with the blank retained, outputs as fixtured, labelled incomplete.
- It lists the conditions that always fail. Which outcome Monitor implements is open question Q-01.

**Physical references.**
- Fixtures carry inputs only. Growth (CDC 2000 LMS) and pulse (NHANES NHSR No. 41) come from Monitor's server, checked against its verified vectors.
- **AAP blood-pressure table values are permission-gated and appear nowhere.**
- `SYN-BP-STRUCT-1` is an invented, clearly labelled structural fixture with five vectors. It tests only the lookup mechanics: completed-year age row, nearest height-centile column and lower-inclusive bands.

**Other instruments.**
- SNAP-IV: Navigator raw responses, item keys only.
- CGI: clinician-entered.
- Tolerability: item-level, no composite.
- Instrument wording appears nowhere. Each instrument's permission status is listed in the dataset.

**Documents.** Stamped "SYNTHETIC TEST DOCUMENT". Fingerprints verified in three places: the dataset, `FINGERPRINTS.sha256` and the manifest. Real documents stay barred until malware scanning and security approval (D3 v1.2).

**Authority.** Monitor's verified scorer prevails. A mismatch is a finding to investigate, never a fixture edit.

## 4. Connected ecosystem journeys

The 62 Goal D3 scenarios stay canonical and are reused, not restated.

| Journey | Script | Case | D3 scenarios | Added checks |
|---|---|---|---|---|
| E1 Begin with screening | AS-40, AS-41 | C1, C2 | AT-01, 02, 10, 19, 40 | Screening free and voluntary; L2 proves integration |
| E2 Begin in Monitor | AS-42 | C3 | AT-03, 41, 62 | Useful before any connection; zero repeated entry |
| E3 Navigator to care | AS-43 | C2 | AT-04, 05, 09, 42 to 44, 46 | Request shares nothing until the family decides |
| E4 Family in control | AS-44 | C2, C4 | AT-06, 12 to 14, 26 to 30, 38 | Control one step away |
| E5 Things go wrong safely | AS-45 | C2, C8 | AT-07, 08, 11, 15 to 18, 20, 31 to 34, 39, 51 to 58 | Plain refusals; no absolute promises |
| E6 Science stays honest | AS-46 | C2, C7 | AT-17, 35, 36, 45 | Non-equivalence explained |
| Reports and documents | AS-37, AS-38 | C1, C2 | AT-21 to 24, 47 to 50, 59, 60 | Read as a family and clinician would |
| Settings and Thread | AS-30 | C1 to C3 | AT-37, 61 | SNAP-5 identity preserved |
| Monitor transitions | AS-21, AS-27 | C3, C8 | AT-41, 56, 62 | No re-entry; no inherited access |

Every journey must show:
- **continuity:** an item arrives once, with original dates;
- **consent:** nothing moves without the family's choice;
- **attribution:** product, person, role and date on every item;
- **scientific compatibility:** no joined series;
- **review boundaries:** received items are history until a clinician acts, and baselines are separate.

## 5. Acceptance scripts

Each of the 47 scripts in `goal-e-acceptance-scripts-v1.1.json` specifies:
- requirement and decision references;
- starting state and reset command;
- role, preconditions and actions;
- expected visible behaviour, and expected data and permission behaviour;
- evidence;
- technical pass criteria;
- clinical questions (where relevant), SNAP-5 lanes (where relevant) and approved measures (where relevant).

One fail rule covers all of them: any expected behaviour absent, any extra disclosure, any unsupported clinical interpretation, or any unexplained error. Every script starts "not executed".

**Script changes in v1.1** (detail in the reconciliation report):

| Script | Change |
|---|---|
| AS-01 | Unapproved 60-second target removed; time recorded only |
| AS-04 | Factual summaries permitted, and every statement must trace to source; E-01 30-second comprehension; E-03 30-second observation |
| AS-05 | Complete-response SWAN: refusal then completion |
| AS-08 | WFIRS-P outputs and the A/B blank rule |
| AS-11 | Actual completion times against E-02 ceilings, not displayed estimates |
| AS-15 | AAP removed from expectations; structural vectors only |
| AS-20 | E-01 2-minute and 5-minute targets |
| AS-27 | Welcome-back summary no longer asserted |
| AS-29 | Full E-03 usability study design |
| AS-30 | SNAP-5's independent branding preserved |
| AS-35 | School Progress Summary; internal key and earlier approved reports preserved |
| AS-37, 40, 41, 44, 45, 46 | SNAP-5 lanes |
| 15 scripts | Technical and clinical components split |

## 6. Pillar acceptance criteria

These are judged in AS-47 from the listed scripts' evidence. Targets from E-01 to E-03 are internal usability targets, not validated performance claims. Every result is reported with its denominator.

### Radical Simplicity

| Criterion | Acceptance | Evidence |
|---|---|---|
| Essential tasks | 95% or more completed without assistance, reported k of n per role group (E-03) | AS-29 |
| Safety-critical tasks | 100% completed correctly (E-03) | AS-29 |
| Repeated entry | Zero unnecessary repeated entries across onboarding, transfer and the move into care (E-03) | AS-02, AS-21, AS-42 |
| Ease of use | Mean rating of 4 or more out of 5 per role group (E-03) | AS-29 |
| Connecting accounts | Two existing product accounts connected in under 2 minutes (E-03) | AS-29 (UT-F3), AS-43 |
| Everyday observation | Added in under 30 seconds (E-03) | AS-04, AS-29 (UT-F2) |
| Questionnaire burden | Actual routine check-in times within ceilings: parent 10 minutes, child 5; share within the preferred range (parent 3 to 5, child 1 to 3) reported; longer collections only with a recorded clinical purpose; instruments never split (E-02) | AS-11 |
| Clinician preparation | 30 seconds to understand the current situation; 2 minutes for changes since the previous consultation; 5 minutes to prepare a routine follow-up, with requested information collected (E-01) | AS-04, AS-20, AS-29 |

### Embedded Science

| Criterion | Acceptance | Evidence |
|---|---|---|
| Accurate provenance | Every sampled statement traces to source, informant and date | AS-03, AS-04 |
| Correct measurement | Scores match the fixtures under the D2.1 rules; separate series per rater; blank versus n/a | AS-05, AS-06, AS-08, AS-18 |
| Limitations shown | Reference comparisons labelled; no AAP-derived classification; screening not a diagnosis | AS-15, AS-37 |
| Factual, not interpretive | Factual summaries, including approved factual AI summarisation, are allowed. Nothing goes beyond the sources, and AI-assisted text is never stored as a confirmed clinical fact | AS-04, AS-14, AS-16, AS-46 |

### Connected Ecosystem

| Criterion | Acceptance | Evidence |
|---|---|---|
| Genuine continuity | Proven at L2 between the real applications | AS-41 to AS-43 |
| Family-controlled sharing | Every share, change and stop is the family's action, visible in Thread activity | AS-44 |
| The Thread | Approved D4 Thread items present; optional O-01 to O-05 not asserted; SNAP-5 identity preserved | AS-30 |
| Original information preserved | Hashes match; released reports byte-identical; corrections keep the original | AS-26, AS-37, AS-38 |

### Seamless Integration

| Criterion | Acceptance | Evidence |
|---|---|---|
| Approved interoperability works | Contracts pass against synthetic receivers | AS-25 |
| Reports | All five report families pass their audience checks under their approved names | AS-31 to AS-37 |
| Implemented versus awaiting validation | External integrations labelled as awaiting validation | AS-23, AS-25 |

## 7. Report and document acceptance

Five approved Monitor report names (E-06): **Clinical Review Report, Family Review Summary, GP Progress Report, Discharge Summary, School Progress Summary.**
- Internal identifiers are unchanged (for example `school_monitoring_summary`).
- A report approved before the rename keeps its original title and bytes. Only new versions carry the new name.

| Report | Script | Case | Audience checks | Must not contain |
|---|---|---|---|---|
| Clinical Review Report | AS-31 | C5 | Full clinician snapshot, medication context, tolerability without attribution | Dose recommendations; causal claims |
| Family Review Summary | AS-32 | C6, C7 | Family language; approved and shared status | Teacher or child responses unless authorised; Kai's clinician-only content |
| GP Progress Report | AS-33 | C5 | Concise; designated synthetic recipient only | Content beyond approved fields |
| Discharge Summary | AS-34 | C8 | Prepared at the end of Dr Ahmed's care | Departing clinician's live access afterwards |
| School Progress Summary | AS-35 | C6 | Family-approved, school-relevant functioning and goals | Diagnosis or medication detail beyond approved fields |
| Diagnostic Background Summary | AS-36 | C2 | Imported background with attribution | Any software diagnostic conclusion |
| Navigator Evidence Report | AS-37 | C2 | SNAP-5 section in v2 only, verbatim, where the export permission register permits | Navigator interpretation; any change to v1 |
| Original documents | AS-38 | C1, C2 | Originals with attribution; hash verified | Restricted documents; real documents |

Common evidence for each report:
- the draft and the approved PDF;
- the approved PDF's SHA-256, before and after a superseding version;
- the access result for each audience;
- the clinical advisor's audience check (clinical component).

## 8. Traceability

The full matrix is in `goal-e-traceability-matrix-v1.1.csv`, with 384 rows. Each row records:
- the canonical status, reproduced and not changed;
- the scripts that test it;
- its coverage class;
- what remains, in three separate columns: engineering, external dependency and clinical review.

Unfinished engineering is never recorded as an external dependency.

| Coverage class | Meaning | Benchmark | Other sets |
|---|---|---|---|
| Acceptance | Verified behaviour with a script | 180 | 21 D2 supplementary; E-01, 02, 03, 06 |
| Engineering pending | Unfinished in-product work Codex owns, tested in Goal E once built | 3 (01.06, 10.17, 15.05) | 13 decisions PD-1 to PD-13; 62 D3 scenarios; 7 Thread essentials |
| External dependency | A third party must act: licence, permission, partner, provider, zone authority | 21 | D2-022 |
| Clinical review | Clinical advisors, clinical evaluation (E-04) or safety-owner appointment (E-05) | 7 | E-04, E-05 |
| Human usability testing | Approved targets now exist; measured in AS-11 and AS-29 | 5 (10.13, 13.17, 14.01, 14.04, 15.02) | |
| Organisational evidence | Document or operational evidence, not product behaviour | 16 | |
| Owner decision | Owner approval and a validated need | 2 (13.01, 13.02) | |
| Deferred | Outside current scope | 2 | |
| Excluded boundary | AS-28 confirms absence | 33 | |
| Not asserted | Optional Thread items O-01 to O-05 | | 5 |

There are no gaps: every row has a test or a named route to an outcome.

## 9. Acceptance evidence checklist

One folder per run: `evidence/<script id>/<run date>/`.

**Every script:**
- run record: script, case, starting state, state fingerprint, frozen-record fingerprints before and after, app commit hashes, dataset SHA-256, tester, date and time;
- technical outcome: passed, failed (defect ID) or blocked (dependency from the matrix);
- clinical outcome, where relevant: pending, accepted or changes required;
- an expected-versus-actual note for each expected line.

**By mode:**
- **Automated:** runner output (JUnit or JSON), command, exit code.
- **Browser:** screenshots `<step>-<role>.png` at desktop width, plus phone width for family roles; a recording for multi-step journeys; the console log.
- **Usability:**
  - participant ID and synthetic role only;
  - per task: unassisted success, correctness, time, wrong turns and verbatim comments;
  - rating;
  - k of n, with Wilson 95% interval;
  - limitations.
- **Clinical:** advisor name and role, each question, answer and reason, signature.
- **SNAP-5:** the lane each result came from.

**Close-out:**
- matrix updated row by row;
- no open severity 1 or 2;
- AS-47 technical review signed, clinical review recorded;
- evidence archived with a SHA-256 manifest.

## 10. Execution sequence (when activated)

| Step | What | Who | Done when |
|---|---|---|---|
| 0 | Readiness: D3 and D4 reported complete; Q-01 to Q-04 answered or noted | Oli, Codex | Recorded |
| 1 | Fixtures, loader, reset and runners (E-F01 to E-F09) | Codex | Self-check and frozen-record check attached; every state resets to its baseline fingerprint |
| 2 | Automated pass: every automated part; D3 harness at L1 (rehearsal), then L2 | Codex | Results in evidence folders |
| 3 | Independent technical execution | Ken | Every technical component has an outcome |
| 4 | Usability and accessibility study (AS-11, AS-29) | Ken with participants | k of n results, denominators and limitations filed |
| 5 | Fix and re-run severity 1 and 2; re-run whole affected journeys | Codex, then Ken | None open |
| 6 | Technical sign-off (AS-47) | Oli and Ken | Signed |
| 7 | Clinical review of the 15 clinical components | Clinical advisors | Reviewed; does not gate step 6 |
| 8 | L3 SNAP-5 instrument acceptance | Codex and Ken | When the SNAP-5 definition and licence exist |

Before real-patient use: a clinical safety owner is appointed and the licensing release gates are met. Neither is part of Goal E.
