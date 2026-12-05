import { useId } from "react";
import { displayDate } from "../domain/longitudinal";
import { currentTreatmentSummary, sentenceLabel } from "../domain/story";
import { duePhysicalChecks } from "../domain/thread-chapters";
import { Button } from "../ui/button";
import { RecordHeading, RecordMetadata } from "../ui/record-timeline";
import { DividerList, SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";
import type { CareSection } from "./app-navigation";

export type OverviewRecordKind = "medication" | "tolerability" | "physical";

export function OverviewCareRecords({ patientId, onOpenCare, onRecord }: {
  patientId: string; onOpenCare(section: CareSection): void; onRecord(kind: OverviewRecordKind): void;
}) {
  const { state } = useDemo();
  const careHeadingId = useId();
  const physical = duePhysicalChecks(state, patientId)[0];
  const latestPhysical = state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active").sort((a, b) => b.observedOn.localeCompare(a.observedOn))[0];
  const latestSideEffect = state.tolerabilityObservations.filter((item) => item.patientId === patientId).sort((a, b) => b.observedOn.localeCompare(a.observedOn))[0];
  const medicationEvents = state.medicationEvents.filter((item) => item.patientId === patientId).sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
  const treatment = medicationEvents.length ? currentTreatmentSummary(state, patientId) : "No medication history recorded";
  const sideEffectResponse = latestSideEffect && ((latestSideEffect.responseState ?? "answered") !== "answered" ? sentenceLabel(latestSideEffect.responseState!) : latestSideEffect.severity === "none" ? "None reported" : latestSideEffect.severity === "not_known" ? "Severity not known" : sentenceLabel(latestSideEffect.severity));
  const sideEffectSummary = latestSideEffect ? `${latestSideEffect.symptom}: ${sideEffectResponse}` : "No side-effect report recorded";
  const physicalSummary = latestPhysical
    ? [
      latestPhysical.heightCm != null ? `${latestPhysical.heightCm} cm` : "",
      latestPhysical.weightKg != null ? `${latestPhysical.weightKg} kg` : "",
      latestPhysical.systolicBp != null && latestPhysical.diastolicBp != null ? `${latestPhysical.systolicBp}/${latestPhysical.diastolicBp} mmHg` : "",
      latestPhysical.heartRate != null ? `${latestPhysical.heartRate} bpm` : "",
    ].filter(Boolean).join(" · ") || "Measurement details not recorded"
    : "No physical measurements recorded";

  return <section aria-labelledby={careHeadingId} className="min-w-0 border-t border-divider pt-6">
    <SectionHeading id={careHeadingId}>Care records</SectionHeading>
    <DividerList className="mt-2">
        <CareRecordSummary label="Medication" value={treatment} detail={medicationEvents[0] ? `Last event ${displayDate(medicationEvents[0].occurredOn)}` : undefined} action={medicationEvents.length ? "View medication" : "Record medication"} onOpen={() => medicationEvents.length ? onOpenCare("treatment") : onRecord("medication")} />
        <CareRecordSummary label="Side effects" value={sideEffectSummary} detail={latestSideEffect ? `Reported ${displayDate(latestSideEffect.observedOn)} · ${sentenceLabel(latestSideEffect.informant)}` : undefined} action={latestSideEffect ? "View side effects" : "Record side effects"} onOpen={() => latestSideEffect ? onOpenCare("tolerability") : onRecord("tolerability")} />
        <CareRecordSummary label="Physical health" value={physicalSummary} detail={[latestPhysical ? `Recorded ${displayDate(latestPhysical.observedOn)}` : "", physical ? `${physical.label} due ${displayDate(physical.dueOn)}` : ""].filter(Boolean).join(" · ") || undefined} action={latestPhysical ? "View physical health" : "Record measurements"} onOpen={() => latestPhysical ? onOpenCare("physical") : onRecord("physical")} />
    </DividerList>
  </section>;
}

function CareRecordSummary({ label, value, detail, action, onOpen }: { label: string; value: string; detail?: string; action: string; onOpen(): void }) {
  return <article aria-label={label} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-5">
    <div className="min-w-0 flex-1"><RecordHeading>{label}</RecordHeading><p className="mt-2 max-w-prose break-words text-sm leading-[1.7] text-text-primary">{value}</p>{detail ? <RecordMetadata className="mt-2">{detail}</RecordMetadata> : null}</div>
    <Button variant="secondary" onClick={onOpen}>{action}</Button>
  </article>;
}
