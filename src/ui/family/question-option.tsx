import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "../utils";

/** One readable response row with a stable selection indicator and native button semantics. */
export function FamilyQuestionOption({ selected, marker, children, className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; marker?: ReactNode }) {
  return <button type={type} data-ui="question-option" aria-pressed={selected} className={cn("family-question-option", className)} {...props}><span className="family-question-option-indicator" aria-hidden="true">{selected ? <Check className="family-question-option-check" /> : marker}</span><span className="family-question-option-copy">{children}</span></button>;
}
