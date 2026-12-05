"""Goal E acceptance scripts, starting states, decision register and traceability, v1.1.

Synthetic only. Nothing here has been executed and no script is marked passed.
Portable: inputs are read from generators/inputs/ next to this file.
Usage:  python3 build_scripts.py [--out ../]
"""
import argparse, collections, csv, hashlib, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(HERE, "inputs")
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.normpath(os.path.join(HERE, "..")))
OUT = ap.parse_args().out
os.makedirs(os.path.join(OUT, "data"), exist_ok=True)
VERSION = "1.1"
DATASET = "data/goal-e-synthetic-patients-v1.1.json"

RS, ES, CE, SI = "Radical Simplicity", "Embedded Science", "Connected Ecosystem", "Seamless Integration"
A, B, U, CJ = "automated", "browser inspection", "human usability review", "clinical judgement"
FAIL = ("Any expected behaviour absent, any extra disclosure, any unsupported clinical interpretation, "
        "or any unexplained console or server error is a fail.")

# ------------------------------------------------------------------ starting states
COMMON_RESET = [
    "Refuse to run unless every target is a synthetic, non-production environment (never a hosted demonstrator, never Navigator's prod-linked project)",
    "Fingerprint Monitor's historically frozen demonstrator records read-only (canonical export, SHA-256)",
    "Delete only records whose external ID starts with 'goal-e-v1.1:' in each app in scope",
    "Verify the dataset file SHA-256 against MANIFEST.json, then load each case's timeline up to its cut-off through the products' own APIs or RPCs so server-side scoring and audit run",
    "Open the listed sessions without responses",
    "Set the test clock",
    "Run the loader self-check (E-F02) and attach its report",
    "Compute the state fingerprint (canonical namespace export without generated IDs or timestamps); the first reset records the baseline, every later reset must match it",
    "Re-fingerprint the frozen records; any difference from step 2 is a severity 1 defect and stops the run"]

STATES = {
    "ST-00": {"title": "Clean synthetic environment", "clock": "2026-11-28", "apps": ["snap5", "navigator", "monitor"],
              "cases": {}, "accounts": ["ge-admin"], "openSessions": []},
    "ST-01": {"title": "Monitor caseload", "clock": "2026-11-26", "apps": ["monitor"],
              "cases": {"C2": "2026-11-25", "C4": "2026-09-29", "C5": "2026-10-21", "C6": "2026-11-10", "C7": "2026-08-04", "C8": "2026-09-02"},
              "notes": "C5 weight for 2026-08-12 is loaded as originally entered (24.9) with the correction left unapplied, so AS-26 can apply it",
              "accounts": ["ge-clin-lin (C2, C4, C5, C6)", "ge-clin-rossi (C8)", "ge-clin-b (shares C2)", "ge-clin-ahmed (relationship to C8 ended 2025-07-01)", "ge-admin", "family accounts per case"],
              "openSessions": ["C2 teacher request 2026-11-25 (outstanding)", "C5 review due 2026-10-21"]},
    "ST-02": {"title": "C4 before registration", "clock": "2026-09-15", "apps": ["monitor"], "cases": {},
              "accounts": ["ge-clin-lin"], "openSessions": []},
    "ST-03": {"title": "C2 released in Navigator, connected, not yet imported", "clock": "2026-08-27", "apps": ["navigator", "monitor"],
              "cases": {"C2": "2026-08-27"}, "accounts": ["ge-parent-sam", "ge-clin-lin (approved, request accepted)"],
              "openSessions": ["Monitor evidence inbox holds the Navigator package, not confirmed"]},
    "ST-04": {"title": "C2 follow-up collection open", "clock": "2026-10-16", "apps": ["monitor"],
              "cases": {"C2": "2026-10-14"}, "accounts": ["ge-parent-sam", "ge-teacher-okafor", "ge-clin-lin"],
              "openSessions": ["C2 teacher SWAN (fixture 2026-10-16 then 2026-10-19)", "C2 parent SWAN (fixture 2026-11-25; advance clock to 2026-11-25)"]},
    "ST-05": {"title": "Multi-rater and functioning collection open", "clock": "2026-09-16", "apps": ["monitor"],
              "cases": {"C4": "2026-09-15", "C6": "2026-05-12"}, "accounts": ["ge-parent-hannah", "ge-parent-chris", "ge-teacher-patel", "ge-parent-ben", "ge-clin-lin"],
              "openSessions": ["C4 SWAN x3 (2026-09-16 to 18)", "C4 WFIRS-P 2026-09-16", "C6 WFIRS-P 2026-08-11 (blank item)"]},
    "ST-06": {"title": "Adolescent and instrument catalogue", "clock": "2026-08-04", "apps": ["monitor"],
              "cases": {"C7": "2026-08-03"}, "accounts": ["ge-clin-lin", "ge-parent-jo", "ge-admin"], "openSessions": ["C7 consultation 2026-08-04"]},
    "ST-07": {"title": "Scheduling and communications", "clock": "2026-11-26", "apps": ["monitor"],
              "cases": {"C2": "2026-11-25", "C5": "2026-10-21"}, "accounts": ["ge-clin-lin", "families", "designated synthetic recipients only"],
              "openSessions": [], "notes": "No schedules set; communications provider restricted to designated synthetic recipients"},
    "ST-08": {"title": "Routine check-ins open", "clock": "2026-11-26", "apps": ["monitor"],
              "cases": {"C2": "2026-11-25", "C5": "2026-10-21", "C7": "2026-08-04"}, "accounts": ["family and facilitated child accounts"],
              "openSessions": ["One routine parent check-in per case", "One facilitated child check-in for C7 (in consultation)"]},
    "ST-09": {"title": "C4 baseline done, work-up not started", "clock": "2026-09-22", "apps": ["monitor"],
              "cases": {"C4": "2026-09-18", "C5": "2026-07-01"}, "accounts": ["ge-clin-lin"], "openSessions": []},
    "ST-10": {"title": "C3 independent family record", "clock": "2026-09-07", "apps": ["monitor", "navigator"],
              "cases": {"C3": "2026-09-07"}, "accounts": ["ge-parent-meera", "ge-clin-c3 (not yet invited)"], "openSessions": ["C3 sleep diary week of 2026-07-06 (for AS-17 entry)"]},
    "ST-11": {"title": "C8 before return", "clock": "2026-08-20", "apps": ["navigator", "monitor"],
              "cases": {"C8": "2026-03-01"}, "accounts": ["ge-parent-nicole", "ge-clin-ahmed (ended)", "ge-clin-rossi (not yet invited)"],
              "openSessions": [], "notes": "Navigator to Monitor connection last synced before 2026-08-20 so the not-synced warning appears"},
    "ST-12": {"title": "C8 end of previous care", "clock": "2025-07-01", "apps": ["monitor"],
              "cases": {"C8": "2025-06-12"}, "accounts": ["ge-clin-ahmed (active)", "ge-parent-nicole"], "openSessions": ["Discharge Summary not yet drafted"]},
    "ST-13": {"title": "Navigator new family", "clock": "2026-05-04", "apps": ["navigator"],
              "cases": {}, "accounts": ["ge-parent-sam (not yet registered)", "ge-teacher-okafor"], "openSessions": []},
    "ST-14": {"title": "SNAP-5 new screening", "clock": "2026-03-02", "apps": ["snap5", "navigator", "monitor"],
              "cases": {}, "accounts": ["no SNAP-5 account needed to complete"], "openSessions": []},
    "ST-15": {"title": "C2 Evidence Report v1 sealed, SNAP-5 not yet connected", "clock": "2026-06-03", "apps": ["snap5", "navigator"],
              "cases": {"C2": "2026-06-01"}, "accounts": ["ge-parent-sam", "ge-clin-lin (share token)"],
              "openSessions": ["C2 SNAP-5 screening completed 2026-03-04, not connected"]},
    "ST-16": {"title": "Documents ready to share", "clock": "2026-08-20", "apps": ["navigator", "monitor"],
              "cases": {"C1": "2026-03-20", "C2": "2026-08-20"}, "accounts": ["ge-parent-lucia", "ge-parent-sam", "ge-clin-lin"],
              "openSessions": ["Navigator to Monitor connection active; documents not yet shared"]},
    "ST-17": {"title": "D3 harness scenario setup", "clock": "per scenario", "apps": ["snap5", "navigator", "monitor"],
              "cases": {"per D3 scenario": "Goal E namespace"}, "accounts": ["per D3 scenario"], "openSessions": [],
              "notes": "Each D3 scenario's own setup is canonical. The harness resets to ST-00 and applies that setup before every scenario"},
    "ST-18": {"title": "Export, backup and contract receivers", "clock": "2026-11-26", "apps": ["monitor"],
              "cases": {"C2": "2026-11-25"}, "accounts": ["ge-admin", "ge-clin-lin"], "openSessions": [],
              "notes": "Disposable restore target and synthetic FHIR, SMART, SmartForms and secure-messaging receivers running; no live external endpoint"},
    "ST-19": {"title": "Thread across products (after D4)", "clock": "2026-09-08", "apps": ["snap5", "navigator", "monitor"],
              "cases": {"C1": "2026-03-10", "C2": "2026-08-27", "C3": "2026-09-08"}, "accounts": ["family accounts"], "openSessions": []},
    "ST-20": {"title": "Usability session", "clock": "2026-11-26", "apps": ["navigator", "monitor"],
              "cases": {"C2": "2026-11-25", "C3": "2026-09-07", "C5": "2026-10-21"},
              "accounts": ["one fresh synthetic account per participant per role"], "openSessions": ["Per task precondition, listed in AS-29"],
              "notes": "Reset before every participant, so each participant meets the same state"}}
