import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { Patients } from "../src/app/Patients";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = {
    state,
    user: { ...state.users[0], status: "approved" },
    store: { accessiblePatients: () => state.patients },
    addPatient: vi.fn().mockResolvedValue("new-synthetic-patient"),
  };
});

function open() {
  render(<Patients onOpenPatient={vi.fn()} />);
  const trigger = screen.getByRole("button", { name: "Add client" });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole("dialog", { name: "Add client" }) };
}

function fill(dialog: HTMLElement, name = "Mira", age = "10") {
  fireEvent.change(within(dialog).getByRole("textbox", { name: "First name" }), { target: { value: name } });
  fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Age" }), { target: { value: age } });
}

describe("Add client master modal", () => {
  it("opens the form in a modal and restores the trigger when cancelled without changes", () => {
    const { trigger, dialog } = open();
    expect(within(dialog).getByRole("textbox", { name: "First name" })).toHaveFocus();
    expect(within(dialog).getByRole("textbox", { name: "First name" })).toBeRequired();
    expect(within(dialog).getByRole("spinbutton", { name: "Age" })).toBeRequired();
    expect(within(dialog).getByRole("spinbutton", { name: "Age" })).toHaveValue(null);
    expect(within(dialog).getByText(/labelled synthetic record and a lead-clinician relationship/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.addPatient).not.toHaveBeenCalled();
  });

  it("requires explicit discard, preserves entries when continuing, and starts a new form after closing", () => {
    const { trigger, dialog } = open();
    fill(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByRole("textbox", { name: "First name" })).toHaveValue("Mira");
    expect(within(dialog).getByRole("spinbutton", { name: "Age" })).toHaveValue(10);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    const reopened = screen.getByRole("dialog", { name: "Add client" });
    expect(within(reopened).getByRole("textbox", { name: "First name" })).toHaveValue("");
    expect(within(reopened).getByRole("spinbutton", { name: "Age" })).toHaveValue(null);
    expect(hook.addPatient).not.toHaveBeenCalled();
  });

  it("waits for one acknowledged save, disables editing and dismissal, and stays open until Done", async () => {
    let resolve!: (id: string) => void;
    hook.addPatient.mockImplementation(() => new Promise<string>((resolveSave) => { resolve = resolveSave; }));
    const { trigger, dialog } = open();
    fill(dialog, "  Mira  ");
    const form = within(dialog).getByRole("textbox", { name: "First name" }).closest("form")!;
    fireEvent.click(within(dialog).getByRole("button", { name: "Add client" }));
    fireEvent.submit(form);
    expect(hook.addPatient).toHaveBeenCalledExactlyOnceWith({ givenName: "Mira", age: 10, mode: "clinician_connected" });
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("textbox", { name: "First name" })).toBeDisabled();
    expect(within(dialog).getByRole("spinbutton", { name: "Age" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Adding client..." })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(dialog).queryByText("Discard your unsaved changes?")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    await act(async () => resolve("new-synthetic-patient"));
    const status = within(dialog).getByRole("status");
    expect(status).toHaveTextContent("Mira has been added to your client list.");
    expect(status).toHaveFocus();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("retains entries and reports an unconfirmed save before allowing a retry", async () => {
    hook.addPatient.mockRejectedValueOnce(new Error("Synthetic service unavailable"));
    const { dialog } = open();
    fill(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add client" }));
    const error = await within(dialog).findByRole("alert");
    expect(error).toHaveTextContent("We could not confirm that the client was added.");
    expect(error).toHaveTextContent("Synthetic service unavailable");
    expect(within(dialog).getByRole("textbox", { name: "First name" })).toHaveValue("Mira");
    expect(within(dialog).getByRole("spinbutton", { name: "Age" })).toHaveValue(10);
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add client" }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent("Mira has been added"));
    expect(hook.addPatient).toHaveBeenCalledTimes(2);
  });

  it.each(["0", "18", "1.5", ""])("rejects invalid age %j without creating a patient", (age) => {
    const { dialog } = open();
    fill(dialog, "Mira", age);
    fireEvent.submit(within(dialog).getByRole("textbox", { name: "First name" }).closest("form")!);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter a whole-number age from 1 to 17.");
    expect(hook.addPatient).not.toHaveBeenCalled();
  });

  it("rejects a whitespace-only first name without creating a patient", () => {
    const { dialog } = open();
    fill(dialog, "   ");
    fireEvent.submit(within(dialog).getByRole("textbox", { name: "First name" }).closest("form")!);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter a first name.");
    expect(hook.addPatient).not.toHaveBeenCalled();
  });
});
