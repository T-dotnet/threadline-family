import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import { FeedbackNotice } from "../ui/save-feedback";
import { beforeAppNavigation } from "./app-navigation";
import { useDemo } from "./use-demo";

type BaselineType = "historical_reference" | "treatment_baseline";
type BaselineSource = { resultId?: string; measurementImportId?: string };

export type MeasurementBaselineActionsProps = {
  patientId: string;
  source: BaselineSource;
  className?: string;
  onBusyChange?(busy: boolean): void;
};

/** Keep baseline decisions attached to the exact imported or collected record. */
export function MeasurementBaselineActions(props: MeasurementBaselineActionsProps) {
  const { user } = useDemo();
  const resultId = props.source.resultId?.trim();
  const importId = props.source.measurementImportId?.trim();
  if (user?.role !== "clinician" || !props.patientId || Boolean(resultId) === Boolean(importId)) return null;

  return <BaselineConfirmation key={`${props.patientId}:${resultId ? "result" : "import"}:${resultId ?? importId}:${user.id}`} {...props} />;
}

function BaselineConfirmation({ patientId, source, className = "mt-3", onBusyChange }: MeasurementBaselineActionsProps) {
  const demo = useDemo();
  const busy = useRef(false);
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  const [pending, setPending] = useState<BaselineType | null>(null);
  const [confirmed, setConfirmed] = useState<BaselineType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const confirmedRef = useRef(false);
  const imported = Boolean(source.measurementImportId);

  useEffect(() => {
    const navigating = (event: Event) => { if (busy.current) event.preventDefault(); };
    const leaving = (event: BeforeUnloadEvent) => {
      if (busy.current) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener(beforeAppNavigation, navigating);
      window.removeEventListener("beforeunload", leaving);
      if (busy.current) busyCallback.current?.(false);
    };
  }, []);

  async function confirm(type: BaselineType) {
    if (busy.current || confirmedRef.current) return;
    busy.current = true;
    setPending(type); setError(null); busyCallback.current?.(true);
    try {
      await demo.confirmMeasurementBaseline(patientId, source, type, type === "historical_reference" ? "Confirmed historical reference" : "Clinician-confirmed treatment baseline");
      confirmedRef.current = true;
      setConfirmed(type);
    } catch (cause) {
      const detail = cause instanceof Error ? ` ${cause.message}` : "";
      setError(`We could not confirm this baseline. Check the refreshed record before trying again.${detail}`);
    } finally {
      busy.current = false;
      setPending(null); busyCallback.current?.(false);
    }
  }

  return <div className={className}>
    {!confirmed ? <div className="flex flex-wrap gap-2">
      {imported ? <Button variant="secondary" disabled={Boolean(pending)} onClick={() => void confirm("historical_reference")}>{pending === "historical_reference" ? "Confirming historical reference..." : "Mark historical reference"}</Button> : null}
      <Button variant="secondary" disabled={Boolean(pending)} onClick={() => void confirm("treatment_baseline")}>{pending === "treatment_baseline" ? "Confirming treatment baseline..." : "Establish treatment baseline"}</Button>
    </div> : null}
    {pending ? <FeedbackNotice tone="info">Confirming the baseline for this source record...</FeedbackNotice> : null}
    {confirmed ? <FeedbackNotice tone="success">{confirmed === "historical_reference" ? "Historical reference confirmed." : "Treatment baseline confirmed."}</FeedbackNotice> : null}
    <FeedbackNotice tone="error">{error}</FeedbackNotice>
  </div>;
}