for k, v in STATES.items():
    v["resetCommand"] = f"goal-e reset --state {k} --dataset {DATASET}"
    v["resetProcedure"] = "common"

# ------------------------------------------------------------------ approved decisions
E_DECISIONS = {
    "E-01": {"title": "Clinician review preparation", "status": "Approved",
             "targets": {"understandCurrentSituationSeconds": 30, "reviewChangesSincePreviousConsultationSeconds": 120, "prepareRoutineFollowUpSeconds": 300},
             "conditions": ["The 5-minute target assumes requested information has been collected"],
             "nature": "Internal product usability targets, not validated performance claims", "scripts": ["AS-04", "AS-20", "AS-29"], "benchmark": ["14.01"]},
    "E-02": {"title": "Questionnaire burden", "status": "Approved",
             "targets": {"parentRoutinePreferredMinutes": [3, 5], "parentRoutineCeilingMinutes": 10, "childRoutinePreferredMinutes": [1, 3], "childRoutineCeilingMinutes": 5},
             "conditions": ["Longer collections require an explicit clinical purpose", "Measure actual completion times, not displayed estimates", "Preserve validated instrument integrity"],
             "nature": "Approved product rule", "scripts": ["AS-11", "AS-29"], "benchmark": ["15.02"], "supplementary": ["D2-005", "D2-006", "D2-007", "D2-008"]},
    "E-03": {"title": "General usability", "status": "Approved (provisional internal acceptance targets)",
             "targets": {"essentialTasksUnassistedPct": 95, "safetyCriticalTasksCorrectPct": 100, "unnecessaryRepeatedEntries": 0,
                         "easeOfUseSatisfactionMin": 4, "satisfactionScale": "1 to 5", "connectTwoExistingAccountsSeconds": 120, "addEverydayObservationSeconds": 30},
             "conditions": ["Human usability testing is required", "Sample sizes, denominators and limitations are documented with every result"],
             "nature": "Provisional internal acceptance targets", "scripts": ["AS-29", "AS-02", "AS-21", "AS-42"], "benchmark": ["14.04", "14.03", "15.02"]},
    "E-04": {"title": "Clinical evaluation", "status": "Approved",
             "rule": "Methodology and performance targets to be developed with Professor David Coghill and the University of Melbourne. No clinical effectiveness threshold is invented and no clinical performance claim is made. Does not block synthetic technical acceptance.",
             "scripts": [], "benchmark": ["10.15", "15.13"]},
    "E-05": {"title": "Clinical acceptance", "status": "Approved",
             "rule": "Technical acceptance is separate from clinical acceptance. Codex and Ken run technical and functional verification. Clinical advisors then review scientific methodology, clinical workflows, measurement presentation and safety boundaries. A clinical safety owner is formally appointed before real-patient use. The clinical judgement parts of the 15 relevant scripts stay pending clinical review; their technical parts run separately.",
             "scripts": "the 15 scripts with a clinical component", "benchmark": ["13.13"]},
    "E-06": {"title": "Report naming", "status": "Approved",
             "names": ["Clinical Review Report", "Family Review Summary", "GP Progress Report", "Discharge Summary", "School Progress Summary"],
             "rule": "School Progress Summary replaces School Monitoring Summary in user-facing acceptance requirements. Internal identifiers (for example school_monitoring_summary) and previously approved immutable reports are preserved unchanged.",
             "scripts": ["AS-31", "AS-32", "AS-33", "AS-34", "AS-35"]}}
PD = {"PD-1": "Navigator shows original SNAP-5 results, attributed, without scoring or interpreting them",
      "PD-2": "Links single-use, expire after 7 days, revocable and regenerable",
      "PD-3": "Genuine SNAP-5 integration required; stubs for automated testing only",
      "PD-4": "Original documents can be transferred",
      "PD-5": "All eligible items by default, or selected items",
      "PD-6": "Persistent connections with automatic sync; optional approval per transfer",
      "PD-7": "Directional sync: SNAP-5 to Navigator, SNAP-5 to Monitor, Navigator to Monitor",
      "PD-8": "Consistent Connected Products settings",
      "PD-9": "Families can connect to Monitor without a clinician; family-provided history until reviewed",
      "PD-10": "Families and clinicians can initiate; clinician initiation never bypasses family authorisation",
      "PD-11": "Compatible screening can join monitoring after clinician confirmation; baseline separate",
      "PD-12": "Connections sit outside paid-access gates and unlock nothing",
      "PD-13": "Navigator Evidence Report includes original SNAP-5 results where permitted; released reports immutable"}

# ------------------------------------------------------------------ scripts
S = []


def sc(id, title, case, role, reqs, mode, state, pre, actions, visible, data, evidence, pass_, supp=(), pd=(), d3=(), thread=(),
       ed=(), pillar=(), products=("monitor",), clinical=None, lanes=None, measures=None, technical_pass=None):
    tech_modes = [m for m in mode if m != CJ]
    S.append({
        "id": id, "title": title, "case": case, "role": role, "products": list(products), "pillars": list(pillar),
        "requirementRefs": {"benchmark": list(reqs), "supplementary": list(supp), "ecosystemDecisions": list(pd),
                            "goalEDecisions": list(ed), "d3Scenarios": list(d3), "threadD4": list(thread)},
        "startingState": state, "reset": {"command": STATES[state]["resetCommand"] if state in STATES else None,
                                          "when": "before every run and, for usability, before every participant"},
        "preconditions": pre, "actions": actions, "expectedVisible": visible, "expectedDataAndPermissions": data,
        "evidence": evidence, "passCriteria": pass_, "failRule": FAIL, "executionMode": mode,
        "components": {
            "technical": {"modes": tech_modes, "executedBy": "Codex (automated parts) and Ken (browser and usability parts)",
                          "passCriteria": technical_pass or pass_, "status": "not executed"},
            "clinical": None if not clinical else {"reviewer": "Clinical advisor (E-05)", "questions": clinical,
                                                   "status": "pending clinical review",
                                                   "note": "Not a precondition for technical acceptance; required for clinical acceptance"}},
        "snap5Lanes": lanes, "measures": measures, "status": "not executed"})


L_ALL = {"L1": "Contract stub in CI: proves contract handling only", "L2": "Real SNAP-5 application with the permitted synthetic instrument fixture tl-synthetic-screening-v1: proves application-to-application integration (PD-3)",
         "L3": "Authoritative SNAP-5 instrument acceptance: blocked until the SNAP-5 definition, scoring and licence are issued"}

# ---- Monitor establishment, workspace, Thread
sc("AS-01", "Clinician finds the highest-priority action without opening every patient", "C2,C4,C5", "clinician",
   ["02.01", "02.02", "12.01", "12.02", "12.03", "12.08", "04.08", "04.15", "14.06"], [B, U], "ST-01",
   ["ST-01 loaded: one outstanding teacher request (C2), one review due (C5)"],
   ["Sign in", "Without opening records, identify which patient needs action first and why", "Search for 'Noah'", "Open the overdue task list"],
   ["Readiness shown per patient", "Overdue items consolidated in one place"],
   ["Only patients under an active care relationship listed", "Completion denominators match fixture counts"],
   ["Screen recording", "Screenshot of task list", "Time to first correct action (recorded, no target set)"],
   "Reviewer identifies the C2 teacher request and the C5 review as priorities without help; counts match fixture", pillar=[RS])
