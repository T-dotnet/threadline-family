"""Goal E synthetic patient datasets, v1.1 (deterministic, synthetic only).

Portable: every path is relative to this file or passed on the command line.
Usage:  python3 build_datasets.py [--out ../]
Writes: <out>/data/goal-e-synthetic-patients-v1.1.json and <out>/documents/*.pdf

Scoring expectations follow the approved Goal D2.1 rules (Monitor d426b666):
- Interim SWAN: PhenX px121502, items swan_01..swan_18, domain means only, 2 decimals,
  all 18 items required (conservative complete-response configuration). An incomplete
  submission is refused and produces no score for either domain. Missing is never zero.
- WFIRS-P 2011-10: items wfirsp_<domain>_NN, configured aggregates (mean, total,
  count of items rated 2 or 3) per domain, school combined and overall, 2 decimals.
  n/a is an answered state with raw value "na" and is excluded from numbers. Blank is a
  separate state, never recoded to 0 or n/a. No minimum-completion claim is made.
- AAP blood-pressure table values are permission-gated and are not used. Only a
  structural synthetic lookup fixture with invented values is supplied.
"""
import argparse, datetime as dt, hashlib, json, math, os, random

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.normpath(os.path.join(HERE, "..")))
OUT = ap.parse_args().out
os.makedirs(os.path.join(OUT, "data"), exist_ok=True)
os.makedirs(os.path.join(OUT, "documents"), exist_ok=True)

from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402
import reportlab  # noqa: E402

VERSION = "1.1"
NS = "goal-e-v1.1"          # isolated namespace for every Goal E record
random.seed(20261128)
D = dt.date.fromisoformat
iso = lambda d: d.isoformat()


def js_round(v, d=2):
    """Mirror Monitor's rounded(): Math.round(v * 10**d) / 10**d."""
    f = 10 ** d
    return math.floor(v * f + 0.5) / f


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def rid(case, kind, date, extra=""):
    return f"{NS}:{case}:{kind}:{date}{(':' + extra) if extra else ''}"


# ---------------------------------------------------------------- SWAN
SWAN_DOMAINS = {"inattention": [f"swan_{i:02d}" for i in range(1, 10)],
                "hyperactivity_impulsivity": [f"swan_{i:02d}" for i in range(10, 19)]}
SWAN_OPTIONS = {"far_below": 3, "below": 2, "slightly_below": 1, "average": 0,
                "slightly_above": -1, "above": -2, "far_above": -3}
SWAN_REFUSAL = "all required responses must be answered; missing responses are never scored as zero"


def swan_expected(resp):
    missing = [k for k, v in resp.items() if v is None]
    counts = {d: sum(1 for k in ks if resp[k] is not None) for d, ks in SWAN_DOMAINS.items()}
    if missing:
        return {"submissionAccepted": False, "expectedRefusal": SWAN_REFUSAL, "scores": None,
                "answeredCounts": counts, "missingItems": missing,
                "rule": "conservative complete-response: any missing required item blocks scoring of both domains; partial answers persist as an in-progress session only"}
    return {"submissionAccepted": True, "expectedRefusal": None,
            "scores": {d: js_round(sum(resp[k] for k in ks) / len(ks)) for d, ks in SWAN_DOMAINS.items()},
            "answeredCounts": counts, "missingItems": [],
            "rule": "domain mean of 9 required items, 2 decimals, no total, no threshold, no norm, no SNAP-aligned transform"}


def swan(case, date, informant, ia, hi, rater, missing=(), note=None):
    resp = {}
    for keys, target in ((SWAN_DOMAINS["inattention"], ia), (SWAN_DOMAINS["hyperactivity_impulsivity"], hi)):
        for k in keys:
            v = clamp(round(target + random.uniform(-0.9, 0.9)), -3, 3)
            resp[k] = None if k in missing else v
    return {"recordId": rid(case, "swan", iso(date), rater), "instrument": "swan", "version": "phenx-px121502",
            "scoring": {"key": "swan_domain_mean", "version": "phenx-px121502-domain-mean-v1"},
            "informant": informant, "rater": rater, "measuredAt": iso(date), "responses": resp,
            "fixtureExpected": swan_expected(resp),
            "authority": "Monitor's verified scorer prevails; a mismatch is a finding to investigate, never a fixture edit",
            "note": note}


def swan_completed(earlier, date, fill):
    """The same rater returns and answers the missing items."""
    resp = dict(earlier["responses"])
    for k, v in fill.items():
        resp[k] = v
    out = json.loads(json.dumps(earlier))
    out.update({"recordId": rid(earlier["recordId"].split(":")[1], "swan", iso(date), earlier["rater"]),
                "measuredAt": iso(date), "responses": resp, "fixtureExpected": swan_expected(resp),
                "note": f"Completes the in-progress session started {earlier['measuredAt']}"})
    return out


# ---------------------------------------------------------------- WFIRS-P
WFIRS = {"family": 10, "school_learning": 4, "school_behaviour": 6, "life_skills": 10,
         "self_concept": 3, "social_activities": 7, "risky_activities": 10}
wkey = lambda dom, i: f"wfirsp_{dom}_{i:02d}"
GROUPS = dict({d: [wkey(d, i) for i in range(1, n + 1)] for d, n in WFIRS.items()})
GROUPS["school_combined"] = GROUPS["school_learning"] + GROUPS["school_behaviour"]
GROUPS["overall"] = [k for d in WFIRS for k in GROUPS[d]]


