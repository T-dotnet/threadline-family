# Goal E Approved Decision Register v1.1

28 November 2026. Machine-readable copy: `data/goal-e-decision-register-v1.1.json`.

These decisions are settled. This pack applies them and does not reopen them.

## Goal E decisions

| ID | Decision | What it means for acceptance | Scripts |
|---|---|---|---|
| E-01 | Clinician review preparation: **30 seconds** to understand the child's current situation; **2 minutes** to review key changes since the previous consultation; **5 minutes** to prepare a routine follow-up, assuming requested information has been collected | Timed tasks graded for correctness against the C5 answer key. Internal product usability targets, not validated performance claims | AS-04, AS-20, AS-29 |
| E-02 | Questionnaire burden: parent routine check-ins preferably **3 to 5 minutes**, ceiling **10**; child routine check-ins preferably **1 to 3 minutes**, ceiling **5**; longer collections need an explicit clinical purpose; measure actual completion times; preserve validated instrument integrity | AS-11 measures actual times from first item to submission. The ceiling is pass or fail; the preferred range is reported with its denominator | AS-11, AS-29 |
| E-03 | General usability: essential tasks unassisted **95%**; safety-critical tasks correct **100%**; unnecessary repeated entry **zero**; ease-of-use satisfaction **at least 4 of 5**; connecting two existing accounts **under 2 minutes**; adding an everyday observation **under 30 seconds** | Provisional internal targets. Human usability testing, with sample sizes, denominators and limitations documented (AS-29 design) | AS-02, AS-04, AS-21, AS-29, AS-42 |
| E-04 | Clinical evaluation methodology and performance targets to be developed with Professor David Coghill and the University of Melbourne | No clinical effectiveness threshold or clinical performance claim anywhere. Does not block synthetic technical acceptance | Matrix rows 10.15, 15.13 |
| E-05 | Technical acceptance separate from clinical acceptance. Codex and Ken verify technically and functionally; clinical advisors then review methodology, workflows, measurement presentation and safety boundaries. A clinical safety owner is formally appointed before real-patient use | Each of the 15 relevant scripts has a technical component (runs now) and a clinical component (pending clinical review) | The 15 listed in plan section 2 |
| E-06 | Five Monitor report names: Clinical Review Report, Family Review Summary, GP Progress Report, Discharge Summary, School Progress Summary | School Progress Summary replaces School Monitoring Summary in user-facing requirements. Internal identifiers and earlier approved immutable reports are unchanged | AS-31 to AS-35 |

## Ecosystem decisions carried from D3 v1.2

| ID | Decision |
|---|---|
| PD-1 | Navigator shows original SNAP-5 results, attributed, without scoring or interpreting them |
| PD-2 | Links are single-use, expire after 7 days, and can be revoked or regenerated |
| PD-3 | Genuine SNAP-5 integration is required; stubs for automated testing only |
| PD-4 | Original documents can be transferred |
| PD-5 | All eligible items by default, or selected items |
| PD-6 | Persistent connections with automatic sync; optional approval per transfer |
| PD-7 | Directional sync: SNAP-5 to Navigator, SNAP-5 to Monitor, Navigator to Monitor |
| PD-8 | Consistent Connected Products settings |
| PD-9 | Families can connect to Monitor without a clinician; family-provided history until reviewed |
| PD-10 | Families and clinicians can initiate; clinician initiation never bypasses family authorisation |
| PD-11 | Compatible screening can contribute to monitoring after clinician confirmation; baseline separate |
| PD-12 | Connections sit outside paid-access gates and unlock nothing |
| PD-13 | The Navigator Evidence Report includes original SNAP-5 results where permitted; released reports stay immutable |

## Constraints applied in this pack (not new decisions)

| Constraint | Source |
|---|---|
| Interim SWAN complete-response scoring; WFIRS-P blank and n/a distinct, no minimum-completion claim | Goal D2.1 scoring matrix |
| AAP blood-pressure table values permission-gated; structural synthetic fixtures only | Goal D2.1; licensing readiness |
| SNAP-5 keeps its independent brand; no Threadline branding change on snap5.org without its owners' approval | Thread brief section 7; this brief |
| Thread O-01 to O-05 (including the welcome-back summary) carry no mandatory acceptance criterion unless separately approved | Thread brief section 9; this brief |
| Approved factual summarisation, including factual AI summarisation, is permitted; unsupported AI-generated clinical interpretation is not; AI hypotheses are never confirmed facts | This brief; D3 restrictions |
| Real documents need malware scanning and security approval first | D3 v1.2 |