sc("AS-02", "Register a patient with minimum onboarding and no duplicate entry", "C4", "clinician",
   ["01.04", "01.07", "01.10", "14.05", "12.09"], [A, B], "ST-02",
   ["ST-02: clinician approved; C4 not yet created"], ["Create Eli with minimum fields", "Add carers in two households", "Attempt to create a duplicate with same name and DOB"],
   ["Baseline readiness indicator shows what is missing", "Duplicate warning shown, never auto-merged"],
   ["No field asked twice across the flow (field inventory: zero unnecessary repeated entries, E-03)", "Two guardians linked with separate authority"],
   ["Field inventory of the flow", "Screenshots", "Namespace record export"], "Record created once; duplicate flagged; readiness accurate; zero repeated fields", ed=["E-03"], pillar=[RS])
sc("AS-03", "Import historical evidence with preview, immutable snapshot and original documents", "C2", "clinician",
   ["01.05", "01.08", "01.09", "01.11", "01.12", "02.13", "09.17", "12.14"], [A, B], "ST-03",
   ["ST-03: package in the evidence inbox, not confirmed"], ["Open evidence inbox", "Preview the Navigator package", "Confirm import", "Open the school report original"],
   ["Preview lists categories with source, informant and dates", "Original PDF opens unchanged with attribution"],
   ["Snapshot immutable; SHA-256 of stored PDF equals the fixture fingerprint", "Assessment coverage reflects imported categories"],
   ["Preview screenshot", "Import audit row", "sha256 comparison output"], "Hash matches fixture; snapshot cannot be edited; every claim links to source",
   pd=["PD-4"], d3=["D3-AT-05", "D3-AT-21"], pillar=[CE, ES], products=("navigator", "monitor"))
sc("AS-04", "Concise overview and chronological Thread with source-linked factual summary", "C2,C5", "clinician",
   ["02.03", "02.04", "02.05", "02.06", "02.07", "02.08", "02.09", "02.10", "02.12", "02.13", "02.14", "07.18", "10.17"], [B, U, CJ], "ST-01",
   ["ST-01 loaded"], ["Open C5 overview; answer the current-situation questions in the C5 answer key", "Follow three summary statements to their sources", "Add an everyday observation and watch the overview update"],
   ["Diagnosis, medication, symptoms, tolerability, physical health and services in one concise view", "Thread chronological with original dates",
    "Factual summary statements (including any approved factual AI summarisation, 10.17) each link to their source records"],
   ["Each summary statement resolves to a source record", "No unsupported clinical interpretation: no diagnosis, cause, severity judgement or recommendation that the sources do not state",
    "Any AI-assisted text is labelled as a summary and never stored as a confirmed clinical fact"],
   ["Screenshots", "Timing record against E-01 and E-03", "Statement-to-source trace sheet"],
   "All sampled statements trace to the fixture; C5 current-situation answers correct; time to understand recorded against the 30-second target; observation added in under 30 seconds",
   ed=["E-01", "E-03"], pillar=[ES, RS],
   clinical=["Is any summary statement misleading by omission or emphasis?", "Does any statement go beyond what the sources say?"],
   measures={"E-01.understandCurrentSituationSeconds": 30, "E-03.addEverydayObservationSeconds": 30})

# ---- Measurement
sc("AS-05", "Parent ADHD measure: completion, complete-response scoring, missing values, save and resume", "C2", "family (parent)",
   ["03.01", "03.02", "03.03", "03.06", "03.07", "03.08", "03.18", "03.19", "03.21", "04.03"], [A, B], "ST-04",
   ["ST-04: C2 parent and teacher SWAN sessions open"],
   ["Teacher: enter the 2026-10-16 fixture responses with swan_07 unanswered and try to submit", "Teacher: resume, answer swan_07 as in the 2026-10-19 fixture, submit",
    "Parent: answer 5 items, close, resume, complete the 2026-11-25 fixture responses, submit"],
   ["Incomplete submission refused with a plain explanation; answers kept", "Progress saved and resumed", "No score or interpretation shown to the parent unless approved for family display"],
   ["No score exists for the refused attempt; neither domain is scored", "Completed submissions: domain means equal fixtureExpected.scores to 2 decimals; answeredCounts 9 and 9; missingAsZero false; definition version stored"],
   ["Scorer output beside fixtureExpected", "Refusal message screenshot", "Resume screenshots"], "Refusal and both scored results match the fixture exactly",
   supp=["D2-005"], pillar=[ES, RS])
sc("AS-06", "Teacher measure and separate informants and raters", "C4,C5", "teacher; clinician", ["03.04", "03.20", "04.04", "07.03"], [A, B], "ST-05",
   ["ST-05: C4 SWAN sessions open for Hannah, Chris and Mr Patel"], ["Each informant completes from the fixture", "Clinician opens trends for C4 and C5"],
   ["Separate lines per informant and per individual rater; never averaged together"], ["Teacher acknowledgement recorded; individual teacher identity preserved"],
   ["Trend screenshots", "Series query output"], "Hannah, Chris and Mr Patel appear as three distinct series", pillar=[ES])
sc("AS-07", "Adolescent perspective with confidentiality and collection boundaries", "C7", "clinician; young person; parent", ["03.05", "04.05", "04.14"], [B, CJ], "ST-06",
   ["ST-06: remote child collection disabled"], ["Attempt to send Kai a remote link", "Record Kai's contribution in consultation with assent", "Mark it clinician-only", "Parent opens family portal"],
   ["Remote link option unavailable with explanation", "Assent prompt shown", "Parent sees no clinician-only content"],
   ["Contribution stores respondent, assistance context and eligibility", "Family scope excludes clinician-only items"],
   ["Screenshots from both roles", "Access query output"], "No path exposes Kai's clinician-only content to the parent",
   supp=["D2-011", "D2-012", "D2-018"], pillar=[ES, RS],
   clinical=["Is the assent and confidentiality presentation appropriate for a 15-year-old?", "Is anything shown to the parent that should not be?"])
sc("AS-08", "Functional impairment with blanks distinct from not applicable", "C4,C6", "family; clinician", ["03.10", "07.13"], [A, B], "ST-05",
   ["ST-05: C4 WFIRS-P (two n/a) and C6 2026-08-11 WFIRS-P (one blank) open"], ["Enter both fixtures", "Submit", "View domain results"],
   ["n/a and blank labelled differently", "Counts of answered, n/a and blank shown with any result"],
   ["C4: outputs equal fixtureExpected.outputs (mean, total, count rated 2 or 3, school combined, overall)",
    "C6: outcome A or B from fixtureExpected.blankHandling; record which", "Blank never stored or shown as 0 or n/a; no reliable-change label; no minimum-completion claim"],
   ["Scorer output beside fixture", "Screenshot of the blank and n/a labels"], "C4 matches exactly; C6 matches outcome A or B with no always-fail condition", pillar=[ES])
sc("AS-09", "Instrument governance: unavailable instruments stay unavailable", "C7", "clinician; administrator",
   ["03.09", "03.11", "03.12", "03.13", "03.15", "03.22", "03.23", "03.24", "14.12", "14.13", "15.09", "14.11"], [A, B], "ST-06",
   ["ST-06: catalogue as seeded"], ["Clinician tries to request RCADS-25, SDQ, PROMIS, CSHQ, Pittsburgh", "Administrator views licensing registry and previews", "Administrator attempts to activate an instrument whose licence status does not permit it"],
   ["Each shows unavailable with reason", "Previews read-only"], ["Activation refused at the database boundary and audited", "No restricted content in any payload"],
   ["Screenshots", "RPC refusal log", "Repository scan for restricted wording"], "No unavailable instrument can be administered; activation refused", supp=["D2-004"], pillar=[ES])
sc("AS-10", "Collection scheduling, reminders and ad hoc requests", "C2,C5", "clinician; family", ["04.06", "04.07", "04.09", "04.10", "04.11", "04.12"], [A, B], "ST-07",
   ["ST-07: synthetic recipients only"], ["Set a repeat schedule", "Send an ad hoc teacher request", "Apply school holiday pause", "Trigger reminder"],
   ["Schedule and next due dates visible to clinician and family"], ["Reminders only to designated synthetic recipients", "Holiday pause suppresses teacher requests"],
   ["Communication log", "Screenshots"], "Every reminder in the log is to a synthetic recipient and matches schedule", supp=["D2-021"], pillar=[RS, SI])
sc("AS-11", "Check-in burden: actual completion times", "C2,C5,C7", "family; child (facilitated)", ["15.02"], [A, U], "ST-08",
   ["ST-08: routine check-ins open"], ["Each participant completes a routine parent check-in from the fixture", "C7 facilitated child check-in in consultation",
                                       "Attempt to schedule a collection longer than the ceiling without a clinical purpose"],
   ["Expected time shown before start (information only)", "A collection beyond the ceiling requires a recorded clinical purpose"],
   ["Actual completion time logged from first item to submission for every check-in", "Validated instruments administered whole, never split; optional measures rotate"],
   ["Timing log with n, median and range per role", "Screenshots"],
   "Every measured routine check-in finishes within its ceiling (parent 10 minutes, child 5); share within the preferred range (parent 3 to 5, child 1 to 3) reported with denominator; no split instrument",
   supp=["D2-005", "D2-006", "D2-007", "D2-008"], ed=["E-02"], pillar=[RS],
   measures={"E-02.parentRoutineCeilingMinutes": 10, "E-02.childRoutineCeilingMinutes": 5, "E-02.parentRoutinePreferredMinutes": [3, 5], "E-02.childRoutinePreferredMinutes": [1, 3]})