def wfirs_outputs(resp):
    out = {}
    for g, keys in GROUPS.items():
        nums = [resp[k] for k in keys if isinstance(resp[k], int)]
        out[g] = {"answeredNumeric": len(nums),
                  "notApplicable": sum(1 for k in keys if resp[k] == "na"),
                  "blank": sum(1 for k in keys if resp[k] is None),
                  "mean": js_round(sum(nums) / len(nums)) if nums else None,
                  "total": sum(nums) if nums else None,
                  "countRated2or3": sum(1 for v in nums if v >= 2) if nums else None}
    return out


def wfirs(case, date, targets, na=(), blank=()):
    resp = {}
    for dom, n in WFIRS.items():
        for i in range(1, n + 1):
            k = wkey(dom, i)
            v = clamp(round(targets.get(dom, 0.5) + random.uniform(-0.8, 0.8)), 0, 3)
            resp[k] = "na" if k in na else (None if k in blank else v)
    blanks = [k for k, v in resp.items() if v is None]
    exp = {"outputs": wfirs_outputs(resp), "decimals": 2,
           "rules": ["n/a stored as an answered state with raw value 'na'; excluded from mean, total and count",
                     "blank kept as its own state; never recoded to 0 or n/a; excluded from numbers and reported separately",
                     "a group with no numeric answers has no value",
                     "no minimum-completion claim; an incomplete result is not presented as clinically valid",
                     "no reliable-change or clinical-significance classification"]}
    if blanks:
        exp["blankHandling"] = {
            "blankItems": blanks,
            "acceptableOutcomes": [
                {"id": "A", "outcome": "Live submission refused by the required-response check (Monitor d426b666 marks every WFIRS-P item required); answers persist in progress; no score exists"},
                {"id": "B", "outcome": "Submission accepted with the blank retained as a distinct state; outputs equal fixtureExpected.outputs; the result is labelled incomplete"}],
            "alwaysFails": ["blank shown or stored as 0", "blank shown or stored as n/a", "an incomplete result presented without its blank count"],
            "openQuestion": "Q-01: which outcome Monitor implements; record it, do not change the fixture"}
    return {"recordId": rid(case, "wfirs-p", iso(date)), "instrument": "wfirs-p", "version": "2011-10",
            "scoring": {"key": "wfirs_p_configured_aggregates", "version": "2012-05-v1"},
            "informant": "parent", "measuredAt": iso(date), "responses": resp, "fixtureExpected": exp}


# ---------------------------------------------------------------- other measures
TOL = ["appetite_reduced", "sleep_onset_difficulty", "headache", "stomach_ache",
       "irritability", "low_mood", "dizziness", "tics_or_repetitive_movements"]


def tol(case, date, sev, by="parent"):
    return {"recordId": rid(case, "tolerability", iso(date)), "instrument": "threadline-structured-tolerability",
            "observedAt": iso(date), "reporter": by, "items": {k: sev.get(k, 0) for k in TOL},
            "scale": "0 none, 1 mild, 2 moderate, 3 severe", "composite": None,
            "attribution": "observed; no causal attribution to treatment"}


def phys(case, date, h, w, sbp=None, dbp=None, hr=None, by="clinician", note=None):
    return {"recordId": rid(case, "physical", iso(date)), "measuredAt": iso(date), "heightCm": h, "weightKg": w,
            "systolic": sbp, "diastolic": dbp, "restingPulse": hr, "recordedBy": by, "note": note,
            "fixtureExpected": {
                "growth": "CDC 2000 LMS centiles computed by Monitor's server; compare with Monitor's own verified vectors",
                "pulse": "NHANES NHSR No. 41 bracket comparison computed by Monitor's server; descriptive only",
                "bloodPressure": "AAP 2017 table values are permission-gated (aap-2017-bp: blocked_permission) and are not loaded. No acceptance criterion depends on an AAP-derived value. The fixture asserts only inputs, provenance and that no unapproved classification is shown"}}


BP_STRUCTURAL_FIXTURE = {
    "id": "SYN-BP-STRUCT-1", "status": "SYNTHETIC STRUCTURE ONLY - INVENTED VALUES - NOT AAP DATA - NOT CLINICAL",
    "purpose": "Exercise Monitor's aap-bp-table-structure lookup: completed-year age row, nearest configured height-centile column, lower-inclusive bands",
    "heightCentileColumns": [5, 25, 50, 75, 95],
    "rows": {str(age): {"bandStarts": [100 + age, 110 + age, 120 + age], "bandLabels": ["band-1", "band-2", "band-3"]} for age in range(5, 16)},
    "vectors": [
        {"ageCompletedYears": 9, "heightCentile": 40, "systolic": 109, "expectedColumn": 50, "expectedBand": "band-1"},
        {"ageCompletedYears": 9, "heightCentile": 40, "systolic": 119, "expectedColumn": 50, "expectedBand": "band-2"},
        {"ageCompletedYears": 9, "heightCentile": 90, "systolic": 129, "expectedColumn": 95, "expectedBand": "band-3"},
        {"ageCompletedYears": 13, "heightCentile": 12, "systolic": 113, "expectedColumn": 5, "expectedBand": "band-1"},
        {"ageCompletedYears": 13, "heightCentile": 15, "systolic": 112, "expectedColumn": 5, "expectedBand": None}],
    "tieRule": "a height centile equidistant from two columns is not exercised here; Monitor's configured rule prevails",
    "use": "Test the lookup mechanism only. Never displayed to a user, never labelled with AAP terms, never used to classify a reading"}


