import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionMenu } from "../src/ui/action-menu";
import { Modal } from "../src/ui/modal";

describe("Action menu interactions", () => {
  it("lets keyboard users reach a portalled action and returns focus after Escape", () => {
    const select = vi.fn();
    render(<ActionMenu label="Add care record" alignToContainer actions={[{ label: "Observation", onSelect: select }]} />);
    const trigger = screen.getByRole("button", { name: "Add care record" });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Observation" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Add care record actions" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Observation" }));
    expect(select).toHaveBeenCalledOnce();
  });

  it("keeps a menu inside a dialog's focus boundary and closes only the menu on Escape", () => {
    const close = vi.fn();
    render(<Modal title="Care settings" onClose={close}><ActionMenu label="Plan actions" actions={[{ label: "Change stage", onSelect: vi.fn() }]} /></Modal>);
    const dialog = screen.getByRole("dialog", { name: "Care settings" });
    const trigger = within(dialog).getByRole("button", { name: "Plan actions" });
    fireEvent.click(trigger);
    expect(within(dialog).getByRole("group", { name: "Plan actions actions" })).toBeVisible();
    fireEvent.keyDown(trigger, { key: "Tab" });
    expect(within(dialog).getByRole("button", { name: "Change stage" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Care settings" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Plan actions actions" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