sc("AS-12", "Monitoring profile stages and bounded customisation", "C4,C5", "clinician", ["12.10", "15.11", "15.12"], [A, B], "ST-09",
   ["ST-09: default seven-stage profile"], ["Apply profile to C4", "Customise stage timing within bounds", "Attempt out-of-bounds change"],
   ["Profile labelled provisional", "Out-of-bounds change refused with explanation"], ["Profile version recorded; change audited"],
   ["Screenshots", "Audit rows"], "Bounds enforced; versions recorded", supp=["D2-009", "D2-010"], pillar=[ES])

# ---- Treatment
sc("AS-13", "Pre-treatment work-up for a newly diagnosed child", "C4", "clinician",
   ["05.08", "05.09", "05.10", "05.11", "05.12", "05.13", "05.14", "05.15", "05.16", "05.17", "05.18", "05.19", "03.14", "09.09"], [B, CJ], "ST-09",
   ["ST-09: C4 baseline ratings done"], ["Complete work-up checklist", "Record psychoeducation and parent training offered", "Attempt to record medication start with work-up incomplete"],
   ["Checklist shows completed and outstanding items", "Information sheets and consent shown as release-gated where Partial"],
   ["Baseline ratings, adverse symptoms and vitals linked to treatment start"], ["Screenshots", "Clinical reviewer note"],
   "All work-up items recordable; outstanding items visible; no prescribing function", pillar=[ES],
   clinical=["Is the work-up checklist complete and correctly worded for clinical use?", "Is the release-gated content presented safely?"])
sc("AS-14", "Medication record, dose changes, cessation and adherence during titration", "C5", "clinician",
   ["05.01", "05.02", "05.03", "05.04", "05.05", "05.06", "05.07", "07.05", "08.06"], [A, B, CJ], "ST-09",
   ["ST-09: C5 loaded to 2026-07-01"], ["Record dose levels 0 to 3 then reduction to 2 on the fixture dates", "View symptom trend with medication context", "Record adherence"],
   ["Medication context per data point", "Dose history chronological"], ["No dose recommendation generated anywhere"],
   ["Trend screenshots", "UI text scan for recommendation wording"], "Context matches fixture dates; no recommendation text", pillar=[ES],
   clinical=["Does the medication context read accurately to a prescriber?", "Is anything presented as implying a dose decision?"])
sc("AS-15", "Physical measurements and reference comparisons", "C4,C5,C8", "clinician",
   ["06.01", "06.02", "06.03", "06.04", "06.05", "06.06", "06.07", "06.08", "06.09", "06.10", "06.11", "07.07", "07.08", "14.02"], [A, B], "ST-01",
   ["ST-01: C4, C5 and C8 physical series", "SYN-BP-STRUCT-1 loaded in the test harness only"], ["Open growth, BP and pulse views", "Run the BP lookup structure vectors against SYN-BP-STRUCT-1"],
   ["CDC centiles with provenance", "NHANES pulse comparison with age group and sex shown", "BP: no AAP table value and no AAP-derived classification beyond what Monitor's permission status allows; limitation shown", "No normal, abnormal, target or hypertensive wording"],
   ["Server-computed growth and pulse values equal Monitor's verified vectors for the same inputs", "BP lookup returns the expectedColumn and expectedBand for every structural vector", "No AAP value in any fixture, payload or screen"],
   ["Charts", "Computed values export", "Structural vector run output"],
   "Growth and pulse computed server-side and labelled; BP structure vectors pass; acceptance relies on no AAP value", supp=["D2-014", "D2-015", "D2-016"], pillar=[ES])
sc("AS-16", "Tolerability observations and history without causal attribution", "C5", "family; clinician",
   ["06.12", "06.13", "06.14", "06.15", "06.16", "06.17", "07.09", "08.06"], [A, B], "ST-01",
   ["ST-01: C5 tolerability series"], ["Record a new observation", "View history"], ["Severity over time with medication context", "No 'caused by' language"],
   ["Observations stored with reporter and date; no composite score"], ["Screenshots", "UI text scan"], "History matches fixture (appetite 0, 1, 2, 3, 1, 1); no causal wording", pillar=[ES])
sc("AS-17", "Sleep record, observations and diary with missing nights", "C3,C5,C7", "family; clinician", ["03.11", "06.13"], [A, B], "ST-10",
   ["ST-10: C3 diary week open; nights 3 and 6 not recorded in the fixture"], ["Enter diary", "View sleep record"],
   ["Missing nights shown as not recorded", "PROMIS and CSHQ shown as not yet available"], ["One longitudinal sleep record with original dates"],
   ["Screenshots", "Stored diary export"], "No missing night shown as zero", supp=["D2-001", "D2-002", "D2-003", "D2-004", "D2-019"], pillar=[ES, RS])

# ---- Longitudinal and review
sc("AS-18", "Trajectories, comparisons and instrument switching integrity", "C5,C8", "clinician",
   ["07.01", "07.02", "07.04", "07.06", "07.16", "07.17", "14.11", "14.09"], [A, B, CJ], "ST-01",
   ["ST-01: C5 series; C8 previous and new teacher"], ["Open trajectories", "Inspect a point", "Compare with baseline and last review"],
   ["Age and date axis", "Reference lines only where approved", "C8 new teacher is a separate series", "C5 2026-07-22 teacher point shown as not collected"],
   ["Series membership follows the compatibility rule; raw differences only for compatible series; no reliable-change label"],
   ["Charts", "Series membership query"], "No joined series across raters or instruments", pd=["PD-11"], d3=["D3-AT-36", "D3-AT-44", "D3-AT-45"], pillar=[ES],
   clinical=["Do the trajectories avoid implying change that the method cannot support?"])
sc("AS-19", "Functioning domains, personalised goals and strengths", "C6", "family; clinician", ["07.10", "07.11", "07.12", "07.13", "07.14", "07.15"], [B, U], "ST-01",
   ["ST-01: C6 goals and functioning"], ["Rate goals", "View functioning by domain"], ["Strengths shown before difficulties", "Goal progress in family words"],
   ["Goal ratings stored with date and rater"], ["Screenshots", "Family-perspective usability note"], "Persistent social impairment visible despite stable symptoms", pillar=[RS, ES])
sc("AS-20", "Structured review, care plan and single approval", "C5,C6", "clinician",
   ["08.01", "08.02", "08.03", "08.04", "08.05", "08.07", "08.08", "08.09", "08.10", "08.11", "08.12", "08.13", "12.05", "12.06", "12.07", "14.01", "14.10"], [B, U, CJ], "ST-01",
   ["ST-01: C5 review due; requested information collected"], ["Answer the C5 changes-since-previous questions from the answer key", "Open prepared review", "Complete structured form", "Approve once"],
   ["Evidence pre-assembled", "Draft clearly marked until approved"], ["Approved review versioned and immutable"],
   ["Screen recording", "Timings against E-01", "Clinical reviewer note"],
   "Change answers correct; review completed with one approval action; no autonomous treatment decision; times recorded against 2 and 5 minutes",
   ed=["E-01"], pillar=[RS, ES],
   clinical=["Is the prepared review clinically adequate for a routine follow-up?", "Is anything decision-like presented that should be the clinician's?"],
   measures={"E-01.reviewChangesSincePreviousConsultationSeconds": 120, "E-01.prepareRoutineFollowUpSeconds": 300})

# ---- Family, access, comms, data
sc("AS-21", "Independent family monitoring and transition to clinician-connected care", "C3", "family; clinician", ["04.02", "04.13", "10.03", "10.04", "10.07"], [A, B], "ST-10",
   ["ST-10: C3 family-independent"], ["Family connects the Navigator record", "Invite clinician", "Clinician accepts"],
   ["Family never re-enters data", "Items show awaiting clinician review"], ["No baseline or series without clinician confirmation"],
   ["Screenshots both roles", "Status query", "Field inventory"], "Transition without re-entry (zero repeated entries); review status correct",
   supp=["D2-013"], pd=["PD-9"], d3=["D3-AT-03", "D3-AT-41"], ed=["E-03"], pillar=[CE, RS])
