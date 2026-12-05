import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CareWorkspace } from "../src/app/CareWorkspace";
import type { CareSection } from "../src/app/app-navigation";
import { initialDemoState } from "../src/data/fixtures";

const patientId = "checklist-child";
let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  const state = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId, givenName: "Synthetic child" }];
  hook = { state, user: { id: "checklist-clinician", role: "clinician", status: "approved" } };
});

function Care({ initialSection = "before" }: { initialSection?: CareSection }) {
  const [section, setSection] = useState<CareSection>(initialSection);
  return <CareWorkspace patientId={patientId} section={section} onNavigate={setSection} />;
}

describe("Recording checklist dialog", () => {
  it("opens the recovered checklist from Care setup and returns there without stacking dialogs", () => {
    render(<Care initialSection="setup" />);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: "View checklist" }));
    const dialog = screen.getByRole("dialog", { name: "Recording checklist" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(5);
    expect(within(dialog).getByRole("heading", { name: "Recording checklist" })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to care setup" }));
    const setup = screen.getByRole("dialog", { name: "Care setup" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(setup).getByRole("button", { name: "View checklist" })).toBeInTheDocument();
    fireEvent.click(within(setup).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Browse care records" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No care events recorded yet" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Care history" })).toHaveFocus();
  });

  it("protects unsaved records in the legacy checklist without a button in Care history", () => {
    const { container } = render(<Care />);
    expect(screen.queryByRole("button", { name: "View checklist" })).not.toBeInTheDocument();
    let dialog = screen.getByRole("dialog", { name: "Recording checklist" });
    expect(container.querySelector('[aria-label="Recording checklist"]')).toBeNull();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(5);
    expect(within(dialog).getByRole("heading", { name: "Recording checklist" })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Record physical health" }));
    dialog = screen.getByRole("dialog", { name: "Add physical health record" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.change(within(dialog).getByLabelText("Height (cm)"), { target: { value: "140" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to recording checklist" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText("Height (cm)")).toHaveValue(140);
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to recording checklist" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    dialog = screen.getByRole("dialog", { name: "Recording checklist" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Care history" })).toHaveFocus();
  });

  it("replaces the checklist with Care setup without stacking dialogs", () => {
    render(<Care />);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Recording checklist" })).getByRole("button", { name: "Open care setup" }));
    expect(screen.queryByRole("dialog", { name: "Recording checklist" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const setup = screen.getByRole("dialog", { name: "Care setup" });
    expect(within(setup).getByRole("button", { name: "Configure requirements" })).toBeInTheDocument();
    expect(within(setup).getByRole("heading", { name: "Care setup" })).toHaveFocus();
  });

  it("opens the legacy checklist URL in a dialog and returns to records on close", () => {
    const onNavigate = vi.fn();
    render(<CareWorkspace patientId={patientId} section="before" onNavigate={onNavigate} />);
    const dialog = screen.getByRole("dialog", { name: "Recording checklist" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith("records");
    expect(screen.getByRole("heading", { name: "Care history" })).toHaveFocus();
  });
});
