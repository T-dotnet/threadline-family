import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SectionNavigation } from "../src/ui/section-navigation";
import { FeedbackNotice, SaveFeedback } from "../src/ui/save-feedback";
import { formatMeasurementValue } from "../src/domain/presentation";
import { homeLocation, locationHref, readLocation } from "../src/app/app-navigation";

const items = [{ value: "results", label: "Results", href: "#/results" }, { value: "requests", label: "Questionnaires", href: "#/requests" }];

describe("Clinician consolidation contracts", () => {
  it("keeps tabs, their panel and keyboard focus in sync", () => {
    function Tabs() {
      const [value, setValue] = useState("results");
      return <><SectionNavigation id="evidence" panelId="panel" label="Evidence views" mode="tabs" items={items} value={value} onChange={setValue} /><div id="panel" role="tabpanel" aria-labelledby={`evidence-${value}`}>{value}</div></>;
    }
    render(<Tabs />);
    const first = screen.getByRole("tab", { name: "Results" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    const second = screen.getByRole("tab", { name: "Questionnaires" });
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute("aria-selected", "true");
    expect(second).toHaveAttribute("aria-controls", "panel");
    expect(first).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel", { name: "Questionnaires" })).toHaveTextContent("requests");
    fireEvent.keyDown(second, { key: "Home" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "End" });
    expect(second).toHaveFocus();
  });

  it("keeps modified destination clicks native and identifies the current step", () => {
    const change = vi.fn();
    const view = render(<SectionNavigation label="Record section" items={items} value="results" onChange={change} />);
    expect(screen.getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("link", { name: "Questionnaires" }), { ctrlKey: true });
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Questionnaires" }));
    expect(change).toHaveBeenCalledWith("requests");
    view.rerender(<SectionNavigation label="Review section" mode="steps" compactAt="lg" items={items} value="requests" onChange={change} />);
    expect(screen.getByRole("button", { name: "Questionnaires" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: "Results" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("combobox", { name: "Review section" })).toHaveValue("requests");
    fireEvent.change(screen.getByRole("combobox", { name: "Review section" }), { target: { value: "results" } });
    expect(change).toHaveBeenLastCalledWith("results");
  });

  it("announces errors separately and avoids a duplicate-write retry for unconfirmed saves", () => {
    const retry = vi.fn();
    const view = render(<FeedbackNotice tone="success">Saved.</FeedbackNotice>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    view.rerender(<FeedbackNotice tone="error">Unable to save.</FeedbackNotice>);
    expect(screen.getByRole("alert")).toHaveTextContent("Unable to save.");
    view.rerender(<SaveFeedback state="unconfirmed" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your input is still here");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(retry).not.toHaveBeenCalled();
  });

  it("round-trips Settings destinations and retains existing explanation deep links", () => {
    for (const target of [
      { ...homeLocation, page: "settings" as const, settingsSection: "evidence" as const },
      { ...homeLocation, page: "settings" as const, settingsSection: "legal" as const, policyKey: "privacy" },
    ]) {
      const restored = readLocation(locationHref(target));
      expect(restored.settingsSection).toBe(target.settingsSection);
      if ("policyKey" in target) expect(restored.policyKey).toBe(target.policyKey);
    }
    expect(readLocation("#/settings?explanation=source-guide")).toMatchObject({ settingsSection: "evidence", explanationKey: "source-guide" });
    expect(locationHref({ ...homeLocation, page: "settings" })).toBe("#/settings");
  });

  it("uses the same score display without adding precision or dropping zero", () => {
    expect([0, 1, -1.5, 1.256].map(formatMeasurementValue)).toEqual(["0", "1", "-1.5", "1.26"]);
  });
});
