import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { beforeAppNavigation } from "../src/app/app-navigation";

let hook: any;
let accountNumber = 0;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.patients = [state.patients[0], { ...state.patients[0], id: "second-child", givenName: "Alex" }];
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), id: `note-shortcut-account-${++accountNumber}`, status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) },
    recordObservation: vi.fn().mockResolvedValue(undefined), recordStrength: vi.fn().mockResolvedValue(undefined) };
  window.history.replaceState(null, "", "/#/family/second-child/resources");
});

async function renderApp() {
  await import("../src/app/FamilyHome");
  await act(async () => { render(<App />); });
}

describe("Family notebook shortcut", () => {
  it("opens the Home header note in one protected modal and restores focus after discard", async () => {
    window.history.replaceState(null, "", "/#/family/second-child/overview");
    await renderApp();
    const header = (await screen.findByRole("heading", { name: "Alex's Thread", level: 1 })).closest("[data-ui='page-header']")! as HTMLElement;
    const trigger = within(header).getByRole("button", { name: "Add a note" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    const note = within(dialog).getByLabelText("What did you notice?");
    expect(note).toHaveFocus();
    expect(trigger.isConnected).toBe(true);
    expect(screen.getAllByLabelText("What did you notice?")).toHaveLength(1);
    expect(window.location.hash).toBe("#/family/second-child/overview");
    fireEvent.change(note, { target: { value: "Alex enjoyed making something together" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(note).toHaveValue("Alex enjoyed making something together");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.recordObservation).not.toHaveBeenCalled();
  });

  it("locks a Home header note while saving and saves the selected child's record once", async () => {
    let finish!: () => void;
    hook.recordObservation.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    window.history.replaceState(null, "", "/#/family/second-child/overview");
    await renderApp();
    const header = (await screen.findByRole("heading", { name: "Alex's Thread", level: 1 })).closest("[data-ui='page-header']")! as HTMLElement;
    const trigger = within(header).getByRole("button", { name: "Add a note" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    const note = within(dialog).getByLabelText("What did you notice?");
    fireEvent.change(note, { target: { value: "Alex enjoyed a shared activity" } });
    fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value: "2026-12-03" } });
    fireEvent.submit(note.closest("form")!);
    fireEvent.submit(note.closest("form")!);
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(note).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    const navigation = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigation);
    expect(navigation.defaultPrevented).toBe(true);
    expect(hook.recordObservation).toHaveBeenCalledExactlyOnceWith({ patientId: "second-child", category: "everyday", observationDate: "2026-12-03", observation: "Alex enjoyed a shared activity", informant: "parent" });
    await act(async () => { finish(); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(window.location.hash).toBe("#/family/second-child/overview");
  });
  it("opens the strength add card with the right type and saves to the selected child", async () => {
    window.history.replaceState(null, "", "/#/family/second-child/understanding");
    await renderApp();
    const trigger = await screen.findByRole("button", { name: "Add a strength" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    expect(within(dialog).getByLabelText("Type")).toHaveValue("strength");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    const note = screen.getByLabelText("What did you notice?");
    expect(screen.getByLabelText("Type")).toHaveValue("strength");
    fireEvent.change(note, { target: { value: "Alex shared a favourite song" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-03" } });
    await act(async () => { fireEvent.submit(note.closest("form")!); });
    expect(hook.recordStrength).toHaveBeenCalledExactlyOnceWith({ patientId: "second-child", category: "strength", reflection: "Alex shared a favourite song", observedOn: "2026-12-03", informant: "parent" });
    expect(hook.recordObservation).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps an existing observation draft when opening the strength add card", async () => {
    window.history.replaceState(null, "", "/#/family/second-child/reviews");
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "Keep this unfinished observation" } });
    fireEvent.click(within(screen.getByRole("navigation", { name: "Family views" })).getByRole("link", { name: "Your story" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add a strength" }));
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    expect(within(dialog).getByLabelText("What did you notice?")).toHaveValue("Keep this unfinished observation");
    expect(within(dialog).getByLabelText("Type")).toHaveValue("observation");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
  });

  it.each([
    ["#/family/second-child/resources", "Resources"],
    ["#/settings?child=second-child", "Settings"],
  ])("opens the selected child's note modal from %s without navigating", async (address, heading) => {
    window.history.replaceState(null, "", `/${address}`);
    await renderApp();
    expect(await screen.findByRole("heading", { name: heading, level: 1 })).toBeVisible();
    const trigger = screen.getByRole("button", { name: "Add to the picture" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    expect(within(dialog).getByLabelText("What did you notice?")).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Add to Alex's Thread" })).toBeVisible();
    expect(screen.getAllByLabelText("What did you notice?")).toHaveLength(1);
    expect(window.location.hash).toBe(address);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(window.location.hash).toBe(address);
  });

  it("moves an existing inline draft into one protected modal and returns focus after explicit discard", async () => {
    window.history.replaceState(null, "", "/#/family/second-child/reviews");
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "Keep Alex's existing family note" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "strength" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-02" } });
    const trigger = screen.getByRole("button", { name: "Add to the picture" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    const note = within(dialog).getByLabelText("What did you notice?");
    expect(note).toHaveValue("Keep Alex's existing family note");
    expect(within(dialog).getByLabelText("Type")).toHaveValue("strength");
    expect(within(dialog).getByLabelText("Date")).toHaveValue("2026-12-02");
    expect(screen.getAllByLabelText("What did you notice?")).toHaveLength(1);
    expect(window.location.hash).toBe("#/family/second-child/reviews");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(note).toHaveValue("Keep Alex's existing family note");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("What did you notice?")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.recordObservation).not.toHaveBeenCalled();
    expect(hook.recordStrength).not.toHaveBeenCalled();
  });

  it("locks the modal while saving and records only the selected child's observation once", async () => {
    let finish!: () => void;
    hook.recordObservation.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    await renderApp();
    const trigger = screen.getByRole("button", { name: "Add to the picture" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    const note = within(dialog).getByLabelText("What did you notice?");
    fireEvent.change(note, { target: { value: "Alex enjoyed the morning walk" } });
    fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value: "2026-12-03" } });
    fireEvent.submit(note.closest("form")!);
    fireEvent.submit(note.closest("form")!);
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(trigger).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    const navigation = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigation);
    expect(navigation.defaultPrevented).toBe(true);
    expect(hook.recordObservation).toHaveBeenCalledExactlyOnceWith({ patientId: "second-child", category: "everyday", observationDate: "2026-12-03", observation: "Alex enjoyed the morning walk", informant: "parent" });
    await act(async () => { finish(); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toBeEnabled();
    expect(trigger).toHaveFocus();
    expect(window.location.hash).toBe("#/family/second-child/resources");
  });

  it("blocks the notebook while an inline note is saving", async () => {
    let finish!: () => void;
    hook.recordObservation.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    window.history.replaceState(null, "", "/#/family/second-child/reviews");
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
    const note = screen.getByLabelText("What did you notice?");
    fireEvent.change(note, { target: { value: "Keep the current save with Alex" } });
    fireEvent.submit(note.closest("form")!);
    const trigger = screen.getByRole("button", { name: "Add to the picture" });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(note).toBeDisabled();
    expect(screen.getAllByLabelText("What did you notice?")).toHaveLength(1);
    await act(async () => { finish(); });
    expect(trigger).toBeEnabled();
    expect(hook.recordObservation).toHaveBeenCalledOnce();
  });

  it("opens a separate note for the newly selected child", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Add to the picture" }));
    let dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    fireEvent.change(within(dialog).getByLabelText("What did you notice?"), { target: { value: "Alex's unsaved note" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Switch child profile" }), { target: { value: "patient-priya" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the picture" }));
    dialog = screen.getByRole("dialog", { name: "Add to the picture" });
    expect(within(dialog).getByLabelText("What did you notice?")).toHaveValue("");
    expect(within(dialog).getByRole("button", { name: "Add to Priya's Thread" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  });
});