def diary(case, start, nights, missing=()):
    out = []
    for i in range(nights):
        d = start + dt.timedelta(days=i)
        if i in missing:
            out.append({"night": iso(d), "state": "not_recorded"}); continue
        out.append({"night": iso(d), "state": "recorded", "bedtime": random.choice(["19:45", "20:00", "20:15", "20:30"]),
                    "minutesToFallAsleep": random.choice([15, 20, 30, 45, 60, 25, 35]),
                    "nightWakings": random.choice([0, 0, 1, 0, 2]), "wakeTime": random.choice(["06:45", "07:00", "07:10"])})
    return {"recordId": rid(case, "sleep-diary", iso(start)), "nights": out}


def pdf(name, title, lines):
    path = os.path.join(OUT, "documents", name)
    c = canvas.Canvas(path, pagesize=A4, invariant=1)
    c.setFont("Helvetica-Bold", 14); c.drawString(56, 790, title)
    c.setFont("Helvetica", 10); c.drawString(56, 772, "SYNTHETIC TEST DOCUMENT - NOT A REAL PERSON - NOT CLINICAL EVIDENCE")
    y = 740
    for ln in lines:
        c.drawString(56, y, ln); y -= 16
    c.save()
    b = open(path, "rb").read()
    return {"file": f"documents/{name}", "mimeType": "application/pdf", "byteLength": len(b),
            "sha256": hashlib.sha256(b).hexdigest(), "title": title,
            "realDocumentGuard": "synthetic marker present; malware scanning and security approval are required before any real document (D3 v1.2)"}


def snapiv(case, date, informant, level, missing=()):
    resp = {f"snapiv_{i}": (None if f"snapiv_{i}" in missing else clamp(round(level + random.uniform(-1, 1)), 0, 3)) for i in range(1, 27)}
    return {"recordId": rid(case, f"snapiv-{informant}", iso(date)), "instrument": f"snapiv_{informant}", "version": "v1",
            "product": "navigator", "submittedAt": iso(date), "responses": resp,
            "scoring": "none: Navigator stores raw responses only",
            "permission": "item keys only; SNAP-IV electronic reproduction rights are tracked in the licensing register"}


def snap5(case, date, informant, variant):
    """Two lanes. L1 contract stub (CI only) and L2 permitted synthetic instrument fixture run by the real SNAP-5 app."""
    items = {f"tlsyn_{i:02d}": clamp(round(1.2 + random.uniform(-1.2, 1.2)), 0, 3) for i in range(1, 7)}
    return {"recordId": rid(case, f"snap5-{variant}", iso(date)), "informant": informant, "variant": variant, "completedAt": iso(date),
            "L1_contractStub": {"instrument": "snap5-contract-stub", "use": "CI and harness rehearsal only (PD-3); never evidence of integration or instrument acceptance",
                                "results": "[opaque results block exactly as supplied by the stub]"},
            "L2_appToAppFixture": {"instrument": "tl-synthetic-screening-v1", "runBy": "the real SNAP-5 application in a synthetic environment",
                                   "content": "6 items, keys only, labels 'Synthetic item N', responses 0 to 3",
                                   "responses": items,
                                   "reportedResults": {"syntheticSum": sum(items.values()), "itemsAnswered": len(items)},
                                   "notSnap5Content": "No SNAP-5, SNAP-IV or SWAN wording, scoring or threshold. Proves the integration, not the instrument",
                                   "expected": "Navigator and Monitor show reportedResults verbatim and attributed to SNAP-5; neither re-scores nor interprets"},
            "L3_authoritative": {"status": "blocked: SNAP-5 definition, scoring and licence not issued",
                                 "expected": "Real SNAP-5 results exactly as SNAP-5 reports them, under the export permission register"}}


INSTRUMENT_PERMISSIONS = {
    "swan": "authorised for private synthetic demonstration (PhenX PX121502, interim)",
    "wfirs-p": "synthetic demonstration only; commercial scope unconfirmed",
    "cgi-s/cgi-i": "public domain; clinician-entered only",
    "threadline-structured-tolerability": "Threadline-authored; clinical review pending",
    "snapiv_parent/teacher": "Navigator raw responses, item keys only; electronic reproduction rights tracked in licensing register",
    "tl-synthetic-screening-v1": "Threadline-authored synthetic structure; no third-party content",
    "snap5-contract-stub": "contract structure only",
    "SYN-BP-STRUCT-1": "invented values; no AAP content",
    "aap-2017-bp": "permission-gated; not used",
    "rcads-25, sdq, promis sleep, cshq, pittsburgh": "unavailable; appear only as refused requests"}

cases = []

# C1 Mateo
docs1 = [pdf("mateo-school-note.pdf", "Mateo - teacher note to family (synthetic)",
             ["Year 1 teacher note, Term 3.", "Mateo is kind and loves building things.",
              "He finds it hard to stay seated at mat time and often calls out.", "Teacher would welcome a chat."])]
