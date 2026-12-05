import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyDocumentLocker } from "../src/app/FamilyDocumentLocker";
import { addFamilyDocument, familyDocumentScopeKey, listFamilyDocuments, removeFamilyDocument, validateFamilyDocument, type FamilyLockerDocument } from "../src/domain/family-document-locker";

vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ user: { id: "family-one" }, state: { patients: [{ id: "anika", givenName: "Anika" }, { id: "alex", givenName: "Alex" }] } }) }));
vi.mock("../src/domain/family-document-locker", async importOriginal => ({
  ...await importOriginal<typeof import("../src/domain/family-document-locker")>(),
  listFamilyDocuments: vi.fn(), addFamilyDocument: vi.fn(), removeFamilyDocument: vi.fn(), getFamilyDocument: vi.fn(),
}));
function document(id: string, name: string, category: "report" | "school" = "report"): FamilyLockerDocument {
  return { id, name, category, userId: "family-one", patientId: "anika", addedAt: "2026-12-04T01:00:00Z", mimeType: "text/plain", size: 16, content: new Blob(["synthetic file"]) };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listFamilyDocuments).mockResolvedValue([]);
  vi.mocked(removeFamilyDocument).mockResolvedValue();
});
async function open() {
  await act(async () => { render(<FamilyDocumentLocker patientId="anika" />); });
}
function choose(file = new File(["synthetic school note"], "School note.txt", { type: "text/plain" })) {
  fireEvent.change(screen.getByLabelText("Choose a document"), { target: { files: [file] } });
  return file;
}

describe("Family Document Locker", () => {
  it("requires confirmation and saves the actual chosen file for the current account and child", async () => {
    vi.mocked(addFamilyDocument).mockResolvedValue(document("new", "School note.txt", "school"));
    await open();
    expect(screen.getByRole("heading", { name: "Document Locker", level: 1 })).toHaveFocus();
    const file = choose();
    expect(screen.getByRole("button", { name: "Add document" })).toBeDisabled();
    expect(addFamilyDocument).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Document type"), { target: { value: "school" } });
    fireEvent.click(screen.getByLabelText("I have the right to store this document."));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Add document" })); });
    expect(addFamilyDocument).toHaveBeenCalledExactlyOnceWith({ userId: "family-one", patientId: "anika" }, file, "school");
    expect(screen.getByRole("heading", { name: "School note.txt" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Anika's Document Locker");
  });

  it("filters the correct documents by both category and name, and resets the empty result", async () => {
    vi.mocked(listFamilyDocuments).mockResolvedValue([document("report", "Review summary.txt"), document("school", "School note.txt", "school")]);
    await open();
    fireEvent.click(screen.getByRole("button", { name: /^School$/ }));
    expect(screen.queryByRole("heading", { name: "Review summary.txt" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "School note.txt" })).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search documents" }), { target: { value: "not present" } });
    expect(screen.getByRole("heading", { name: "No documents match your search" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByRole("heading", { name: "Review summary.txt" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "School note.txt" })).toBeVisible();
  });

  it("supports cancelling removal and removes only the explicitly confirmed file identity", async () => {
    vi.mocked(listFamilyDocuments).mockResolvedValue([document("report", "Review summary.txt"), document("school", "School note.txt", "school")]);
    await open();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "School" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove School note.txt" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep document" }));
    expect(removeFamilyDocument).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "School note.txt" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Remove School note.txt" }));
    await act(async () => { fireEvent.click(within(screen.getByRole("group", { name: "Confirm removal of School note.txt" })).getByRole("button", { name: "Remove document" })); });
    expect(removeFamilyDocument).toHaveBeenCalledExactlyOnceWith({ userId: "family-one", patientId: "anika" }, "school");
    expect(screen.queryByRole("heading", { name: "School note.txt" })).not.toBeInTheDocument();
  });

  it("retains a failed upload for retry and reports the storage error", async () => {
    vi.mocked(addFamilyDocument).mockRejectedValue(new Error("Storage full. Keep your original copy."));
    await open(); choose();
    fireEvent.click(screen.getByLabelText("I have the right to store this document."));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Add document" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("Storage full");
    expect(screen.getByRole("button", { name: "Add document" })).toBeEnabled();
    expect(screen.queryByRole("heading", { name: "School note.txt" })).not.toBeInTheDocument();
  });

  it("does not write a rejected file or cancelled upload", async () => {
    await open();
    choose(new File(["synthetic"], "Unsupported.exe"));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a PDF");
    expect(screen.queryByRole("button", { name: "Add document" })).not.toBeInTheDocument();
    choose(); fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(addFamilyDocument).not.toHaveBeenCalled();
  });
});

describe("Document storage boundaries", () => {
  it("uses unambiguous account and child identities and refuses missing identity", () => {
    expect(familyDocumentScopeKey({ userId: "a:b", patientId: "c" })).not.toBe(familyDocumentScopeKey({ userId: "a", patientId: "b:c" }));
    expect(familyDocumentScopeKey({ userId: "family-one", patientId: "anika" })).not.toBe(familyDocumentScopeKey({ userId: "family-one", patientId: "alex" }));
    expect(familyDocumentScopeKey({ userId: "family-one", patientId: "anika" })).not.toBe(familyDocumentScopeKey({ userId: "family-two", patientId: "anika" }));
    expect(() => familyDocumentScopeKey({ userId: "", patientId: "anika" })).toThrow("Select a child");
  });
  it("rejects empty, unsupported and oversized uploads before storage", () => {
    expect(() => validateFamilyDocument({ name: "empty.pdf", size: 0 })).toThrow("empty");
    expect(() => validateFamilyDocument({ name: "large.pdf", size: 26 * 1024 * 1024 })).toThrow("25 MB");
    expect(() => validateFamilyDocument({ name: "file.exe", size: 40 })).toThrow("Choose a PDF");
    expect(() => validateFamilyDocument({ name: "NOTE.PDF", size: 40 })).not.toThrow();
  });
});
