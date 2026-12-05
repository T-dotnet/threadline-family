import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LabelValue, LabelValueList } from "../src/ui/label-value";
import { Badge } from "../src/ui/badge";
import { Button } from "../src/ui/button";

const fixtures: string[] = [];
afterEach(() => { for (const path of fixtures.splice(0)) rmSync(path, { recursive: true, force: true }); });

describe("shared master contracts", () => {
  it("keeps formatted data, provenance and actions in a valid definition list", () => {
    render(<LabelValueList><LabelValue label="Source" detail={<time dateTime="2026-12-01">1 Dec 2026</time>} actions={<Button>View source</Button>}><div>Synthetic submission <Badge tone="info">Imported</Badge></div></LabelValue><LabelValue label="Score" variant="metric">0</LabelValue></LabelValueList>);
    const term = screen.getByText("Source", { selector: "dt" });
    expect(term.parentElement?.parentElement?.tagName).toBe("DL");
    const definition = term.nextElementSibling;
    expect(definition?.tagName).toBe("DD");
    expect(definition).toContainElement(screen.getByRole("button", { name: "View source" }));
    expect(screen.getByText("0")).toBeVisible();
    expect(document.querySelector("dd p div")).toBeNull();
  });

  function audit(app: string, story = "export const Example = { render: () => <RecordHeading>Example</RecordHeading> };") {
    const root = mkdtempSync(resolve(tmpdir(), "threadline-master-contract-")); fixtures.push(root);
    for (const folder of ["src/ui", "src/app", "src/stories", "preview/ux"]) mkdirSync(resolve(root, folder), { recursive: true });
    writeFileSync(resolve(root, "src/ui/record-timeline.tsx"), "export function RecordHeading() { return null; }");
    writeFileSync(resolve(root, "src/ui/theme.css"), "@theme { --color-primary: #108560; --color-heading: #0b4636; }");
    writeFileSync(resolve(root, "src/styles.css"), "");
    writeFileSync(resolve(root, "src/app/Example.tsx"), app);
    writeFileSync(resolve(root, "src/stories/Example.stories.tsx"), 'import { RecordHeading } from "../ui/record-timeline";\n' + story);
    const result = spawnSync(process.execPath, [resolve("scripts/check-ui-consistency.mjs"), "--root", root, "--json"], { encoding: "utf8" });
    if (!result.stdout) throw new Error(result.stderr);
    return { status: result.status, findings: JSON.parse(result.stdout).findings as { rule: string }[] };
  }

  it("accepts named variants, valid semantic colours and structural border utilities", () => {
    const result = audit('export function Example(){return <section className="border-t border-primary"><RecordHeading variant="domain">Example</RecordHeading></section>}');
    expect(result.status).toBe(0);
    expect(result.findings).toEqual([]);
  });

  it("rejects the label, typography, spacing and token drift found in the audit", () => {
    const result = audit('export function Example(){return <div className="bg-missing"><RecordHeading className="text-2xl font-serif">Example</RecordHeading><SectionHeader className="pb-5"/><dl><dt>Source</dt><dd>Example</dd></dl><div style={{color:"#123456"}}/></div>}');
    expect(result.status).toBe(1);
    expect(new Set(result.findings.map((finding) => finding.rule))).toEqual(new Set(["undefined-colour", "master-type", "master-spacing", "master-data", "hardcoded-colour"]));
  });

  it("does not count an unused import as a rendered component example", () => {
    const result = audit("export function Example(){return null;}", "export const Example = { render: () => <div>Unrelated</div> };");
    expect(result.findings.some((finding) => finding.rule === "story-coverage")).toBe(true);
  });
});
