import { formatExpectedTime, outstandingCheckInWorkload } from "../domain/check-in-burden";
import { Disclosure } from "../ui/disclosure";
import { CheckInBurdenPanel } from "./GoalD2Panels";
import { useDemo } from "./use-demo";

/** Keep the estimate visible where work starts, with its budget and source tasks on request. */
export function CheckInEffortDetails({ patientId, showSummary = false, embedded = false, showBreakdown = true }: { patientId: string; showSummary?: boolean; embedded?: boolean; showBreakdown?: boolean }) {
  const { state, user } = useDemo();
  const workload = outstandingCheckInWorkload(state, patientId, user?.role === "family" ? "parent" : undefined);
  return <section aria-label="Completion time" className="family-check-in-effort mb-5 min-w-0">
    {showSummary && workload.expectedSeconds > 0 ? <p className="mb-3 text-sm leading-6 text-text-secondary">Expected time: {formatExpectedTime(workload.expectedSeconds)} total{workload.activeDiary ? ", including sleep diary" : ""}</p> : null}
    {embedded ? <><h3 className="text-base font-semibold text-heading">Time estimate and budget</h3><div className="mt-4"><CheckInBurdenPanel patientId={patientId} embedded showBreakdown={showBreakdown} /></div></> : <Disclosure className="py-3">
      <summary>Time estimate and budget</summary>
      <div className="mt-4"><CheckInBurdenPanel patientId={patientId} embedded showBreakdown={showBreakdown} /></div>
    </Disclosure>}
  </section>;
}
