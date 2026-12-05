# Independent QA Execution Guide for Ken v1.1

You run technical and functional acceptance. Clinical judgement isn't yours: route those lines to the clinical advisor (E-05).

## Before you start

- Confirm Goal E has formally started. Don't begin acceptance of unfinished software.
- Get from Codex:
  - environment URLs;
  - the three commit hashes;
  - synthetic role accounts (credentials kept outside evidence);
  - the loader self-check (E-F02) and the frozen-record guard report (E-F09).
- Check you're on a synthetic, non-production environment. Hosted demonstrators are read-only: inspect, never submit, approve, share or connect there.
- Run `python3 generators/verify_pack.py` and note the dataset SHA-256 from MANIFEST.json.

## For every script

1. Run the script's reset: `goal-e reset --state <startingState>`.
2. Record the state fingerprint. It must match the baseline. If not, stop and log it.
3. Act as the listed role with that role's own account, never an administrator shortcut.
4. Check every expected-visible and expected-data line. Data lines usually have an automated check: attach its output.
5. Record the technical outcome. If the script has a clinical component, mark it "pending clinical review" and pass the evidence on.
6. Confirm the frozen-record fingerprint is unchanged.

## Order of execution

| Day | Scripts | Why |
|---|---|---|
| 1 | AS-22, AS-09, AS-28, AS-25 | Access, gates, exclusions and contracts first; a failure here invalidates later evidence |
| 2 | AS-02 to AS-08, AS-11, AS-12 | Establishment and measurement |
| 3 | AS-13 to AS-20 | Treatment, physical, tolerability, sleep, longitudinal, review |
| 4 | AS-21, AS-23, AS-24, AS-26, AS-27, AS-10 | Family, communications, data, transitions |
| 5 | AS-31 to AS-38 | Reports and documents, with hash capture |
| 6 | AS-39 to AS-46 | Navigator, SNAP-5 and ecosystem journeys (L2 harness) |
| 7 | AS-01, AS-29, AS-30 | Usability and accessibility sessions |
| 8 | AS-47 technical review | With Oli |

## Running the usability study (AS-29, AS-11)

- **Participants:** at least 5 parents or carers, 5 clinicians and 3 teachers, all acting in synthetic roles. Record participant ID, role and prior familiarity only.
- **Reset:** run ST-20 before every participant.
- **Tasks:** each participant attempts the essential and safety-critical tasks for their role (UT-F1 to UT-T1, UT-S1 to UT-S7 in AS-29).
- **Per task, record:**
  - unassisted success;
  - correctness;
  - time, measured from the task prompt to correct completion;
  - wrong turns;
  - comments.
- **Ratings:** ease of use on a 1 to 5 scale after each role's task set.
- **Report:** k of n for every figure, per role group, with Wilson 95% intervals and a limitations note. At these sizes 95% means at most one unassisted failure in 20 attempts. Below 20 attempts it means zero. These are internal targets, not validated claims.
- **Check-in timing (AS-11):** take actual completion times, not the displayed estimate.

## SNAP-5

- Record which lane every result came from.
- An L1 run is rehearsal, never a pass.
- L3 stays "blocked: SNAP-5 definition and licence".
- On snap5.org, check that SNAP-5's own branding is intact. Don't expect Threadline branding there.

## When something is wrong

- **Severity 1:** privacy, safety, cross-product disclosure, data loss, unsupported clinical interpretation, or any frozen-record change. Stop that journey, log it with evidence and tell Oli the same day.
- **Anything unclear:** log it as a question, not a pass.

## What Ken doesn't do

- Judge clinical appropriateness.
- Change test data by hand. Use the loader and reset.
- Use real names, emails or documents.
- Mark anything passed without its evidence.