cases.append({
    "caseId": "C1", "externalId": f"{NS}:C1", "child": {"name": "Mateo R. (synthetic, Goal E)", "ageYears": 6, "dateOfBirth": "2020-04-11", "schoolYear": "Year 1"},
    "family": {"carers": ["Lucia (mother)", "Dan (father)"], "language": "English and Spanish at home", "circumstances": "Two parents, one younger sibling; father works shifts"},
    "strengths": ["Creative builder", "Warm with younger children", "Loves soccer"],
    "familyPriorities": ["Understand whether school concerns are more than 'just being 6'", "Avoid labelling too early"],
    "school": {"setting": "Government primary", "context": "Large class, teacher new this year"},
    "informantPerspectives": {"parent": "Mostly fine at home, busy and loud", "teacher": "Marked difficulty staying seated and waiting", "child": "Not collected (age 6, no child form)"},
    "journeyType": "Initial concerns beginning with screening", "startProduct": "snap5", "products": ["snap5", "navigator"],
    "timeline": [
        {"date": "2026-03-02", "product": "snap5", "event": "Parent completes child parent variant", "data": snap5("C1", D("2026-03-02"), "parent", "child_parent")},
        {"date": "2026-03-06", "product": "snap5", "event": "Teacher completes child teacher variant via invitation link", "data": snap5("C1", D("2026-03-06"), "teacher", "child_teacher")},
        {"date": "2026-03-09", "product": "snap5", "event": "Parent downloads rating summary PDF, chooses to continue with Navigator (in SNAP-5's own branding)"},
        {"date": "2026-03-10", "product": "navigator", "event": "Connection SNAP-5 to Navigator: all eligible, automatic, onward sharing OFF"},
        {"date": "2026-03-10", "product": "navigator", "event": "Prior screening card shows SNAP-5 results verbatim"},
        {"date": "2026-03-20", "product": "navigator", "event": "Parent uploads teacher note", "document": docs1[0]},
        {"date": "2026-04-02", "product": "navigator", "event": "Parent SNAP-IV submitted", "data": snapiv("C1", D("2026-04-02"), "parent", 1.2)},
        {"date": "2026-04-15", "product": "navigator", "event": "Teacher SNAP-IV submitted, two items left blank", "data": snapiv("C1", D("2026-04-15"), "teacher", 2.0, missing=("snapiv_19", "snapiv_22"))}],
    "exceptions": ["Teacher result arrives before parent finishes Navigator onboarding", "Informant disagreement: parent lower than teacher"],
    "notClinicalEvidence": True})

# C2 Priya
docs2 = [pdf("priya-school-report-2025.pdf", "Priya S. - school report 2025 (synthetic)",
             ["Semester 2 report. Reading at expected level.", "Organisation and homework completion: needs support.", "Positive peer relationships in small groups."]),
         pdf("priya-paediatric-letter.pdf", "Letter from Dr Lin, paediatrician (synthetic)",
             ["Assessment completed 18 Aug 2026. Diagnosis recorded by treating clinician.", "Plan: psychoeducation, school liaison, review in 6 weeks.", "Medication discussion deferred to follow-up."])]
p_base = [swan("C2", D("2026-09-01"), "parent", 1.6, 1.0, "parent:Sam"), swan("C2", D("2026-09-03"), "teacher", 2.0, 0.6, "teacher:Ms Okafor")]
p_fu_parent = swan("C2", D("2026-10-14"), "parent", 1.1, 0.8, "parent:Sam")
p_fu_teacher_partial = swan("C2", D("2026-10-16"), "teacher", 1.4, 0.5, "teacher:Ms Okafor", missing=("swan_07",),
                            note="In-progress session: swan_07 unanswered. Submission must be refused and no score created")
