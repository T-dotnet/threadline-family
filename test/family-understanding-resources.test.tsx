import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyUnderstandingResources } from "../src/app/FamilyUnderstandingResources";
import type { ClinicalResource, ResourceShare } from "../src/domain/model";

let hook: { state: typeof initialDemoState };
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function resource(id: string): ClinicalResource {
  return { id, key: id, version: 2, title: `Resource ${id}`, description: `Description ${id}`, audience: ["family"], authoritativeSource: "Original source", authoritativeUrl: "https://example.com", applicability: "General information", sharingPermission: "link_only", evidenceReferenceIds: [], reviewStatus: "in_review", reviewDueOn: null, provisional: true, isActive: true };
}

function share(resourceId: string, additions: Partial<ResourceShare> = {}): ResourceShare {
  return { id: `share-${resourceId}`, patientId: "patient-priya", resourceId, sharedBy: "clinician", note: "", status: "shared", sharedAt: "2026-12-02T00:00:00Z", withdrawnAt: null, completedAt: null, completedBy: null, ...additions };
}

beforeEach(() => { hook = { state: structuredClone(initialDemoState) }; });

describe("Understanding shared resources", () => {
  it("keeps resources scoped to the selected child's current shares and preserves review metadata", () => {
    hook.state.clinicalResources = ["current", "withdrawn", "withdrawn-date", "private", "other-child"].map(resource);
    hook.state.resourceShares = [share("current"), share("withdrawn", { status: "withdrawn" }), share("withdrawn-date", { withdrawnAt: "2026-12-03T00:00:00Z" }), share("other-child", { patientId: "another-child" })];
    const open = vi.fn();
    render(<FamilyUnderstandingResources patientId="patient-priya" onOpenResources={open} />);
    expect(screen.getByRole("heading", { name: "Resource current" })).toBeVisible();
    expect(screen.getByText("Description current")).toBeVisible();
    expect(screen.getByText(/Content review: in review · Version 2 · Provisional/)).toBeVisible();
    for (const id of ["withdrawn", "withdrawn-date", "private", "other-child"]) expect(screen.queryByRole("heading", { name: `Resource ${id}` })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open Resource current in resources" }));
    expect(open).toHaveBeenCalledOnce();
  });

  it("provides an honest empty state with the resources action when none have been shared", () => {
    hook.state.clinicalResources = [resource("private")];
    hook.state.resourceShares = [];
    const open = vi.fn();
    render(<FamilyUnderstandingResources patientId="patient-priya" onOpenResources={open} />);
    expect(screen.getByRole("heading", { name: "No resources shared yet." })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Resource private" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See all resources" }));
    expect(open).toHaveBeenCalledOnce();
  });
});
