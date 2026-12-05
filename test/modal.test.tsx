import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useId, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { beforeAppNavigation } from "../src/app/app-navigation";
import { Modal, ModalActions } from "../src/ui/modal";

afterEach(() => vi.restoreAllMocks());

function Example() {
  const [open, setOpen] = useState(false);
  const formId = useId();
  return <><button onClick={() => setOpen(true)}>Add information</button>{open ? <Modal title="Clinical information" onClose={() => setOpen(false)}><form id={formId} onSubmit={(event) => event.preventDefault()}><label>Title<input name="title" /></label><ModalActions><button type="submit" form={formId}>Save</button></ModalActions></form></Modal> : null}</>;
}

describe("Care editing modal", () => {
  it("keeps Cancel and submit in one footer with native validation and the original form's data", () => {
    const submit = vi.fn();
    render(<Modal title="Set a goal" onClose={vi.fn()}><form id="goal-editor" onSubmit={(event) => { event.preventDefault(); submit(new FormData(event.currentTarget).get("title")); }}><label>Goal<input name="title" required /></label><ModalActions><button type="submit" form="goal-editor">Save goal</button></ModalActions></form></Modal>);
    const dialog = screen.getByRole("dialog", { name: "Set a goal" });
    const footer = dialog.querySelector('[data-ui="modal-actions"]')!;
    expect(dialog.querySelectorAll('[data-ui="modal-actions"]')).toHaveLength(1);
    expect(within(footer as HTMLElement).getByRole("button", { name: "Cancel" })).toBeVisible();
    const save = within(footer as HTMLElement).getByRole("button", { name: "Save goal" }) as HTMLButtonElement;
    expect(save.form).toBe(document.getElementById("goal-editor"));
    expect(dialog.querySelector('[data-ui="modal-body"]')?.contains(save)).toBe(false);
    fireEvent.click(save);
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "Goal" }), { target: { value: "A synthetic family goal" } });
    fireEvent.click(save);
    expect(submit).toHaveBeenCalledExactlyOnceWith("A synthetic family goal");
  });

  it("uses protected footer cancellation and keeps the draft through Keep editing", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Add information" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Unsaved note" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const footer = screen.getByRole("dialog").querySelector('[data-ui="modal-actions"]') as HTMLElement;
    expect(within(footer).getByRole("button", { name: "Keep editing" })).toBeVisible();
    expect(within(footer).getByRole("button", { name: "Discard changes" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Unsaved note");
    expect(within(footer).getByRole("button", { name: "Save" })).toBeVisible();
  });

  it("locks every footer action while saving and keeps read-only dialogs on the same master", () => {
    const close = vi.fn();
    const view = render(<Modal title="Saving a note" busy onClose={close}><ModalActions><button>Save</button></ModalActions></Modal>);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
    view.rerender(<Modal title="Read-only details" dirty={false} onClose={close}><p>Original source details.</p></Modal>);
    expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledOnce();
  });
  it("focuses the first field, traps the last control and restores its trigger", () => {
    const { container } = render(<Example />);
    const trigger = screen.getByRole("button", { name: "Add information" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveFocus();
    expect(container.inert).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
    screen.getByRole("button", { name: "Save" }).focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(container.inert).not.toBe(true);
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("restores the page when navigation removes both nested dialogs together", () => {
    function NestedExample({ active }: { active: boolean }) {
      const [open, setOpen] = useState(false);
      const [estimateOpen, setEstimateOpen] = useState(false);
      return <>
        <button onClick={() => setOpen(true)}>Questionnaires</button>
        {active && open ? <>
          <Modal title="Questionnaires" onClose={() => setOpen(false)}>
            <button onClick={() => setEstimateOpen(true)}>View time estimate</button>
          </Modal>
          {estimateOpen ? <Modal title="Estimated completion time" onClose={() => setEstimateOpen(false)}><p>About 9 minutes</p></Modal> : null}
        </> : null}
      </>;
    }
    const view = render(<NestedExample active />);
    const trigger = screen.getByRole("button", { name: "Questionnaires" });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "View time estimate" }));
    expect(screen.getByRole("dialog", { name: "Estimated completion time" })).toBeInTheDocument();
    expect(view.container.inert).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    view.rerender(<NestedExample active={false} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(view.container.inert).not.toBe(true);
    expect(document.body.style.overflow).toBe("");
    expect(trigger).toHaveFocus();
  });

  it("keeps changed input mounted through discard confirmation", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Add information" }));
    const input = screen.getByRole("textbox", { name: "Title" });
    fireEvent.change(input, { target: { value: "A synthetic record" } });
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();
    expect(input).toHaveValue("A synthetic record");
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(input).toBeVisible();
    expect(input).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("blocks busy dismissal and navigation without inferring save success", () => {
    const close = vi.fn();
    const navigateAway = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const view = render(<Modal title="Edit record" onClose={close} onNavigateAway={navigateAway} busy dirty><input aria-label="Title" defaultValue="Pending synthetic draft" /></Modal>);
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    const busyNavigation = new Event(beforeAppNavigation, { cancelable: true });
    expect(window.dispatchEvent(busyNavigation)).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(navigateAway).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Pending synthetic draft");
    view.rerender(<Modal title="Edit record" onClose={close} onNavigateAway={navigateAway} dirty><input aria-label="Title" defaultValue="Pending synthetic draft" /></Modal>);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(navigateAway).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("Pending synthetic draft");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("dismisses accepted navigation through its own callback and preserves a cancelled dirty form", () => {
    const close = vi.fn();
    const navigateAway = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    function NavigationExample() {
      const [open, setOpen] = useState(true);
      return open ? <Modal title="Edit record" onClose={close} onNavigateAway={() => { navigateAway(); setOpen(false); }}><input aria-label="Title" /></Modal> : <p>Destination care view</p>;
    }
    render(<NavigationExample />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Unsaved synthetic observation" } });
    let allowed = true;
    act(() => { allowed = window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true })); });
    expect(allowed).toBe(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Unsaved synthetic observation");
    expect(navigateAway).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    act(() => { allowed = window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true })); });
    expect(allowed).toBe(true);
    expect(navigateAway).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Destination care view")).toBeInTheDocument();
  });

  it("closes a pristine modal on accepted navigation using the close fallback", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Add information" }));
    let allowed = false;
    act(() => { allowed = window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true })); });
    expect(allowed).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears internal dirty state only on an explicit reset", () => {
    const close = vi.fn();
    const view = render(<Modal title="Edit record" onClose={close} resetKey={0}><input aria-label="Title" /></Modal>);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Saved by the caller" } });
    view.rerender(<Modal title="Edit record" onClose={close} resetKey={1}><input aria-label="Title" /></Modal>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
  });

  it("guards back navigation and releases only the confirmed discard action", () => {
    const close = vi.fn();
    const confirm = vi.spyOn(window, "confirm");
    const back = vi.fn(() => window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true })));
    const view = render(<Modal title="Edit settings" onClose={close} backAction={{ label: "Back to care setup", onBack: back }}><input aria-label="Title" /></Modal>);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Unsaved synthetic setting" } });
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back to care setup" }));
    expect(close).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("Unsaved synthetic setting");
    fireEvent.click(screen.getByRole("button", { name: "Back to care setup" }));
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(back).toHaveReturnedWith(true);
    expect(close).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    view.rerender(<Modal title="Edit settings" onClose={close} busy backAction={{ label: "Back to care setup", onBack: back }}><input aria-label="Title" /></Modal>);
    expect(screen.getByRole("button", { name: "Back to care setup" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Back to care setup" }));
    expect(back).toHaveBeenCalledOnce();
  });
  it("retains caller-owned drafts on navigation while keeping explicit close protected", () => {
    const close = vi.fn();
    const navigate = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const view = render(<Modal title="Retained reply" dirty preserveDraftOnNavigate onClose={close} onNavigateAway={navigate}><textarea aria-label="Reply" defaultValue="Caller-owned draft" /></Modal>);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
    expect(navigate).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeVisible();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox")).toHaveValue("Caller-owned draft");
    view.rerender(<Modal title="Retained reply" dirty busy preserveDraftOnNavigate onClose={close} onNavigateAway={navigate}><textarea aria-label="Reply" defaultValue="Caller-owned draft" /></Modal>);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    expect(navigate).toHaveBeenCalledOnce();
  });

});