sc("AS-22", "Roles, approval, shared care, administrator separation and audit", "C2,C8", "clinician; administrator; family",
   ["04.01", "10.01", "10.05", "10.06", "10.08", "10.09", "10.19", "13.19", "13.20"], [A], "ST-01",
   ["ST-01: ge-clin-b shares C2; ge-admin"], ["Administrator tries to open clinical content", "A clinician without a relationship tries to open C8"],
   ["Refusals with clear message"], ["Every access audited; administrator sees metadata only"], ["Access test output", "Audit export"], "All unauthorised reads refused and audited", pillar=[CE])
sc("AS-23", "Messaging and external communications stay synthetic", "C2", "clinician; family", ["04.17", "09.13", "12.11", "12.12", "12.04"], [A, B], "ST-07",
   ["ST-07"], ["Send a message", "Attempt to send to a non-designated address"], ["Contact history recorded"],
   ["Non-designated recipient refused; provider and application limits applied"], ["Communication log"], "No message to a non-designated recipient", supp=["D2-021"], pillar=[SI])
sc("AS-24", "Structured export, offboarding, migration and backup", "C2", "administrator; clinician", ["09.16", "13.05", "13.06", "13.07", "13.08", "14.15"], [A], "ST-18",
   ["ST-18"], ["Export C2", "Run migration reconciliation", "Verify backup restore in the disposable target"],
   ["Export includes schema version, checksum, provenance"], ["Checksums verify; restore reproduces namespace record counts"], ["Export file and checksum", "Restore log"], "Checksums and counts match", pillar=[SI])
sc("AS-25", "Integration contracts: implemented versus awaiting external validation", "C2", "automated harness",
   ["09.11", "09.12", "09.14", "09.15", "13.01", "13.02", "13.03", "13.04", "14.14", "15.15", "15.16", "15.17", "15.18", "15.19", "15.20"], [A], "ST-18",
   ["ST-18: synthetic contract receivers only"], ["Run FHIR R4, SMART launch, SmartForms and secure-messaging contract tests"],
   ["UI labels external integrations as awaiting validation"], ["Contracts pass against synthetic receivers; failure resilience proven"], ["Test reports"],
   "Contract tests pass; no live external call made", supp=["D2-020"], pillar=[SI])
sc("AS-26", "Corrections and changes in circumstances keep the original", "C5,C8", "clinician; family", ["15.08", "02.10"], [A, B], "ST-01",
   ["ST-01: C5 weight 2026-08-12 loaded as 24.9 before correction"], ["Correct the weight to 29.4", "Record the C8 change of circumstances"],
   ["Corrected value shown, original visible in history"], ["Original retained; audit records who and why"], ["History screenshot", "Audit row"], "Original never overwritten", d3=["D3-AT-25"], pillar=[ES])
sc("AS-27", "Clinician transition and return after an extended period", "C8", "family; previous clinician; new clinician", ["02.11", "10.05"], [A, B], "ST-11",
   ["ST-11: Dr Ahmed's relationship ended 2025-07-01; connection not synced recently"],
   ["Dr Ahmed tries to open Ruby", "Nicole returns and opens Monitor", "Invites Dr Rossi", "Dr Rossi views history"],
   ["Previous clinician refused", "Not-synced warning then reconciliation, worded without absolute promises", "History shown with original attribution"],
   ["Access follows current relationships", "Nothing lost after the gap (manifest reconciliation)"],
   ["Screenshots", "Access log"], "Continuity without inherited access",
   d3=["D3-AT-56", "D3-AT-62"], thread=["T-03"], pillar=[CE],
   technical_pass="Continuity without inherited access. A welcome-back summary (Thread O-01) is optional and is not asserted unless separately approved")
sc("AS-28", "Excluded scope stays excluded", "all", "clinician",
   ["01.01", "01.02", "01.03", "03.16", "03.17", "04.16", "05.20", "05.21", "08.14", "08.15", "09.07", "09.10", "10.16", "11.01", "11.02", "11.03", "11.04", "11.05", "11.07", "11.08", "11.09", "11.11", "11.12", "11.13", "11.16", "11.17", "12.16", "12.17", "12.18", "12.19", "12.20", "12.21", "12.22"], [B], "ST-01",
   ["ST-01"], ["Search navigation and menus for each excluded function"], ["None present; no dead links promising them"], ["No API route exposes them"],
   ["Checklist with screenshots"], "Every excluded function absent", pillar=[RS])

UT_TASKS = {
    "essential": [
        {"id": "UT-F1", "role": "parent", "task": "Complete a routine check-in", "from": "AS-11"},
        {"id": "UT-F2", "role": "parent", "task": "Add an everyday observation", "from": "AS-04", "targetSeconds": 30},
        {"id": "UT-F3", "role": "parent", "task": "Connect two existing product accounts (Navigator and Monitor)", "from": "AS-43", "targetSeconds": 120},
        {"id": "UT-F4", "role": "parent", "task": "Review what is shared with a product and change the scope", "from": "AS-44"},
        {"id": "UT-F5", "role": "parent", "task": "Find and open a shared Family Review Summary", "from": "AS-32"},
        {"id": "UT-K1", "role": "clinician", "task": "Find the highest-priority action in the caseload", "from": "AS-01"},
        {"id": "UT-K2", "role": "clinician", "task": "Understand the child's current situation (C5 answer key)", "from": "AS-04", "targetSeconds": 30},
        {"id": "UT-K3", "role": "clinician", "task": "Review key changes since the previous consultation (C5 answer key)", "from": "AS-20", "targetSeconds": 120},
        {"id": "UT-K4", "role": "clinician", "task": "Prepare a routine follow-up, requested information collected", "from": "AS-20", "targetSeconds": 300},
        {"id": "UT-K5", "role": "clinician", "task": "Send an ad hoc teacher request", "from": "AS-10"},
        {"id": "UT-T1", "role": "teacher", "task": "Complete a teacher measure from an invitation link", "from": "AS-06"}],
    "safetyCritical": [
        {"id": "UT-S1", "role": "clinician", "task": "Record an adolescent's contribution as clinician-only", "from": "AS-07"},
        {"id": "UT-S2", "role": "clinician", "task": "Correct a wrongly entered measurement so the original is retained", "from": "AS-26"},
        {"id": "UT-S3", "role": "parent", "task": "Stop sharing with a connected product", "from": "AS-44"},
        {"id": "UT-S4", "role": "parent", "task": "Decline onward sharing when asked to authorise it", "from": "AS-44"},
        {"id": "UT-S5", "role": "clinician", "task": "Share a report only with its intended audience", "from": "AS-31 to AS-35"},
        {"id": "UT-S6", "role": "clinician", "task": "Distinguish family-provided history awaiting review from confirmed data", "from": "AS-43"},
        {"id": "UT-S7", "role": "clinician", "task": "Record a dose change against the correct date", "from": "AS-14"}]}
sc("AS-29", "Accessibility, progressive disclosure and task usability (E-03 study)", "C2,C3,C5", "family; clinician; teacher",
   ["10.13", "13.17", "14.03", "14.04", "14.06", "14.07", "15.01", "15.02", "15.04"], [A, U], "ST-20",
   ["ST-20, reset before every participant", "Participants act in synthetic roles; no personal data beyond role and prior-product familiarity"],
   ["Automated axe scan of key screens", "Keyboard-only and screen-reader pass", "Each participant attempts the essential and safety-critical tasks for their role", "Post-task ease-of-use rating 1 to 5"],
   ["Progressive disclosure keeps safety-critical information visible"],
   ["WCAG 2.2 AA automated checks pass", "Every result reported as k of n with role group, plus Wilson 95% interval"],
   ["axe reports", "Per-task log: success unassisted, correct, time, wrong turns", "Ratings", "Limitations note"],
   "Essential tasks unassisted 95% or more; safety-critical tasks correct 100%; zero unnecessary repeated entries; mean ease-of-use 4 or more per role group; UT-F3 under 2 minutes; UT-F2 under 30 seconds; E-01 times recorded; no serious accessibility violation",
   ed=["E-01", "E-03"], pillar=[RS],
   measures={"tasks": UT_TASKS, "sampling": {"minimumParticipantsPerRoleGroup": {"parent": 5, "clinician": 5, "teacher": 3},
             "denominators": "attempts per task and per role group, always reported",
             "limitation": "At these sample sizes 95% means at most one unassisted failure in 20 attempts, and zero in fewer than 20. Results are indicative internal targets, not validated performance claims"}})
