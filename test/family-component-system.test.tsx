import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button } from "../src/ui/button";
import { FamilyQuestionOption } from "../src/ui/family/question-option";
import { FamilyProgressBar, FamilyProgressRing } from "../src/ui/family/progress";
import { Modal } from "../src/ui/modal";
import { UiThemeProvider } from "../src/ui/ui-theme";
import { FamilyChoiceButton, FamilyDropzone, FamilyPictureAction } from "../src/ui/family";
import { NotebookPen } from "lucide-react";
import { createRef, useState } from "react";

it("prevents duplicate actions while loading even when disabled=false was supplied", () => {
  const click = vi.fn();
  render(<Button isLoading disabled={false} onClick={click}>Save note</Button>);
  const button = screen.getByRole("button", { name: "Save note" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  fireEvent.click(button);
  expect(click).not.toHaveBeenCalled();
});

it("keeps the response label accessible without adding the decorative marker to it", () => {
  const click = vi.fn();
  render(<FamilyQuestionOption selected marker="A" onClick={click}>Example response</FamilyQuestionOption>);
  const option = screen.getByRole("button", { name: "Example response" });
  expect(option).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(option);
  expect(click).toHaveBeenCalledOnce();
});

it("keeps unavailable or out-of-range visual progress valid", () => {
  render(<><FamilyProgressBar value={100} max={10} label="Recorded responses" /><FamilyProgressRing percent={NaN} label="Total unavailable" /></>);
  expect(screen.getByRole("progressbar", { name: "Recorded responses" })).toHaveAttribute("aria-valuenow", "10");
  expect(screen.getByRole("img", { name: "Total unavailable" }).querySelector(".family-progress-ring-value")).toHaveAttribute("stroke-dasharray", "0 100");
});

it("carries the family theme through a dialog portal while preserving protected dismissal", () => {
  const close = vi.fn();
  render(<UiThemeProvider value="family"><Modal title="Family note" dirty onClose={close}><input aria-label="Note" /></Modal></UiThemeProvider>);
  expect(screen.getByRole("dialog").closest(".family-ui-scope")).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  expect(screen.getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
  expect(close).not.toHaveBeenCalled();
});

it("opens the picture action without accidentally submitting an enclosing editing form", () => {
  const submit = vi.fn(event => event.preventDefault());
  const open = vi.fn();
  render(<form onSubmit={submit}><FamilyPictureAction icon={NotebookPen} label="Add a note" description="Record an everyday moment" onClick={open} /></form>);
  fireEvent.click(screen.getByRole("button", { name: "Add a note Record an everyday moment" }));
  expect(open).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
});

it("exposes the chosen connection while leaving unavailable choices unchanged", () => {
  function Choices() {
    const [chosen, setChosen] = useState("story");
    return <><FamilyChoiceButton selected={chosen === "story"} onClick={() => setChosen("story")}>Everyday updates</FamilyChoiceButton><FamilyChoiceButton selected={chosen === "reviews"} onClick={() => setChosen("reviews")}>Shared reviews</FamilyChoiceButton><FamilyChoiceButton selected={chosen === "unavailable"} onClick={() => setChosen("unavailable")} disabled>Unavailable</FamilyChoiceButton></>;
  }
  render(<Choices />);
  fireEvent.click(screen.getByRole("button", { name: "Shared reviews" }));
  expect(screen.getByRole("button", { name: "Shared reviews" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Everyday updates" })).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByRole("button", { name: "Unavailable" }));
  expect(screen.getByRole("button", { name: "Shared reviews" })).toHaveAttribute("aria-pressed", "true");
});

it("keeps the upload entry focusable after cancellation and prevents clicks while loading", () => {
  const ref = createRef<HTMLButtonElement>();
  const choose = vi.fn();
  const { rerender } = render(<FamilyDropzone ref={ref} onClick={choose}>Choose a document</FamilyDropzone>);
  ref.current?.focus();
  expect(screen.getByRole("button", { name: "Choose a document" })).toHaveFocus();
  rerender(<FamilyDropzone ref={ref} disabled onClick={choose}>Choose a document</FamilyDropzone>);
  fireEvent.click(screen.getByRole("button", { name: "Choose a document" }));
  expect(choose).not.toHaveBeenCalled();
});
