"""Verify the Goal E acceptance pack v1.1. Read-only; touches no application.

Usage:  python3 generators/verify_pack.py [--pack <pack root>] [--rebuild]
Checks:
  1. Every file in MANIFEST.json exists with the recorded SHA-256 and byte length.
  2. Document fingerprints in the dataset equal the PDF bytes and documents/FINGERPRINTS.sha256.
  3. SWAN and WFIRS-P expectations are recomputed independently from the raw responses.
  4. No script, component or row claims a pass.
  5. No em dash anywhere in text files.
  6. With --rebuild: both generators rerun into a temporary directory reproduce identical bytes.
"""
import argparse, csv, hashlib, json, math, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--pack", default=os.path.normpath(os.path.join(HERE, "..")))
ap.add_argument("--rebuild", action="store_true")
a = ap.parse_args()
P = a.pack
problems = []
sha = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()


def check(cond, msg):
    if not cond:
        problems.append(msg)


def jr(v):
    return math.floor(v * 100 + 0.5) / 100


# 1 manifest
man_path = os.path.join(P, "MANIFEST.json")
if os.path.exists(man_path):
    man = json.load(open(man_path, encoding="utf-8"))
    for f in man["files"]:
        p = os.path.join(P, f["path"])
        check(os.path.exists(p), f"missing {f['path']}")
        if os.path.exists(p):
            check(sha(p) == f["sha256"], f"hash mismatch {f['path']}")
            check(os.path.getsize(p) == f["bytes"], f"size mismatch {f['path']}")
else:
    problems.append("MANIFEST.json not found (run build_pack.py)")

# 2 documents
ds = json.load(open(os.path.join(P, "data", "goal-e-synthetic-patients-v1.1.json"), encoding="utf-8"))
fp = {}
fpath = os.path.join(P, "documents", "FINGERPRINTS.sha256")
if os.path.exists(fpath):
    for line in open(fpath, encoding="utf-8"):
        if line.strip():
            h, n = line.split()
            fp[n] = h
docs = []


def walk(o):
    if isinstance(o, dict):
        if o.get("mimeType") == "application/pdf":
            docs.append(o)
        for v in o.values():
            walk(v)
    elif isinstance(o, list):
        for v in o:
            walk(v)


walk(ds)
check(len(docs) == 3, f"expected 3 documents, found {len(docs)}")
for d in docs:
    p = os.path.join(P, d["file"])
    check(sha(p) == d["sha256"], f"dataset fingerprint mismatch {d['file']}")
    check(fp.get(os.path.basename(d["file"])) == d["sha256"], f"FINGERPRINTS mismatch {d['file']}")

# 3 recompute scoring
SW = {"inattention": [f"swan_{i:02d}" for i in range(1, 10)], "hyperactivity_impulsivity": [f"swan_{i:02d}" for i in range(10, 19)]}
swan_n = wf_n = 0


def recs(o):
    if isinstance(o, dict):
        if o.get("instrument") in ("swan", "wfirs-p") and "responses" in o:
            yield o
        for v in o.values():
            yield from recs(v)
    elif isinstance(o, list):
        for v in o:
            yield from recs(v)


for r in recs(ds["cases"]):
    e, resp = r["fixtureExpected"], r["responses"]
    if r["instrument"] == "swan":
        swan_n += 1
        complete = all(v is not None for v in resp.values()) and len(resp) == 18
        check(e["submissionAccepted"] == complete, f"{r['recordId']} acceptance flag")
        if complete:
            for d, ks in SW.items():
                check(e["scores"][d] == jr(sum(resp[k] for k in ks) / 9), f"{r['recordId']} {d} mean")
        else:
            check(e["scores"] is None, f"{r['recordId']} incomplete SWAN must have no score")
    else:
        wf_n += 1
        for g, out in e["outputs"].items():
            if g == "overall":
                keys = list(resp)
            elif g == "school_combined":
                keys = [k for k in resp if k.startswith("wfirsp_school_")]
            else:
                keys = [k for k in resp if k.startswith(f"wfirsp_{g}_")]
            nums = [resp[k] for k in keys if isinstance(resp[k], int)]
            check(out["answeredNumeric"] == len(nums), f"{r['recordId']} {g} count")
            check(out["blank"] == sum(1 for k in keys if resp[k] is None), f"{r['recordId']} {g} blank")
            check(out["notApplicable"] == sum(1 for k in keys if resp[k] == "na"), f"{r['recordId']} {g} n/a")
            check(out["mean"] == (jr(sum(nums) / len(nums)) if nums else None), f"{r['recordId']} {g} mean")
        check(any(v is None for v in resp.values()) == ("blankHandling" in e), f"{r['recordId']} blank handling")
check(len(ds["bloodPressureStructuralFixture"]["vectors"]) >= 4, "BP structural vectors")
check("AAP" not in json.dumps(ds["bloodPressureStructuralFixture"]["rows"]), "BP structural rows must contain no AAP content")

# 4 no passes
sc = json.load(open(os.path.join(P, "data", "goal-e-acceptance-scripts-v1.1.json"), encoding="utf-8"))
check(len(sc["scripts"]) == 47, "47 scripts")
for s in sc["scripts"]:
    check(s["status"] == "not executed", f"{s['id']} status")
    check(s["components"]["technical"]["status"] == "not executed", f"{s['id']} technical status")
    if s["components"]["clinical"]:
        check(s["components"]["clinical"]["status"] == "pending clinical review", f"{s['id']} clinical status")
    check(s["startingState"] and s["reset"]["command"], f"{s['id']} starting state")
check(sum(1 for s in sc["scripts"] if s["components"]["clinical"]) == 15, "15 clinical components")
txt = json.dumps(sc)
check("School Monitoring Summary" not in txt, "user-facing old report name present")
check("welcome-back summary" not in txt.replace("A welcome-back summary (Thread O-01) is optional", ""), "welcome-back asserted")
rows = list(csv.DictReader(open(os.path.join(P, "data", "goal-e-traceability-matrix-v1.1.csv"), encoding="utf-8")))
check(not any(r["coverage"] == "gap" for r in rows), "traceability gap")
check(not any("pass" in r["coverage"] for r in rows), "traceability claims a pass")

# 5 em dashes
for root, _, files in os.walk(P):
    for n in files:
        if n.endswith((".md", ".json", ".csv", ".py", ".txt", ".sha256")):
            check(chr(0x2014) not in open(os.path.join(root, n), encoding="utf-8").read(), f"em dash in {n}")

# 6 rebuild
if a.rebuild:
    with tempfile.TemporaryDirectory() as t:
        for g in ("build_datasets.py", "build_scripts.py"):
            subprocess.run([sys.executable, "-I", os.path.join(HERE, g), "--out", t], check=True, stdout=subprocess.DEVNULL)
        for rel in ["data/goal-e-synthetic-patients-v1.1.json", "data/goal-e-acceptance-scripts-v1.1.json", "data/goal-e-starting-states-v1.1.json",
                    "data/goal-e-decision-register-v1.1.json", "data/goal-e-traceability-matrix-v1.1.csv"] + [d["file"] for d in docs]:
            check(sha(os.path.join(t, rel)) == sha(os.path.join(P, rel)), f"rebuild differs: {rel}")

print(f"SWAN records {swan_n}, WFIRS-P records {wf_n}, documents {len(docs)}, scripts {len(sc['scripts'])}, matrix rows {len(rows)}")
if problems:
    print("FAIL"); [print(" -", p) for p in problems if p]; sys.exit(1)
print("OK: all checks passed" + (" including rebuild" if a.rebuild else ""))