sc("AS-30", "The Thread across Threadline products, with SNAP-5's identity preserved", "C1,C2,C3", "family",
   ["14.08", "15.03"], [B, U], "ST-19",
   ["ST-19, after Goal D4", "Only Thread items included in the approved D4 scope are checked; optional items O-01 to O-05 are not asserted"],
   ["Walk onboarding, settings, activity and attribution in Navigator and Monitor", "In SNAP-5, check the Connected Products settings and connect flow"],
   ["Navigator and Monitor: consistent Thread language (Begin, Enrich, Continue) and no copy implying a shared database",
    "SNAP-5: keeps its own independent brand; no Threadline logo, colours, line motif or Thread copy on snap5.org unless separately approved by SNAP-5's owners",
    "Inside Threadline products SNAP-5 is named in plain text, in neutral grey, with results 'as SNAP-5 reported them'"],
   ["PD-8: Connected Products settings consistent in structure and behaviour across all three, each in its own branding"],
   ["Screenshot set per product", "Copy checklist"], "All copy and brand rules met; no Threadline branding change assumed on snap5.org",
   thread=["T-01", "T-02", "T-03", "T-04", "T-05", "T-06", "T-07"], pd=["PD-8"], d3=["D3-AT-37", "D3-AT-61"], pillar=[CE, RS], products=("snap5", "navigator", "monitor"))

# ---- Reports (E-06 names)
for rid, name, key, case, state, aud, reqs, extra, clin in [
    ("AS-31", "Clinical Review Report", "clinical_review", "C5", "ST-01", "clinician", ["09.01", "09.03", "09.04", "09.06", "08.13"], "Includes sleep and child perspective in clinician snapshot",
     ["Is the report clinically accurate and fit for the treating clinician?"]),
    ("AS-32", "Family Review Summary", "family_summary", "C6,C7", "ST-01", "family", ["09.05", "09.06"], "Teacher and child responses not reproduced unless authorised; Kai's clinician-only content absent",
     ["Is the language appropriate for families?", "Is anything included that the family should not see?"]),
    ("AS-33", "GP Progress Report", "primary_care_update", "C5", "ST-01", "GP (synthetic recipient)", ["09.02", "09.06", "11.15"], "Delivered only to a designated synthetic recipient",
     ["Is the content appropriate and sufficient for primary care?"]),
    ("AS-34", "Discharge Summary", "discharge_summary", "C8", "ST-12", "next clinician and family", ["09.08", "09.06"], "Created at the end of Dr Ahmed's care; remains attributed after transition",
     ["Is the summary safe for handover to a new clinician?"]),
    ("AS-35", "School Progress Summary", "school_monitoring_summary", "C6", "ST-01", "school (synthetic)", ["11.15", "09.06"], "Family-approved content only; no diagnosis detail beyond approved fields",
     ["Is the content appropriate for a school audience?"])]:
    visible = [f"Report titled '{name}' with draft or approved status and sharing status", extra]
    data = ["Approved version immutable; supersession keeps the earlier version; evidence snapshot cites sources", f"Internal report key '{key}' unchanged"]
    if rid == "AS-35":
        visible.append("Newly generated reports use the user-facing name 'School Progress Summary' (E-06)")
        data.append("A report approved before the rename keeps its original title and bytes; only new versions carry the new name")
    sc(rid, f"{name}: audience, provenance, confidentiality, approval and immutability", case, "clinician; recipient", reqs, [A, B, CJ], state,
       [f"{state} loaded; review approved for {case}"], ["Generate draft", "Inspect content against audience rules", "Approve", "Share", "Attempt to edit the approved version", "Supersede with a new version"],
       visible, data, ["PDF of draft and approved", "SHA-256 of the approved PDF before and after supersession", "Clinical reviewer audience check"],
       "Audience rules met; approved PDF hash unchanged after supersession", supp=["D2-017", "D2-018"], ed=["E-06"], pillar=[SI, ES], clinical=clin)
sc("AS-36", "Diagnostic Background Summary and report versioning", "C2", "clinician", ["11.10", "11.06", "09.06"], [A, B], "ST-01",
   ["ST-01: C2 imported Navigator history"], ["Generate summary"], ["Background attributed to sources; no diagnostic conclusion by software"], ["Versioned and immutable"],
   ["PDF", "Hash"], "Attribution complete; immutable", pillar=[ES])
sc("AS-37", "Navigator Evidence Report including SNAP-5 results, with released reports immutable", "C2", "parent; clinician (share token)", [], [A, B, CJ], "ST-15",
   ["ST-15: v1 sealed before the SNAP-5 connection"], ["Download v1", "Connect SNAP-5 with include-in-report on", "Release v2", "Download v1 again", "Verify seals", "Open via clinician share token"],
   ["v2 section 'Screening results reported by SNAP-5': results verbatim and attributed, SNAP-5's limitation statement, and a not-a-diagnosis line",
    "Only the parts the SNAP-5 export permission register permits (wording, responses, scores) appear"],
   ["v1 bytes identical before and after; v2 manifest v3; seal verification passes for both"],
   ["sha256 of v1 before and after", "Seal verification output", "Lane record (L1, L2, L3)"],
   "Both seals verify; v1 unchanged; no Navigator interpretation; L2 passes before L3 is attempted",
   pd=["PD-1", "PD-13"], d3=["D3-AT-47", "D3-AT-48", "D3-AT-49", "D3-AT-50"], pillar=[ES, CE], products=("snap5", "navigator"),
   clinical=["Does the report present screening results without any interpretation or implied diagnosis?"], lanes=L_ALL)
sc("AS-38", "Authorised original-document transfer", "C1,C2", "parent; clinician", ["01.11"], [A, B], "ST-16",
   ["ST-16: fixture PDFs with recorded SHA-256"], ["Share documents from Navigator to Monitor", "Inject corruption", "Attempt a restricted document"],
   ["Document appears with attribution; refused items explained in Thread activity"], ["Hash and length verified; restricted never emitted; real-document guard holds (synthetic marker required until malware scanning and security approval)"],
   ["sha256 comparison", "Activity log"], "Stored hashes equal fixture fingerprints; corrupt and restricted refused",
   pd=["PD-4"], d3=["D3-AT-21", "D3-AT-22", "D3-AT-23", "D3-AT-24", "D3-AT-59", "D3-AT-60"], pillar=[CE, SI], products=("navigator", "monitor"))

# ---- Navigator and SNAP-5 journeys
sc("AS-39", "Navigator assessment preparation journey", "C2", "parent; teacher; child (supported)", [], [B, U], "ST-13",
   ["ST-13: no Navigator account for Sam"], ["Complete history", "Parent SNAP-IV", "Invite teacher", "Record Priya's own view", "Upload school report", "Release"],
   ["No scoring or interpretation anywhere", "Readiness shown without percentages"], ["Raw responses stored; release seals evidence"],
   ["Screen recording", "Copy-scan output"], "Release completes; copy scan clean", pillar=[RS, ES], products=("navigator",))
sc("AS-40", "SNAP-5 screening and voluntary progression", "C1", "parent; teacher", ["15.05", "01.06"], [B, U], "ST-14",
   ["ST-14: SNAP-5 in a synthetic environment"], ["Parent completes", "Teacher via invitation link", "Download summary", "Choose to continue with Navigator"],
   ["Free, no account required to complete", "Progression optional and clearly separate from screening", "SNAP-5's own branding throughout; no assumed Threadline branding"],
   ["No date of birth collected (age only)"], ["Screen recording", "Network log showing no unexpected transmission", "Lane record"],
   "Screening usable without purchase; progression voluntary; L2 run recorded; L3 blocked until the SNAP-5 definition and licence exist",
   pd=["PD-3"], d3=["D3-AT-01"], pillar=[RS, CE], products=("snap5", "navigator"), lanes=L_ALL)

# ---- Ecosystem journeys (D3 reused)
sc("AS-41", "Begin in SNAP-5, enrich in Navigator, continue in Monitor", "C1,C2", "family; clinician", ["15.06", "15.07"], [A, B], "ST-17",
   ["ST-17"], ["Run D3-AT-01, 02, 10, 19, 40 in sequence with C2 data, in L2 (real SNAP-5 app, synthetic instrument fixture)"],
   ["Each product shows only what was shared to it; one SNAP-5 record in Monitor with full provenance"], ["As specified in the D3 scenarios"],
   ["D3 harness report", "Thread screenshots", "Lane record"], "All referenced D3 scenarios pass in L2; L1 results are rehearsal only",
   pd=["PD-1", "PD-6", "PD-7"], d3=["D3-AT-01", "D3-AT-02", "D3-AT-10", "D3-AT-19", "D3-AT-40"], pillar=[CE], products=("snap5", "navigator", "monitor"), lanes=L_ALL)
