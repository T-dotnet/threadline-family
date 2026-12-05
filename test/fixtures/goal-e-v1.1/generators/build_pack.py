"""Write fingerprints, input provenance and MANIFEST.json, then a deterministic ZIP.

Usage:  python3 generators/build_pack.py [--pack <pack root>] [--zip <path>]
"""
import argparse, hashlib, json, os, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--pack", default=os.path.normpath(os.path.join(HERE, "..")))
ap.add_argument("--zip", default=None)
a = ap.parse_args()
P = a.pack
sha = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()

docs = sorted(n for n in os.listdir(os.path.join(P, "documents")) if n.endswith(".pdf"))
open(os.path.join(P, "documents", "FINGERPRINTS.sha256"), "w", encoding="utf-8").write(
    "".join(f"{sha(os.path.join(P, 'documents', n))}  {n}\n" for n in docs))

INPUTS = {
    "FEATURE_RECONCILIATION.csv": {"source": "threadline-monitor docs/strategy/FEATURE_RECONCILIATION.csv", "commit": "d426b666", "use": "269-row benchmark, Goal D2.1 classification"},
    "GOAL_D2_SUPPLEMENTARY_REQUIREMENTS.csv": {"source": "threadline-monitor docs/product/GOAL_D2_SUPPLEMENTARY_REQUIREMENTS.csv", "commit": "d426b666", "use": "22 supplementary requirements"},
    "d3-acceptance-scenarios-v1.2.json": {"source": "Goal D3 Connected Ecosystem Implementation Pack v1.2", "commit": "n/a (pack file)", "use": "62 canonical D3 scenarios"}}
for n, v in INPUTS.items():
    p = os.path.join(HERE, "inputs", n)
    v.update({"sha256": sha(p), "bytes": os.path.getsize(p)})
json.dump({"note": "Read-only copies so the generators run anywhere. Replace only by re-exporting from the stated source, then rerun and re-verify.", "inputs": INPUTS},
          open(os.path.join(HERE, "inputs", "INPUTS.json"), "w", encoding="utf-8"), indent=2)

DESC = {
    "README.md": ("1.1", "Start here: contents, order of reading, how to verify"),
    "01-acceptance-plan-v1.1.md": ("1.1", "Product Acceptance Testing Plan, journey catalogue, pillar criteria, report acceptance, evidence checklist"),
    "02-reconciliation-report-v1.1.md": ("1.1", "Changes from v1.0 and remaining limitations"),
    "03-decision-register-v1.1.md": ("1.1", "Approved decisions E-01 to E-06 and the carried ecosystem decisions"),
    "04-codex-handover-v1.1.md": ("1.1", "Codex fixture, runner and reset tasks"),
    "05-ken-qa-guide-v1.1.md": ("1.1", "Independent QA execution guide for Ken"),
    "data/goal-e-synthetic-patients-v1.1.json": ("1.1", "Eight synthetic cases with expected results"),
    "data/goal-e-acceptance-scripts-v1.1.json": ("1.1", "47 acceptance scripts, technical and clinical components"),
    "data/goal-e-starting-states-v1.1.json": ("1.1", "21 reproducible starting states and the reset procedure"),
    "data/goal-e-traceability-matrix-v1.1.csv": ("1.1", "Traceability matrix with dependency classification"),
    "data/goal-e-decision-register-v1.1.json": ("1.1", "Machine-readable decision register"),
    "documents/mateo-school-note.pdf": ("1.0 (unchanged)", "Synthetic original document"),
    "documents/priya-paediatric-letter.pdf": ("1.0 (unchanged)", "Synthetic original document"),
    "documents/priya-school-report-2025.pdf": ("1.0 (unchanged)", "Synthetic original document"),
    "documents/FINGERPRINTS.sha256": ("1.1", "Verified SHA-256 of each document"),
    "generators/build_datasets.py": ("1.1", "Deterministic dataset and document generator"),
    "generators/build_scripts.py": ("1.1", "Scripts, states, register and traceability generator"),
    "generators/verify_pack.py": ("1.1", "Read-only verifier, with optional rebuild check"),
    "generators/build_pack.py": ("1.1", "Writes fingerprints, provenance, manifest and ZIP"),
    "generators/requirements.txt": ("1.1", "Python dependency pin"),
    "generators/inputs/INPUTS.json": ("1.1", "Provenance and hashes of bundled inputs"),
    "generators/inputs/FEATURE_RECONCILIATION.csv": ("Monitor d426b666", "Bundled read-only input"),
    "generators/inputs/GOAL_D2_SUPPLEMENTARY_REQUIREMENTS.csv": ("Monitor d426b666", "Bundled read-only input"),
    "generators/inputs/d3-acceptance-scenarios-v1.2.json": ("D3 v1.2", "Bundled read-only input")}
files = []
for rel, (ver, desc) in DESC.items():
    p = os.path.join(P, rel)
    assert os.path.exists(p), rel
    files.append({"path": rel, "version": ver, "bytes": os.path.getsize(p), "sha256": sha(p), "description": desc})
extra = sorted(os.path.relpath(os.path.join(r, n), P) for r, _, ns in os.walk(P) for n in ns
               if "__pycache__" not in r) 
extra = [e for e in extra if e not in DESC and e != "MANIFEST.json"]
assert not extra, extra
json.dump({"pack": "Threadline Goal E Product Acceptance and Synthetic Patient Journey Pack", "version": "1.1", "date": "2026-11-28",
           "status": "Prepared for activation after Goals D3 and D4. No test executed or passed.", "files": files},
          open(os.path.join(P, "MANIFEST.json"), "w", encoding="utf-8"), indent=2)
if a.zip:
    root = os.path.basename(P.rstrip("/"))
    with zipfile.ZipFile(a.zip, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in ["MANIFEST.json"] + [f["path"] for f in files]:
            zi = zipfile.ZipInfo(f"{root}/{rel}", date_time=(2026, 11, 28, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16
            z.writestr(zi, open(os.path.join(P, rel), "rb").read())
    print("zip", a.zip, os.path.getsize(a.zip))
print("manifest files", len(files))
