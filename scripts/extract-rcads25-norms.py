#!/usr/bin/env python3
"""Extract UCLA RCADS-25 US norm tables into a restricted local JSON file.

The output contains licensed scoring values and must remain outside Git.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

import pdfplumber


GRADE_BANDS = ("3-4", "5-6", "7-8", "9-10", "11-12")


def parse_rows(text: str) -> dict[int, tuple[int, ...]]:
    rows: dict[int, tuple[int, ...]] = {}
    for line in text.splitlines():
        values = tuple(int(value) for value in re.findall(r"\b\d+\b", line))
        if len(values) not in (4, 6, 8) or values[0] != values[-1] or not 0 <= values[0] <= 75:
            continue
        rows[values[0]] = values
    return rows


def table_pair(first_page: str, second_page: str, grade_band: str) -> list[dict[str, object]]:
    rows = parse_rows(first_page) | parse_rows(second_page)
    if sorted(rows) != list(range(76)):
        missing = sorted(set(range(76)) - set(rows))
        raise ValueError(f"{grade_band} table is incomplete; missing rows {missing}")
    tables = {
        "boys": {"depression": [], "anxiety": [], "total": []},
        "girls": {"depression": [], "anxiety": [], "total": []},
    }
    for raw in range(76):
        values = rows[raw]
        if raw <= 30:
            _, boy_dep, boy_anx, boy_total, girl_dep, girl_anx, girl_total, _ = values
            tables["boys"]["depression"].append(boy_dep)
            tables["girls"]["depression"].append(girl_dep)
            tables["boys"]["anxiety"].append(boy_anx)
            tables["girls"]["anxiety"].append(girl_anx)
            tables["boys"]["total"].append(boy_total)
            tables["girls"]["total"].append(girl_total)
        elif raw <= 45:
            _, boy_anx, boy_total, girl_anx, girl_total, _ = values
            tables["boys"]["anxiety"].append(boy_anx)
            tables["girls"]["anxiety"].append(girl_anx)
            tables["boys"]["total"].append(boy_total)
            tables["girls"]["total"].append(girl_total)
        else:
            _, boy_total, girl_total, _ = values
            tables["boys"]["total"].append(boy_total)
            tables["girls"]["total"].append(girl_total)
    return [{"gradeBand": grade_band, "normGender": gender, **values} for gender, values in tables.items()]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    raw = args.pdf.read_bytes()
    with pdfplumber.open(args.pdf) as document:
        if len(document.pages) != 20:
            raise ValueError("Expected the 20-page combined RCADS-25 Youth and Caregiver table.")
        page_text = [page.extract_text() or "" for page in document.pages]
    forms: dict[str, list[dict[str, object]]] = {"youth": [], "caregiver": []}
    for form, offset in (("youth", 0), ("caregiver", 10)):
        for index, grade_band in enumerate(GRADE_BANDS):
            page = offset + index * 2
            forms[form].extend(table_pair(page_text[page], page_text[page + 1], grade_band))
    payload = {
        "referenceId": "ucla-rcads25-us-grade-gender-norms",
        "version": "2023-12-v1",
        "sourceSha256": hashlib.sha256(raw).hexdigest().upper(),
        "sourcePageCount": 20,
        "forms": forms,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(args.out), "sourceSha256": payload["sourceSha256"], "tableCount": sum(len(value) for value in forms.values())}))


if __name__ == "__main__":
    main()
