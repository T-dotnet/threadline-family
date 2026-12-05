import { ArrowRight, Calendar, ChevronLeft, ChevronRight, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { familyChildOverview } from "../domain/family-overview";
import { displayDate } from "../domain/longitudinal";
import { Button, ButtonLink } from "../ui/button";
import { FamilyContextPanel } from "../ui/family/context-panel";
import { FamilyIconButton, FamilyPictureAction, FamilyProgressBar, FamilySectionLabel, FamilySurface } from "../ui/family";
import { EmptyState, PageContainer, PageHeader } from "../ui/section";
import { locationHref, type AppLocation } from "./app-navigation";
import { familyLocation, type FamilySection } from "./family-navigation";
import { useDemo } from "./use-demo";
import "../family-all-children.css";

/** Navigator 4a.1's family overview, populated only from this account's available records. */
export function FamilyAllChildren({ onLocationChange }: { onLocationChange?(location: AppLocation): void }) {
  const { state, store, user } = useDemo();
  const [updateIndex, setUpdateIndex] = useState(0);
  if (!user) return null;
  const children = store.accessiblePatients(state, user).map((patient) => ({ patient, ...familyChildOverview(state, patient.id, user.id) }));
  const activeIndex = children.length ? updateIndex % children.length : 0;
  const current = children[activeIndex];

  function openChild(patientId: string, section: FamilySection = "home", requestId?: string) {
    const next = { ...familyLocation(patientId, section), ...(requestId ? { requestId } : {}) };
    if (onLocationChange) onLocationChange(next);
    else window.location.hash = locationHref(next);
  }
  function updateCopy(child: typeof children[number]) {
    const { patient, questionnaires, actions, summaryText } = child;
    if (questionnaires.nextRequest) return questionnaires.nextProgress?.started
      ? `Your saved answers for ${patient.givenName} are ready to continue. Pick up ${questionnaires.nextRequest.displayName} where you left off.`
      : `${patient.givenName} has ${questionnaires.open.length} ${questionnaires.open.length === 1 ? "questionnaire" : "questionnaires"} to complete. Start with ${questionnaires.nextRequest.displayName}.`;
    if (actions.length) return `${patient.givenName} has ${actions.length} practical ${actions.length === 1 ? "task" : "tasks"} to do. Next: ${actions[0].title}.`;
    return summaryText || `There are no questionnaires or practical tasks waiting for ${patient.givenName}. You can keep adding everyday observations at your own pace.`;
  }
  function openUpdate(child: typeof children[number]) {
    if (child.questionnaires.nextRequest) openChild(child.patient.id, "questionnaires", child.questionnaires.nextRequest.id);
    else openChild(child.patient.id, child.actions.length ? "priorities" : child.summary ? "reviews" : "home");
  }

  return <PageContainer className="family-all-children" id="family-content">
    <PageHeader context="Family overview" title="All Children at a glance." description="See what needs attention for each child, with their shared summaries, questionnaires and next steps together." />
    {!current ? <EmptyState icon={Users} title="Your children's profiles will appear here" description="When a child is connected to your family account, you can open their profile and see what needs attention here." level={2} /> : <>
      <section className="family-all-updates" aria-label="Family updates" aria-roledescription="carousel">
        <FamilyContextPanel variant="update" label="Updates" className="family-all-update" aria-roledescription="slide" aria-label={`${activeIndex + 1} of ${children.length}: ${current.patient.givenName}`}
          description={<>Following <strong>{current.patient.givenName}</strong>. Open their profile for the full picture.</>}
          action={<FamilyPictureAction icon={ArrowRight} label={`Open ${current.patient.givenName}'s ${current.questionnaires.nextRequest ? "assessment" : current.actions.length ? "priorities" : "profile"}`} description={current.questionnaires.nextProgress?.started ? "Continue saved answers" : "See the next step"} onClick={() => openUpdate(current)} />}>
          {updateCopy(current)}
        </FamilyContextPanel>
        {children.length > 1 ? <div className="family-all-carousel-controls">
          <div className="family-all-carousel-arrows"><FamilyIconButton label="Previous family update" onClick={() => setUpdateIndex((activeIndex - 1 + children.length) % children.length)}><ChevronLeft /></FamilyIconButton><FamilyIconButton label="Next family update" onClick={() => setUpdateIndex((activeIndex + 1) % children.length)}><ChevronRight /></FamilyIconButton></div>
          <div className="family-all-carousel-dots" aria-label="Choose a child's update">{children.map((child, index) => <FamilyIconButton key={child.patient.id} className="family-all-carousel-dot" label={`Show update for ${child.patient.givenName}`} aria-pressed={index === activeIndex} onClick={() => setUpdateIndex(index)}><span aria-hidden="true" /></FamilyIconButton>)}</div>
        </div> : null}
      </section>

      <div className="family-all-profiles">{children.map((child) => {
        const { patient, summary, summaryText, questionnaires, nextReviewDate } = child;
        const connected = state.relationships.some((item) => item.patientId === patient.id && item.status === "active" && ["lead_clinician", "clinician"].includes(item.role));
        const sharedAt = summary?.sharedAt ?? summary?.createdAt;
        return <section key={patient.id} className="family-all-profile" aria-labelledby={`family-child-${patient.id}`}>
          <header className="family-all-profile-heading">
            <div className="family-all-profile-identity"><span className="family-profile-avatar" aria-hidden="true">{patient.givenName.slice(0, 1)}</span><div><h2 id={`family-child-${patient.id}`}>{patient.givenName}'s Profile</h2><p>Age {patient.age} · {connected ? "Connected care" : "Your family record"}</p></div></div>
            <ButtonLink variant="ghost" href={locationHref(familyLocation(patient.id, "home"))} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0 || !onLocationChange) return; event.preventDefault(); openChild(patient.id); }}>Open {patient.givenName}'s profile<ArrowRight className="size-4" aria-hidden="true" /></ButtonLink>
          </header>
          <div className="family-all-profile-cards">
            <FamilyContextPanel variant="summary" label="Current shared summary" className="family-all-summary" aria-label={`${patient.givenName}'s shared summary`}
              source={<><ShieldCheck aria-hidden="true" />{sharedAt ? <>Shared <time dateTime={sharedAt}>{displayDate(sharedAt)}</time></> : "No summary shared yet"}</>}
              action={<Button presentation="caption" variant="secondary" onClick={() => openChild(patient.id, summary ? "reviews" : "understanding")}>{summary ? "Read shared summary" : "View your story"}<ChevronRight className="size-4" aria-hidden="true" /></Button>}>
              {summaryText || (summary ? `Your care team has shared a summary for ${patient.givenName}. Open it to read what was discussed.` : `The picture of ${patient.givenName} is still coming together. Shared summaries from your care team will appear here.`)}
            </FamilyContextPanel>
            <FamilySurface as="article" tone="mint" padding="inherit" className="family-all-progress" aria-label={`${patient.givenName}'s assessment progress`}>
              <h3 className="family-all-progress-title">Assessment progress</h3>
              {questionnaires.total ? <>
                <p className="family-all-progress-value">{questionnaires.percent}%</p>
                <p className="family-all-progress-status">{questionnaires.open.length ? `${questionnaires.completed} of ${questionnaires.total} questionnaires submitted` : "All questionnaires submitted"}</p>
              </> : <p className="family-all-progress-status">No questionnaires requested</p>}
              <div className="family-all-progress-bottom">
                {questionnaires.total ? <FamilyProgressBar presentation="overview" value={questionnaires.completed} max={questionnaires.total} label={`${patient.givenName}'s submitted questionnaires`} valueText={`${questionnaires.completed} of ${questionnaires.total} submitted`} /> : null}
                <div className="family-all-progress-footer">
                  {nextReviewDate ? <p><Calendar aria-hidden="true" /><span>Next review: <time dateTime={nextReviewDate}>{displayDate(nextReviewDate)}</time></span></p> : null}
                  <Button presentation="caption" variant="link" onClick={() => openChild(patient.id, "questionnaires", questionnaires.nextRequest?.id)}>{questionnaires.nextProgress?.started ? "Continue assessment" : questionnaires.open.length ? "Open assessment" : "View assessment"}</Button>
                </div>
              </div>
            </FamilySurface>
          </div>
        </section>;
      })}</div>
    </>}
  </PageContainer>;
}
