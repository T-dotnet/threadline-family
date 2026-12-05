import { FamilyPictureAction } from "../ui/family";
import { ArrowRight, CalendarDays, Plus, ShieldCheck, Target } from "lucide-react";
import { familyPriorities } from "../domain/family-priorities";
import { familySharedReports } from "../domain/family-understanding";
import { displayDate } from "../domain/longitudinal";
import { authoritativeNextReviewDate } from "../domain/thread-chapters";
import { Button } from "../ui/button";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { FamilyContextPanel } from "../ui/family/context-panel";
import { useDemo } from "./use-demo";
import "../family-section-pictures.css";

export function FamilyPrioritiesPicture({ patientId, onSetGoal }: {
  patientId: string;
  onSetGoal(): void;
}) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  const priorities = familyPriorities(state, patientId);
  if (!patient) return null;

  const explanation = priorities.current.length
    ? `Keep your family's new and in-progress goals in view. Dated updates show what has been recorded for ${patient.givenName}.`
    : `Start with a change that matters to your family. Keep ${patient.givenName}'s goals in your own words and add a dated update when something changes.`;

  return <FamilyContextPanel label="How we prioritise" className="family-priorities-picture family-section-priorities-picture"
    source={<><Target aria-hidden="true" />Your family's goals and dated updates</>}
    actionPlacement="aside" action={<FamilyPictureAction icon={Plus} label="Set a goal" description="What matters to your family" onClick={onSetGoal} />}>
    {explanation}
  </FamilyContextPanel>;
}

export function FamilyReviewsPicture({ patientId, onOpenSummary }: {
  patientId: string;
  onOpenSummary(): void;
}) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  if (!patient) return null;

  const reports = familySharedReports(state, patientId);
  const report = reports[0];
  const sharedDate = report?.sharedAt ?? report?.createdAt;
  const history = sharedDate
    ? `Your family has ${reports.length} shared ${reports.length === 1 ? "summary" : "summaries"} for ${patient.givenName}. The latest was shared on ${displayDate(sharedDate)}. Revisit the original reviews below to see what was discussed and agreed.`
    : `Reviews give your family a place to look back and keep track of what has been shared about ${patient.givenName}. Approved summaries will appear here when your care team shares them.`;

  return <div className="family-reviews-picture" aria-label="Review context">
    <div className="family-context-pair">
      <FamilyContextPanel label="The long view" className="family-review-long-view" source={<><ShieldCheck aria-hidden="true" />{sharedDate
          ? <>Family summary shared <time dateTime={sharedDate}>{displayDate(sharedDate)}</time></>
          : "Shared summaries from your care team"}</>}
        action={report ? <Button variant="secondary" onClick={onOpenSummary}>
          Read shared summary<ArrowRight className="size-4" aria-hidden="true" />
        </Button> : undefined}>
        {history}
      </FamilyContextPanel>
      <FamilyReviewSchedule patientId={patientId} />
    </div>
  </div>;
}

export function FamilyReviewSchedule({ patientId, onOpenReviews }: { patientId: string; onOpenReviews?(): void }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  if (!patient) return null;
  const nextReview = authoritativeNextReviewDate(patient);
  return <FamilySurface as="aside" tone="mint" padding="inherit" className="family-review-schedule" aria-label="Next review">
      <FamilySectionLabel>Next review</FamilySectionLabel>
      <CalendarDays className="family-review-schedule-icon" aria-hidden="true" />
      <p className="family-review-schedule-date">{nextReview
        ? <time dateTime={nextReview}>{displayDate(nextReview)}</time>
        : "No date recorded"}</p>
      <p className="family-review-schedule-description">{nextReview
        ? "The next review date recorded in your child's profile."
        : "Your next review date will appear here when it is recorded."}</p>
      {onOpenReviews ? <Button variant="ghost" className="mt-5 -ml-3" onClick={onOpenReviews}>View reviews<ArrowRight className="size-4" aria-hidden="true" /></Button> : null}
    </FamilySurface>;
}
