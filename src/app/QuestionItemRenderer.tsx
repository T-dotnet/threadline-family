import { Check } from "lucide-react";
import type { InstrumentDefinition, MeasurementResponse, ResponseValue } from "../domain/instrument";
import { Input, Textarea, Select, Checkbox } from "../ui/input";
import { cn } from "../ui/utils";
import { useUiTheme } from "../ui/ui-theme";
import { FamilyQuestionOption } from "../ui/family/question-option";

type Item = InstrumentDefinition["items"][number];

export function QuestionItemRenderer({ item, response, promptPrefix, readOnly = false, onAnswer }: {
  item: Item;
  response?: MeasurementResponse;
  promptPrefix?: string;
  readOnly?: boolean;
  onAnswer?(value: ResponseValue): void;
}) {
  const family = useUiTheme() === "family";
  const prompt = promptPrefix ? `${promptPrefix} ${item.prompt}` : item.prompt;
  const structuredValues = response?.rawValue && !Array.isArray(response.rawValue) && typeof response.rawValue === "object" ? response.rawValue : {};
  return <fieldset disabled={readOnly}>
    <legend className="max-w-3xl font-serif text-2xl leading-snug text-heading">{prompt}</legend>
    {item.responseType === "single_choice" ? <div className={cn("mt-5", family ? "family-question-options" : "grid gap-2 sm:grid-cols-2 lg:grid-cols-4")}>{item.options?.map((option) => {
      const selected = response?.state === "answered" && response.rawValue === option.value;
      if (family) return <FamilyQuestionOption key={option.key} selected={selected} disabled={readOnly} onClick={() => onAnswer?.(option.value)}>{option.label}</FamilyQuestionOption>;
      return <button key={option.key} type="button" aria-pressed={selected} disabled={readOnly} onClick={() => onAnswer?.(option.value)} className={cn("min-h-14 rounded-xl border p-3 text-left text-sm font-semibold transition-colors", selected ? "border-primary bg-primary-light text-heading" : "border-divider bg-surface", !readOnly && "hover:border-primary")}><span className="flex items-center justify-between gap-2">{option.label}{selected ? <Check className="h-4 w-4 text-primary" /> : null}</span></button>;
    })}</div> : null}
    {item.responseType === "multiple_choice" ? <div className="mt-5 grid gap-2 sm:grid-cols-2">{item.options?.map((option) => {
      const values = Array.isArray(response?.rawValue) ? response.rawValue : [];
      const selected = values.includes(option.value);
      return <label key={option.key} className="flex min-h-12 items-center gap-3 rounded-xl border border-divider p-3"><Checkbox  checked={selected} readOnly={readOnly} onChange={() => onAnswer?.(selected ? values.filter((value) => value !== option.value) : [...values, option.value])} />{option.label}</label>;
    })}</div> : null}
    {item.responseType === "number" ? <Input className="mt-5 max-w-xs" type="number" min={item.validation?.min} max={item.validation?.max} value={typeof response?.rawValue === "number" ? response.rawValue : ""} readOnly={readOnly} onChange={(event) => onAnswer?.(event.target.value === "" ? null : Number(event.target.value))} /> : null}
    {item.responseType === "boolean" ? <div className="mt-5 flex gap-2">{[true, false].map((value) => <button key={String(value)} type="button" aria-pressed={response?.rawValue === value} disabled={readOnly} onClick={() => onAnswer?.(value)} className={cn("min-h-11 rounded-xl border px-5 font-semibold", response?.rawValue === value ? "border-primary bg-primary-light" : "border-divider")}>{value ? "Yes" : "No"}</button>)}</div> : null}
    {item.responseType === "text" ? <Textarea className="mt-5" maxLength={item.validation?.maxLength} value={typeof response?.rawValue === "string" ? response.rawValue : ""} readOnly={readOnly} onChange={(event) => onAnswer?.(event.target.value)} /> : null}
    {item.responseType === "structured" ? <div className="mt-5 grid gap-4 sm:grid-cols-2">{item.fields?.map((field) => <label key={field.key} className="text-sm font-semibold text-heading">{field.label}{field.unit ? ` (${field.unit})` : ""}{field.type === "boolean" ? <Select className="mt-2" disabled={readOnly} value={structuredValues[field.key] === true ? "true" : structuredValues[field.key] === false ? "false" : ""} onChange={(event) => onAnswer?.({ ...structuredValues, [field.key]: event.target.value === "" ? null : event.target.value === "true" })}><option value="">Select</option><option value="true">Yes</option><option value="false">No</option></Select> : <Input className="mt-2" type={field.type === "number" ? "number" : "text"} readOnly={readOnly} value={structuredValues[field.key] == null ? "" : String(structuredValues[field.key])} onChange={(event) => onAnswer?.({ ...structuredValues, [field.key]: field.type === "number" ? (event.target.value === "" ? null : Number(event.target.value)) : event.target.value })} />}</label>)}</div> : null}
  </fieldset>;
}
