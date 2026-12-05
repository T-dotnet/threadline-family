import { ChevronRight, CircleAlert, CircleCheck } from "lucide-react";
import { useId } from "react";
import { sentenceLabel } from "../domain/story";
import { Button } from "../ui/button";
import { CarePlanView } from "./CarePlanView";
import { useDemo } from "./use-demo";

export function OverviewCareSetup({ patientId, pendingItems, onSetUpMonitoring, onReviewParticipation }: {
  patientId: string;
  pendingItems: string[];
  onSetUpMonitoring(): void;
  onReviewParticipation(): void;
}) {
  const { state } = useDemo();
  const headingId = useId();
  const patient = state.patients.find((item) => item.id === patientId);
  const participation = state.childParticipationProfiles.find((item) => item.patientId === patientId);
  const planPending = pendingItems.includes("Monitoring plan");
  const PlanStateIcon = planPending ? CircleAlert : CircleCheck;
  const ParticipationStateIcon = participation ? CircleCheck : CircleAlert;

  return <section aria-labelledby={headingId} className="min-w-0 w-full">
    <h3 id={headingId} className="text-base font-semibold leading-6 text-heading">Care setup</h3>
    <ul aria-label="Care setup checklist" className="mt-3 divide-y divide-divider">
      <li className="grid min-w-0 grid-cols-[18px_minmax(0,1fr)] gap-3 py-4 first:pt-0 last:pb-0">
        <PlanStateIcon className={`mt-0.5 size-[18px] shrink-0 ${planPending ? "text-warning" : "text-success"}`} aria-hidden="true" />
        <div className="min-w-0">
          <span className="sr-only">Monitoring plan {planPending ? "needs review" : "configured"}.</span>
          <CarePlanView patientId={patientId} compact summary summaryLayout="fields" showDetails={false} showProvisionalNotice={false} inlineControls className="w-full flex-col items-start gap-3" />
          {planPending ? <Button variant="secondary" className="mt-3" aria-haspopup="dialog" onClick={onSetUpMonitoring}>Set up monitoring<ChevronRight className="size-4" aria-hidden="true" /></Button> : null}
        </div>
      </li>
      {patient && patient.age < 18 ? <li className="grid min-w-0 grid-cols-[18px_minmax(0,1fr)] gap-3 py-4 first:pt-0 last:pb-0">
        <ParticipationStateIcon className={`mt-0.5 size-[18px] shrink-0 ${participation ? "text-success" : "text-warning"}`} aria-hidden="true" />
        <div className="min-w-0">
          {participation ? <span className="sr-only">Child participation configured.</span> : null}
          <h4 className="text-sm font-semibold leading-6 text-heading">Child participation</h4>
          <p className={`mt-0.5 text-xs leading-[1.5] ${participation ? "text-text-secondary" : "text-warning"}`}>{participation ? `${sentenceLabel(participation.status)} · ${sentenceLabel(participation.participationMode)}` : "Needs review"}</p>
          <Button variant="secondary" className="mt-3" aria-haspopup="dialog" onClick={onReviewParticipation}>{participation ? "Participation settings" : "Review child participation"}<ChevronRight className="size-4" aria-hidden="true" /></Button>
        </div>
      </li> : null}
    </ul>
  </section>;
}