p_fu_teacher_done = swan_completed(p_fu_teacher_partial, D("2026-10-19"), {"swan_07": 1})
p_latest = swan("C2", D("2026-11-25"), "parent", 0.9, 0.7, "parent:Sam")
cases.append({
    "caseId": "C2", "externalId": f"{NS}:C2", "child": {"name": "Priya S. (synthetic, Goal E)", "ageYears": 9, "dateOfBirth": "2017-03-03", "schoolYear": "Year 3"},
    "family": {"carers": ["Sam (parent)"], "circumstances": "Single-parent household; grandmother helps after school"},
    "strengths": ["Strong reader", "Imaginative storyteller", "Kind to younger children"],
    "familyPriorities": ["Get homework done without tears", "Feel confident in class"],
    "school": {"setting": "Catholic primary", "teacher": "Ms Okafor (synthetic)", "supports": "Seated near teacher; checklist for tasks"},
    "informantPerspectives": {"parent": "Disorganisation and daydreaming most of all", "teacher": "Inattention clear, little hyperactivity", "child": "Says 'my brain gets busy'"},
    "journeyType": "Preparing for diagnostic assessment, then ongoing care", "startProduct": "navigator", "products": ["snap5", "navigator", "monitor"],
    "timeline": [
        {"date": "2026-05-04", "product": "navigator", "event": "Account created, developmental history completed"},
        {"date": "2026-05-12", "product": "navigator", "event": "Parent SNAP-IV", "data": snapiv("C2", D("2026-05-12"), "parent", 1.8)},
        {"date": "2026-05-20", "product": "navigator", "event": "Teacher SNAP-IV via invite", "data": snapiv("C2", D("2026-05-20"), "teacher", 1.6)},
        {"date": "2026-05-25", "product": "navigator", "event": "Priya's own view recorded with parent support"},
        {"date": "2026-05-26", "product": "navigator", "event": "School report uploaded", "document": docs2[0]},
        {"date": "2026-06-01", "product": "navigator", "event": "Assessment evidence released v1; Evidence Report v1 sealed"},
        {"date": "2026-06-03", "product": "snap5", "event": "Earlier SNAP-5 screening (completed 2026-03-04) connected to Navigator; onward sharing ON; include-in-report ON where the export permission register permits", "data": snap5("C2", D("2026-03-04"), "parent", "child_parent")},
        {"date": "2026-06-05", "product": "navigator", "event": "Evidence released v2; Evidence Report v2 includes 'Screening results reported by SNAP-5'; v1 unchanged"},
        {"date": "2026-08-18", "product": "navigator", "event": "Paediatrician letter uploaded after assessment", "document": docs2[1]},
        {"date": "2026-08-20", "product": "monitor", "event": "Sam connects Navigator to Monitor (family-independent first)"},
        {"date": "2026-08-27", "product": "monitor", "event": "Dr Lin (synthetic clinician) invited; family approves Navigator history; clinician reviews family-provided items"},
        {"date": "2026-09-01", "product": "monitor", "event": "Baseline measurements", "data": p_base},
        {"date": "2026-09-01", "product": "monitor", "event": "Goals set", "goals": [
            {"goal": "Start homework within 10 minutes of sitting down, most days", "owner": "family", "baseline": "rarely"},
            {"goal": "Hand in weekly reading log on time", "owner": "family and school", "baseline": "sometimes"}]},
        {"date": "2026-10-14", "product": "monitor", "event": "Parent follow-up", "data": [p_fu_parent]},
        {"date": "2026-10-16", "product": "monitor", "event": "Teacher follow-up started, one item unanswered: submission refused, no score", "data": [p_fu_teacher_partial]},
        {"date": "2026-10-19", "product": "monitor", "event": "Teacher resumes and completes; scored", "data": [p_fu_teacher_done]},
        {"date": "2026-11-25", "product": "monitor", "event": "Parent follow-up; teacher request outstanding (missing informant)", "data": [p_latest]}],
    "exceptions": ["Relay duplicate: SNAP-5 result arrives in Monitor via Navigator and via a later direct connection",
                   "Incomplete SWAN is refused, then completed", "Released Evidence Report v1 must remain byte-identical"],
    "notClinicalEvidence": True})

# C3 Anika
cases.append({
    "caseId": "C3", "externalId": f"{NS}:C3", "child": {"name": "Anika P. (synthetic, Goal E)", "ageYears": 10, "dateOfBirth": "2016-01-19", "schoolYear": "Year 5"},
    "family": {"carers": ["Meera (mother)", "Raj (father)"], "circumstances": "Diagnosis made interstate two years ago; family relocated; no current treating clinician"},
    "strengths": ["Musical", "Persistent with things she enjoys", "Funny"],
    "familyPriorities": ["Keep track until we find a new clinician", "Sleep has been harder since the move"],
    "school": {"setting": "New school since January", "context": "Settling in; teacher not yet invited"},
    "informantPerspectives": {"parent": "Focus variable; sleep onset worse", "teacher": "Not collected", "child": "Not collected remotely (policy)"},
    "journeyType": "Independent family monitoring without a clinician", "startProduct": "monitor", "products": ["monitor", "navigator"],
    "timeline": [
        {"date": "2026-06-29", "product": "monitor", "event": "Family-independent record created (minimum onboarding)"},
        {"date": "2026-07-01", "product": "monitor", "event": "Parent SWAN", "data": [swan("C3", D("2026-07-01"), "parent", 1.3, 0.4, "parent:Meera")]},
        {"date": "2026-07-06", "product": "monitor", "event": "Seven-night sleep diary with two nights not recorded", "sleepDiary": diary("C3", D("2026-07-06"), 7, missing=(2, 5))},
        {"date": "2026-08-03", "product": "monitor", "event": "Parent SWAN (holiday period)", "data": [swan("C3", D("2026-08-03"), "parent", 0.6, 0.2, "parent:Meera")]},
        {"date": "2026-09-07", "product": "monitor", "event": "Parent SWAN (back at school)", "data": [swan("C3", D("2026-09-07"), "parent", 1.5, 0.5, "parent:Meera")]},
        {"date": "2026-09-08", "product": "monitor", "event": "Family connects earlier Navigator record (family-provided history)"},
        {"date": "2026-10-20", "product": "monitor", "event": "Clinician joins (care mode transition); items show awaiting clinician review"}],
    "exceptions": ["Missing diary nights show as not recorded, never zero", "No baseline or series inclusion before clinician confirmation"],
    "notClinicalEvidence": True})

