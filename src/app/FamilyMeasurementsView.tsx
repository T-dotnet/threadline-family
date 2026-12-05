import { Activity, BookOpen, CalendarDays } from "lucide-react";
import { displayDate } from "../domain/longitudinal";
import { FamilyPictureAction } from "../ui/family";
import { FamilyContextPanel } from "../ui/family/context-panel";
import { FamilySectionLabel } from "../ui/family/surface";
import { ConsolidatedMeasurementTrajectories } from "./ConsolidatedMeasurements";
import { useDemo } from "./use-demo";
import "../family-measurements.css";

export function FamilyMeasurementsMeta({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const latest = state.measurementResults.filter((result) => result.patientId === patientId).map((result) => result.observedOn).sort().at(-1);
  return <span className="family-page-meta">
    {latest ? <span><CalendarDays aria-hidden="true" />Latest result {displayDate(latest)}</span> : null}
    <span><Activity aria-hidden="true" />Questionnaire results and recorded dates</span>
  </span>;
}

export function FamilyMeasurementsView({ patientId, onOpenStory }: { patientId: string; onOpenStory(): void }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  if (!patient) return null;
  return <div className="family-measurements">
    <FamilyContextPanel label="The picture in your results" className="family-measurements-picture"
      source={<><Activity aria-hidden="true" />Recorded questionnaires and treatment dates</>}
      actionPlacement="aside" action={<FamilyPictureAction icon={BookOpen} label="Your story" description="See the everyday context" showArrow onClick={onOpenStory} />}>
      {`Questionnaire results are one part of ${patient.givenName}'s story. See what has been recorded over time, alongside the everyday experiences your family shares.`}
    </FamilyContextPanel>
    <section className="family-editorial-section family-measurements-results" aria-label="Recorded measurements">
      <FamilySectionLabel>Your recorded results</FamilySectionLabel>
      <ConsolidatedMeasurementTrajectories key={patientId} patientId={patientId} embedded collapsibleGroups showHeader={false} showTreatmentHistory={false} />
    </section>
  </div>;
}