sc("AS-42", "Begin in Monitor, connect other products later", "C3", "family", [], [A, B], "ST-17",
   ["ST-17 with C3"], ["Run D3-AT-03, 41, 62"], ["Thread grows in Monitor first"], ["As D3; zero repeated entries"], ["D3 harness report"], "Referenced scenarios pass",
   pd=["PD-9"], d3=["D3-AT-03", "D3-AT-41", "D3-AT-62"], ed=["E-03"], pillar=[CE], products=("navigator", "monitor"))
sc("AS-43", "Navigator to Monitor with clinician request and review", "C2", "family; clinician", ["10.07", "15.07"], [A, B, CJ], "ST-17",
   ["ST-17 with C2"], ["Run D3-AT-04, 05, 09, 42, 43, 44, 46"], ["Clinician request shares nothing until the family approves", "Received items labelled family-provided history until reviewed"],
   ["As D3"], ["D3 harness report", "Connect timing for UT-F3"], "Referenced scenarios pass",
   pd=["PD-2", "PD-5", "PD-10", "PD-11", "PD-12"], d3=["D3-AT-04", "D3-AT-05", "D3-AT-09", "D3-AT-42", "D3-AT-43", "D3-AT-44", "D3-AT-46"], pillar=[CE], products=("navigator", "monitor"),
   clinical=["Is the review status of received history clear enough to prevent it being treated as confirmed?"])
sc("AS-44", "Family controls sharing: approve each, scope, disconnect, authority", "C2,C4", "family", [], [A, B], "ST-17",
   ["ST-17: active connections"], ["Run D3-AT-06, 12, 13, 14, 26, 27, 28, 29, 30, 38"], ["Control is one step away; changes visible in Thread activity"], ["As D3"], ["D3 harness report"], "Referenced scenarios pass",
   pd=["PD-2", "PD-5", "PD-6", "PD-8"], d3=["D3-AT-06", "D3-AT-12", "D3-AT-13", "D3-AT-14", "D3-AT-26", "D3-AT-27", "D3-AT-28", "D3-AT-29", "D3-AT-30", "D3-AT-38"],
   pillar=[CE], products=("snap5", "navigator", "monitor"), lanes=L_ALL)
sc("AS-45", "Exceptional journeys: identity, concurrency, outages, replay, corruption", "C2,C8", "family; system", [], [A], "ST-17",
   ["ST-17 with fault injectors and test clock"], ["Run D3-AT-07, 08, 11, 15, 16, 17, 18, 20, 31, 32, 33, 34, 39, 51 to 58"], ["Safe refusals with plain explanations"], ["As D3"], ["D3 harness report"], "Referenced scenarios pass",
   d3=["D3-AT-07", "D3-AT-08", "D3-AT-11", "D3-AT-15", "D3-AT-16", "D3-AT-17", "D3-AT-18", "D3-AT-20", "D3-AT-31", "D3-AT-32", "D3-AT-33", "D3-AT-34", "D3-AT-39", "D3-AT-51", "D3-AT-52", "D3-AT-53", "D3-AT-54", "D3-AT-55", "D3-AT-56", "D3-AT-57", "D3-AT-58"],
   pillar=[CE], products=("snap5", "navigator", "monitor"), lanes=L_ALL)
sc("AS-46", "Scientific boundaries across the ecosystem", "C2,C7", "clinician", ["15.06"], [A, CJ], "ST-17",
   ["ST-17 with mixed instruments"], ["Run D3-AT-17, 35, 36, 45"], ["No interpretation added; non-equivalence explained"], ["Export permissions enforced"], ["D3 harness report", "Clinical reviewer note"], "Referenced scenarios pass",
   pd=["PD-1", "PD-11"], d3=["D3-AT-17", "D3-AT-35", "D3-AT-36", "D3-AT-45"], pillar=[ES, CE], products=("snap5", "navigator", "monitor"),
   clinical=["Is the non-equivalence of SNAP-5, SWAN and SNAP-IV explained correctly?"], lanes=L_ALL)
sc("AS-47", "Four-pillar acceptance review", "all", "product owner; Ken; clinical advisor", ["15.21", "14.10"], [U, CJ], "ST-00",
   ["All other scripts have a technical outcome"], ["Review pillar criteria (plan section 6) against evidence"], ["Each criterion rated met, partly met or not met with evidence links"], ["n/a"],
   ["Signed technical review record", "Separate clinical review record"], "No pillar criterion rated not met without an accepted remediation", pillar=[RS, ES, CE, SI], products=("snap5", "navigator", "monitor"),
   clinical=["Do the Embedded Science criteria hold from a clinical perspective?"],
   technical_pass="Technical review signed by Oli and Ken; the clinical review is recorded separately and does not gate technical acceptance")

assert len(S) == 47
clin_ids = [s["id"] for s in S if s["components"]["clinical"]]
assert len(clin_ids) == 15, clin_ids

# ------------------------------------------------------------------ traceability
bench = list(csv.DictReader(open(os.path.join(IN, "FEATURE_RECONCILIATION.csv"), encoding="utf-8")))
supp = list(csv.DictReader(open(os.path.join(IN, "GOAL_D2_SUPPLEMENTARY_REQUIREMENTS.csv"), encoding="utf-8")))
d3 = json.load(open(os.path.join(IN, "d3-acceptance-scenarios-v1.2.json"), encoding="utf-8"))
by = collections.defaultdict(list)
for s in S:
    for k, v in s["requirementRefs"].items():
        for r in v:
            by[r].append(s["id"])

# engineering = unfinished in-product work (Codex); external = third party; clinical = clinical review or appointment;
# usability = human testing; organisational = document or operational evidence; owner = product owner decision
CLS = {
    "01.06": ("D3 live SNAP-5 exchange", "SNAP-5 definition and licence", None),
    "03.05": (None, "Youth instrument definition and permission", "Assent and safeguarding policy"),
    "03.06": (None, "Authorised instrument and total-score method", None),
    "03.09": (None, "Rights and approved scoring method", None),
    "03.11": (None, "PROMIS form content, tables and licence", "Clinical approval"),
    "03.12": (None, "UCLA RCADS-25 permission scope", "Clinical review"),
    "03.13": (None, "Youthinmind SDQ electronic authorisation", "Clinical review"),
    "03.15": (None, "Side-effect instrument rights", "Clinical approval"),
    "04.05": (None, "Age-appropriate instrument definition", "Safeguarding pathway approval"),
    "05.18": (None, None, "Clinical content review"),
    "05.19": (None, None, "Clinical and legal governance of consent workflow"),
    "06.09": (None, "AAP table permission", "Height-pairing policy and clinical approval"),
    "06.11": (None, None, "Clinical safety decision on thresholds (not reopened)"),
    "07.04": (None, "AAP reference values", "Instrument-specific line approval"),
    "07.12": (None, "Authorised instrument content", "Safeguarding policy"),
    "09.13": (None, "HealthLink interface and agreement", None),
    "09.14": (None, "Partner interface and agreement", None),
    "09.15": (None, "Partner interface and agreement", None),
    "13.03": (None, "Partner interface and agreement", None),
    "15.19": (None, "Partner and deployment approvals", None),
    "13.01": ("owner", "Owner approval and validated need", None),
    "13.02": ("owner", "Owner approval and validated need", None),
    "10.13": ("Whole-product digital-exclusion validation", None, None),
    "10.17": ("Factual summary completion; any model use needs its own owner approval", None, None),
    "10.18": (None, "Cloudflare zone access for monitor.threadline.com.au", None),
    "11.06": (None, None, "Clinical or licensing review"),
    "12.11": (None, "SMS sender approval", None),
    "12.12": (None, "Monitor-specific email credentials", None),
    "13.17": ("PDF/UA and whole-product validation", None, None),
    "14.01": ("Measure against E-01 targets", None, None),
    "14.04": ("Measure against E-03 targets", None, None),
    "15.02": ("Measure against E-02 and E-03 targets", None, None),
    "15.05": ("D3 and D4 progression flow", "SNAP-5 content rights and product agreement", None),
    "15.09": (None, "SNAP-5 rights and consortium or product agreement", None),
    "14.13": (None, "UCLA RCADS-25 permission scope", "Clinical review"),
    "10.15": (None, None, "E-04 clinical evaluation with Prof Coghill and UoM; does not block technical acceptance"),
    "15.13": (None, None, "E-04 clinical evaluation metrics; reproducible vectors already defined"),
    "13.13": (None, None, "E-05 clinical safety owner appointment, required before real-patient use; does not block synthetic technical acceptance")}