# C4 Eli
cases.append({
    "caseId": "C4", "externalId": f"{NS}:C4", "child": {"name": "Eli W. (synthetic, Goal E)", "ageYears": 7, "dateOfBirth": "2019-08-30", "schoolYear": "Year 2"},
    "family": {"carers": ["Hannah (mother)", "Tom (stepfather)", "Chris (father, alternate weeks)"], "circumstances": "Shared care across two households"},
    "strengths": ["Curious about animals", "Generous", "Good gross-motor skills"],
    "familyPriorities": ["Understand options before any medication decision", "Consistency across both homes"],
    "school": {"setting": "Small rural school", "teacher": "Mr Patel (synthetic)"},
    "informantPerspectives": {"parent_home1": "High activity, impulsive", "parent_home2": "Less concern", "teacher": "Very hard to stay on task"},
    "journeyType": "Newly diagnosed child beginning treatment", "startProduct": "monitor", "products": ["monitor"],
    "timeline": [
        {"date": "2026-09-15", "product": "monitor", "event": "Clinician creates record; diagnosis history entered by treating clinician"},
        {"date": "2026-09-16", "product": "monitor", "event": "Baseline ratings (two parents disagree)", "data": [
            swan("C4", D("2026-09-16"), "parent", 1.4, 2.1, "parent:Hannah"), swan("C4", D("2026-09-17"), "parent", 0.6, 1.0, "parent:Chris"),
            swan("C4", D("2026-09-18"), "teacher", 1.9, 2.3, "teacher:Mr Patel")]},
        {"date": "2026-09-16", "product": "monitor", "event": "Functional baseline", "data": [wfirs("C4", D("2026-09-16"), {"family": 1.2, "school_learning": 1.6, "school_behaviour": 2.0, "life_skills": 0.9, "self_concept": 0.4, "social_activities": 1.1, "risky_activities": 0.3}, na=("wfirsp_risky_activities_08", "wfirsp_risky_activities_09"))]},
        {"date": "2026-09-22", "product": "monitor", "event": "Pre-treatment work-up: cardiac history questions, baseline vitals, baseline adverse symptoms",
         "physical": [phys("C4", D("2026-09-22"), 122.5, 23.1, 98, 60, 88)], "tolerability": [tol("C4", D("2026-09-22"), {"sleep_onset_difficulty": 1, "stomach_ache": 1})]},
        {"date": "2026-09-22", "product": "monitor", "event": "CGI-S baseline entered by clinician", "data": [{"recordId": rid("C4", "cgi-s", "2026-09-22"), "instrument": "cgi-s", "version": "guy-1976", "value": 4, "ratedBy": "clinician"}]},
        {"date": "2026-09-29", "product": "monitor", "event": "Psychoeducation and parent training offered and recorded; treatment start recorded as 'Medication A (synthetic placeholder), dose level 1'"}],
    "exceptions": ["Two parents in separate households: individual raters never merge", "Treatment labels are placeholders, never recommendations"],
    "notClinicalEvidence": True})

# C5 Noah
plan = [("2026-07-01", 1.9, 1.6, 1.8, 0), ("2026-07-22", 1.5, 1.2, 1.5, 1), ("2026-08-12", 1.0, 0.8, 1.2, 2),
        ("2026-09-02", 0.6, 0.5, 1.0, 3), ("2026-09-23", 1.2, 0.7, 1.1, 2), ("2026-10-21", 0.8, 0.6, 0.9, 2)]
appetite = [0, 1, 2, 3, 1, 1]; sleep_on = [1, 1, 2, 2, 1, 1]; head = [0, 0, 1, 1, 0, 0]; irr = [1, 1, 1, 2, 1, 0]
weights = [30.2, 30.0, 29.4, 28.9, 29.3, 29.8]; sbp = [102, 104, 106, 110, 106, 104]; dbp = [62, 64, 66, 70, 66, 64]; hr = [84, 88, 92, 98, 92, 90]
noah = []
for i, (d, ia, hi, func, lvl) in enumerate(plan):
    noah.append({"date": d, "doseLevel": lvl, "parent": swan("C5", D(d), "parent", ia, hi, "parent:Grace"),
                 "teacher": None if d == "2026-07-22" else swan("C5", D(d) + dt.timedelta(days=2), "teacher", ia + 0.3, hi + 0.2, "teacher:Ms Nguyen"),
                 "wfirs": wfirs("C5", D(d), {"family": func, "school_learning": func + 0.2, "school_behaviour": func, "life_skills": func, "self_concept": 0.5, "social_activities": func - 0.2, "risky_activities": 0.2}),
                 "tolerability": tol("C5", D(d), {"appetite_reduced": appetite[i], "sleep_onset_difficulty": sleep_on[i], "headache": head[i], "irritability": irr[i]}),
                 "physical": phys("C5", D(d), round(134.0 + 0.3 * i, 1), weights[i], sbp[i], dbp[i], hr[i])})
cases.append({
    "caseId": "C5", "externalId": f"{NS}:C5", "child": {"name": "Noah K. (synthetic, Goal E)", "ageYears": 9, "dateOfBirth": "2017-05-14", "schoolYear": "Year 4"},
    "family": {"carers": ["Grace (mother)"], "circumstances": "Mother works full time; before-school care"},
    "strengths": ["Fast learner in maths", "Loves swimming", "Loyal friend"],
    "familyPriorities": ["Fewer meltdowns after school", "Eat enough lunch"],
    "school": {"setting": "Independent primary", "teacher": "Ms Nguyen (synthetic)"},
    "informantPerspectives": {"parent": "Afternoons hardest", "teacher": "Morning focus improved", "child": "Clinician-facilitated contribution only"},
    "journeyType": "Medication titration with changing symptoms, functioning and tolerability", "startProduct": "monitor", "products": ["monitor"],
    "titration": noah,
    "pattern": "Improvement to dose level 3 with appetite and BP rise; reduced to level 2 at the 2026-09-23 review; partial loss of improvement; then stabilisation",
    "corrections": [{"date": "2026-08-13", "field": "weight 2026-08-12", "from": 24.9, "to": 29.4, "reason": "Entered in wrong unit field; corrected by clinician, original retained"}],
    "clinicianReviews": [{"date": d, "cgiI": v} for d, v in [("2026-07-22", 3), ("2026-08-12", 2), ("2026-09-02", 2), ("2026-09-23", 3), ("2026-10-21", 2)]],
    "missing": ["Teacher SWAN missing at 2026-07-22 (school holidays): shown as not collected, no score"],
    "consultationComprehension": {
        "previousConsultation": "2026-09-23", "currentConsultation": "2026-10-21",
        "currentSituationAnswers": {"currentDoseLevel": 2, "latestTolerabilityConcernAtLevel1OrMore": ["appetite_reduced", "sleep_onset_difficulty"], "outstandingItems": ["none at 2026-10-21"]},
        "changesSincePreviousAnswers": {"doseChange": "none since 2026-09-23 (level 2)", "appetiteReduced": "1 to 1", "irritability": "1 to 0", "weightKg": "29.3 to 29.8"},
        "use": "Deterministic answer key for E-01 timed comprehension tasks; correctness is graded against these values"},
    "exceptions": ["Medication context shown per data point", "No dose recommendation anywhere", "Correction keeps original value and audit"],
    "notClinicalEvidence": True})

# C6 Zoe
zoe_m = [swan("C6", D(d), "parent", 0.4 + random.uniform(-0.1, 0.1), 0.2, "parent:Ben") for d in ("2026-02-10", "2026-05-12", "2026-08-11", "2026-11-10")]
cases.append({
    "caseId": "C6", "externalId": f"{NS}:C6", "child": {"name": "Zoe M. (synthetic, Goal E)", "ageYears": 12, "dateOfBirth": "2014-06-02", "schoolYear": "Year 7"},
    "family": {"carers": ["Ben (father)", "Alex (father)"], "circumstances": "Started secondary school this year"},
    "strengths": ["Talented artist", "Thoughtful", "Good with animals"],
    "familyPriorities": ["Make and keep friends at the new school", "Manage multiple teachers and timetables"],
    "school": {"setting": "Large secondary college", "coordinator": "Year 7 wellbeing coordinator (synthetic)"},
    "informantPerspectives": {"parents": "Symptoms steady; friendships the worry", "teacher": "Not collected this term", "child": "Clinician-facilitated: 'I don't know who to sit with'"},
    "journeyType": "Stable symptoms, persistent functional impairment", "startProduct": "monitor", "products": ["monitor"],
    "measurements": zoe_m,
    "functioning": [wfirs("C6", D(d), {"family": 0.4, "school_learning": 0.8, "school_behaviour": 0.5, "life_skills": 1.1, "self_concept": 1.6, "social_activities": 1.9, "risky_activities": 0.1},
                          blank=("wfirsp_social_activities_04",) if d == "2026-08-11" else ()) for d in ("2026-02-10", "2026-05-12", "2026-08-11", "2026-11-10")],
    "goals": [{"goal": "Join one lunchtime club", "set": "2026-02-10", "ratings": {"2026-05-12": "some progress", "2026-08-11": "achieved"}},
              {"goal": "Use a planner for homework across subjects", "set": "2026-05-12", "ratings": {"2026-08-11": "a little", "2026-11-10": "some progress"}}],
    "reports": [{"name": "School Progress Summary", "internalKey": "school_monitoring_summary", "content": "family-approved only"},
                {"name": "Family Review Summary", "internalKey": "family_summary"}],
    "exceptions": ["Stable symptoms never read as 'no need for care' in any summary", "Blank WFIRS-P item distinct from n/a"],
    "notClinicalEvidence": True})

# C7 Kai
cases.append({
    "caseId": "C7", "externalId": f"{NS}:C7", "child": {"name": "Kai T. (synthetic, Goal E)", "ageYears": 15, "dateOfBirth": "2011-02-21", "schoolYear": "Year 9"},
    "family": {"carers": ["Jo (mother)"], "circumstances": "Kai wants some things kept between him and the clinician"},
    "strengths": ["Skilled gamer and coder", "Dry humour", "Reliable part-time job"],
    "familyPriorities": {"parent": "Exam preparation", "young_person": "Stop being nagged about homework; sleep better"},
    "school": {"setting": "Government secondary", "context": "Kai declines teacher involvement for now"},
    "informantPerspectives": {"parent": "Disorganised, late nights", "young_person": "Bored, not 'can't'", "teacher": "Declined by young person"},
    "journeyType": "Adolescent contributing their own perspective with confidentiality", "startProduct": "monitor", "products": ["monitor", "snap5"],
    "timeline": [
        {"date": "2026-08-04", "product": "monitor", "event": "Clinician-facilitated contribution in consultation (remote child collection disabled)", "youthNarrative": "Kai's own words recorded by clinician with assent; marked clinician-only by default"},
        {"date": "2026-08-04", "product": "monitor", "event": "Parent SWAN", "data": [swan("C7", D("2026-08-04"), "parent", 1.2, 0.3, "parent:Jo")]},
        {"date": "2026-08-04", "product": "monitor", "event": "Sleep observations: late sleep onset on school nights"},
        {"date": "2026-08-04", "product": "monitor", "event": "RCADS-25 requested by clinician: refused (catalogue shows unavailable pending permission)"},
        {"date": "2026-09-01", "product": "snap5", "event": "Adolescent self-report SNAP-5 variant, invitation-led only; L3 blocked until definition issued", "data": snap5("C7", D("2026-09-01"), "young_person", "adolescent_self")}],
    "exceptions": ["Family Review Summary never reproduces Kai's clinician-only content", "Teacher request disabled while young person declines", "SNAP-5 adolescent self-report not equivalent to parent SWAN"],
    "notClinicalEvidence": True})