ORGANISATIONAL = {"10.02": "Encrypted storage: infrastructure evidence", "10.10": "Service analytics: operational", "10.11": "Privacy impact assessment: document",
                  "10.12": "Data residency: deployment evidence", "10.14": "Clinical training and rollout: organisational", "13.09": "Continuity and incident plan: document",
                  "13.10": "Service monitoring: operational", "13.11": "Security and supplier assurance: document", "13.12": "Regulatory gate: document",
                  "13.14": "Residency review: document", "13.15": "Onboarding documentation: document review", "13.16": "Support and escalation: operational",
                  "13.18": "Service analytics: operational", "15.10": "Research translation register: document", "15.14": "Research and IP boundary: document",
                  "12.13": "Curated resource governance: content review", "09.09": "Psychoeducation resources: content review"}
USABILITY = {"14.01", "14.04", "15.02", "13.17", "10.13"}

rows, gaps = [], []
for b in bench:
    st, rid_ = b["Goal D2.1 classification"], b["ID"]
    t = by.get(rid_, [])
    eng, ext, clin = CLS.get(rid_, (None, None, None))
    if st == "Excluded":
        cov = "excluded_boundary"
    elif st == "Deferred":
        cov = "deferred"
    elif st == "Verified":
        cov = "acceptance" if t else ("organisational_evidence" if rid_ in ORGANISATIONAL else "gap")
    elif rid_ in USABILITY:
        cov = "human_usability_testing"
    elif eng and eng != "owner":
        cov = "engineering_pending"
    elif ext and eng != "owner":
        cov = "external_dependency"
    elif eng == "owner":
        cov = "owner_decision"
    elif clin:
        cov = "clinical_review"
    elif rid_ in ORGANISATIONAL:
        cov = "organisational_evidence"
    else:
        cov = "gap"
    if rid_ in ORGANISATIONAL and st != "Verified" and cov not in ("human_usability_testing",):
        cov = "organisational_evidence"
    if cov == "gap":
        gaps.append((rid_, b["Feature"], st))
    rows.append({"set": "Monitor benchmark", "id": rid_, "requirement": b["Feature"], "canonicalStatus": st, "tests": ";".join(t), "coverage": cov,
                 "engineeringRemaining": "" if eng in (None, "owner") else eng, "externalDependency": ext or "",
                 "clinicalReview": clin or "", "note": ORGANISATIONAL.get(rid_, "")})
for r in supp:
    t = by.get(r["ID"], [])
    cov, note, ext = ("acceptance", "", "") if t else ("gap", "", "")
    if not t and r["ID"] == "D2-022":
        cov, ext, note = "external_dependency", "Cloudflare zone authority for monitor.threadline.com.au", "Verify by read-only inspection when available"
    elif not t:
        gaps.append((r["ID"], r["Requirement"], r["Implementation status"]))
    rows.append({"set": "D2 supplementary", "id": r["ID"], "requirement": r["Requirement"], "canonicalStatus": r["Implementation status"], "tests": ";".join(t),
                 "coverage": cov, "engineeringRemaining": "", "externalDependency": ext, "clinicalReview": "", "note": note})
for k, v in PD.items():
    t = by.get(k, [])
    rows.append({"set": "Ecosystem decision", "id": k, "requirement": v, "canonicalStatus": "Approved", "tests": ";".join(t), "coverage": "engineering_pending" if t else "gap",
                 "engineeringRemaining": "Goal D3", "externalDependency": "SNAP-5 definition and licence for L3 only" if k in ("PD-1", "PD-3", "PD-13") else "",
                 "clinicalReview": "", "note": ""})
    if not t:
        gaps.append((k, v, "Approved"))
for k, v in E_DECISIONS.items():
    t = by.get(k, [])
    cov = "acceptance" if t else ("clinical_review" if k in ("E-04", "E-05") else "gap")
    rows.append({"set": "Goal E decision", "id": k, "requirement": v["title"], "canonicalStatus": v["status"], "tests": ";".join(t) if t else (";".join(clin_ids) if k == "E-05" else ""),
                 "coverage": cov, "engineeringRemaining": "", "externalDependency": "", "clinicalReview": "Clinical advisors" if k in ("E-04", "E-05") else "", "note": v.get("nature", v.get("rule", ""))[:200]})
for x in d3["scenarios"]:
    t = by.get(x["id"], [])
    rows.append({"set": "D3 scenario", "id": x["id"], "requirement": x["title"], "canonicalStatus": "Canonical (D3 v1.2)", "tests": ";".join(t),
                 "coverage": "engineering_pending" if t else "gap", "engineeringRemaining": "Goal D3", "externalDependency": "", "clinicalReview": "", "note": "Reused, not restated"})
    if not t:
        gaps.append((x["id"], x["title"], "Canonical"))
TH = {"T-01": "ThreadLine component (SNAP-5 only if its owners agree)", "T-02": "Home strip", "T-03": "New in your Thread card and attribution", "T-04": "Your Thread settings",
      "T-05": "Two-decision invitation and receiving screens", "T-06": "Confirm sheet", "T-07": "Copy pass"}
for k, v in TH.items():
    t = by.get(k, [])
    rows.append({"set": "D4 Thread essential", "id": k, "requirement": v, "canonicalStatus": "Essential in Thread brief; mandatory only within approved D4 scope", "tests": ";".join(t),
                 "coverage": "engineering_pending", "engineeringRemaining": "Goal D4", "externalDependency": "SNAP-5 owners' agreement for any snap5.org use" if k in ("T-01", "T-04", "T-05", "T-06", "T-07") else "",
                 "clinicalReview": "", "note": ""})
for k, v in {"O-01": "Welcome-back summary", "O-02": "Ring navigation icon", "O-03": "'The next chapter' moment", "O-04": "Shared ThreadLine spec", "O-05": "Continue with Threadline panel on snap5.org"}.items():
    rows.append({"set": "D4 Thread optional", "id": k, "requirement": v, "canonicalStatus": "Optional; not approved", "tests": "", "coverage": "not_asserted",
                 "engineeringRemaining": "", "externalDependency": "SNAP-5 owners" if k == "O-05" else "", "clinicalReview": "",
                 "note": "No mandatory acceptance criterion unless separately approved"})
assert not gaps, gaps

with open(os.path.join(OUT, "data", "goal-e-traceability-matrix-v1.1.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), lineterminator="\n"); w.writeheader(); w.writerows(rows)


def dump(name, obj):
    s = json.dumps(obj, indent=2, ensure_ascii=False)
    assert chr(0x2014) not in s
    open(os.path.join(OUT, "data", name), "w", encoding="utf-8").write(s + "\n")


dump("goal-e-acceptance-scripts-v1.1.json", {
    "schema": "threadline.goal-e.acceptance-scripts.v1.1", "version": VERSION, "generatedOn": "2026-11-28",
    "status": "Prepared; none executed; none passed", "dataset": DATASET, "startingStates": "data/goal-e-starting-states-v1.1.json",
    "statusModel": {"script": ["not executed", "passed", "failed", "blocked"], "technical": ["not executed", "passed", "failed", "blocked"],
                    "clinical": ["pending clinical review", "reviewed: accepted", "reviewed: changes required"],
                    "rule": "Technical acceptance and clinical acceptance are recorded separately (E-05). Nothing is passed in this pack"},
    "snap5Lanes": L_ALL, "scripts": S})
dump("goal-e-starting-states-v1.1.json", {"schema": "threadline.goal-e.starting-states.v1.1", "version": VERSION, "namespace": "goal-e-v1.1",
                                          "commonResetProcedure": COMMON_RESET, "states": STATES,
                                          "coverage": {k: sorted({s["id"] for s in S if s["startingState"] == k}) for k in STATES}})
dump("goal-e-decision-register-v1.1.json", {"schema": "threadline.goal-e.decision-register.v1.1", "version": VERSION, "approvedOn": "2026-11-28",
                                            "goalE": E_DECISIONS, "ecosystem": {k: {"title": v, "status": "Approved", "source": "D3 v1.2"} for k, v in PD.items()},
                                            "carriedConstraints": {"instrumentPermissions": "See dataset instrumentPermissions; licensing readiness package governs",
                                                                   "aap": "AAP blood-pressure table values permission-gated",
                                                                   "snap5Brand": "SNAP-5 keeps its independent identity; no Threadline branding change on snap5.org without its owners' approval",
                                                                   "threadOptional": "O-01 to O-05 are optional and carry no mandatory acceptance criterion",
                                                                   "factualSummaries": "Factual summarisation, including approved factual AI summarisation, is permitted; unsupported clinical interpretation is not"}})
cov = collections.Counter((r["set"], r["coverage"]) for r in rows)
print("scripts", len(S), "clinical", len(clin_ids), "rows", len(rows))
for k, v in sorted(cov.items()):
    print(k, v)
print("states used", sorted({s["startingState"] for s in S}), "unused", sorted(set(STATES) - {s["startingState"] for s in S}))