# C8 Ruby
cases.append({
    "caseId": "C8", "externalId": f"{NS}:C8", "child": {"name": "Ruby H. (synthetic, Goal E)", "ageYears": 13, "dateOfBirth": "2013-09-09", "schoolYear": "Year 8"},
    "family": {"carers": ["Nicole (mother)"], "circumstances": "Moved from Brisbane to Melbourne; changed school; parents separated in 2025"},
    "strengths": ["Strong netballer", "Leadership in team sports", "Honest"],
    "familyPriorities": ["Hand over to a new clinician without starting again", "Settle into the new school"],
    "school": {"setting": "Changed school March 2026", "context": "Previous teacher data remains attributed to previous school"},
    "informantPerspectives": {"parent": "Settling slowly", "previous_teacher": "Historical only", "new_teacher": "Invited after return"},
    "journeyType": "Transition between clinicians and return after an extended period", "startProduct": "monitor", "products": ["navigator", "monitor"],
    "timeline": [
        {"date": "2025-06-10", "product": "monitor", "event": "Last review with Dr Ahmed (synthetic, Brisbane practice)", "data": [swan("C8", D("2025-06-10"), "parent", 0.9, 0.4, "parent:Nicole"), swan("C8", D("2025-06-12"), "teacher", 1.1, 0.5, "teacher:Mrs Collins")]},
        {"date": "2025-07-01", "product": "monitor", "event": "Dr Ahmed's care relationship ends; Discharge Summary approved and shared"},
        {"date": "2026-03-01", "product": "monitor", "event": "Change of circumstances recorded: school change, household change (factual, family-entered)"},
        {"date": "2026-08-20", "product": "monitor", "event": "Nicole returns after 14 months; Navigator connection shows a 'not synced since' warning then reconciles. Any welcome-back summary is optional (Thread O-01) and not asserted"},
        {"date": "2026-08-25", "product": "monitor", "event": "New clinician Dr Rossi (synthetic) invited; Nicole approves; prior history visible with original attribution"},
        {"date": "2026-09-02", "product": "monitor", "event": "New baseline (new teacher, new rater; never joins previous teacher's series)", "data": [swan("C8", D("2026-09-02"), "parent", 1.4, 0.6, "parent:Nicole"), swan("C8", D("2026-09-04"), "teacher", 1.6, 0.7, "teacher:Mr Doyle")]},
        {"date": "2026-09-02", "product": "monitor", "event": "Growth", "physical": [phys("C8", D("2025-06-10"), 152.0, 41.5, 108, 66, 80, note="Recorded by previous practice"), phys("C8", D("2026-09-02"), 158.5, 47.0, 112, 68, 78)]}],
    "exceptions": ["Previous clinician loses access at relationship end", "Different teacher = different rater series", "Return after long gap reconciles without loss"],
    "notClinicalEvidence": True})

dataset = {
    "schema": "threadline.goal-e.synthetic-patients.v1.1", "version": VERSION, "generatedOn": "2026-11-28",
    "generator": {"script": "generators/build_datasets.py", "seed": 20261128, "python": "3.11 or later",
                  "reportlab": reportlab.Version, "deterministic": True},
    "namespace": NS,
    "isolation": {"rule": "Every Goal E record carries the namespace prefix and a '(synthetic, Goal E)' name. The loader creates new isolated records only.",
                  "frozenRecords": "Monitor's historically frozen demonstrator personas and their existing acceptance evidence are never modified, reseeded or deleted. The loader fingerprints them read-only before and after every run; any change is a severity 1 defect.",
                  "reset": "Reset deletes and reseeds only records whose external ID starts with the namespace"},
    "disclaimer": "Entirely fictional. Not clinical evidence, not treatment recommendations. Item keys only; no restricted instrument wording. Treatment labels are placeholders.",
    "instrumentPermissions": INSTRUMENT_PERMISSIONS,
    "swanOptionValues": SWAN_OPTIONS,
    "bloodPressureStructuralFixture": BP_STRUCTURAL_FIXTURE,
    "cases": cases}
s = json.dumps(dataset, indent=2, ensure_ascii=False)
assert chr(0x2014) not in s and "--" not in s.replace("---", "")
path = os.path.join(OUT, "data", "goal-e-synthetic-patients-v1.1.json")
open(path, "w", encoding="utf-8").write(s + "\n")
print("cases", len(cases), "bytes", len(s), "documents", sorted(os.listdir(os.path.join(OUT, "documents"))))
