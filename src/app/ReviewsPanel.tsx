import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "../ui/section";
import type { ReviewInstance, ReviewReport } from "../domain/model";
import { displayDate } from "../domain/longitudinal";
import { Button } from "../ui/button";
import { InlineDisclosure } from "../ui/inline-disclosure";
import { RecordMetadata, RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { ReviewHistory } from "./ClinicalReviewWorkflow";
import { useDemo } from "./use-demo";

const closedStatuses = new Set(["approved", "shared", "superseded", "cancelled"]);
const reviewLabel = (value: string) => {
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const reviewStatusTone = (status: ReviewInstance["status"]): "success" | "neutral" | "info" => ["approved", "shared"].includes(status) ? "success" : ["cancelled", "superseded"].includes(status) ? "neutral" : "info";

export function ReviewsPanel({ patientId, onOpenReview }: { patientId: string; onOpenReview(): void }) {
  const { state, user } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  const reviews = state.reviewInstances.filter((item) => item.patientId === patientId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const current = reviews.find((item) => !closedStatuses.has(item.status));
  const hasSavedNotes = current && state.reviewSections.some((item) => item.reviewId === current.id && item.status !== "not_started");
  const reports = state.reviewReports.filter((item) => item.patientId === patientId);
  const previous = new Map<string, { review?: ReviewInstance; reports: ReviewReport[]; date: string }>();
  for (const review of reviews.filter((item) => closedStatuses.has(item.status))) {
    previous.set(review.id, { review, reports: [], date: review.scheduledOn ?? review.approvedAt ?? review.startedAt ?? review.createdAt });
  }
  for (const report of reports) {
    if (report.reviewId === current?.id) continue;
    const group = previous.get(report.reviewId) ?? { reports: [], date: report.approvedAt ?? report.createdAt };
    group.reports.push(report);
    previous.set(report.reviewId, group);
  }
  const history = [...previous.entries()].sort(([, left], [, right]) => right.date.localeCompare(left.date));
  const reviewer = state.users.find((item) => item.id === current?.reviewerId)?.displayName;
  if (user?.role !== "clinician") return <ReviewHistory patientId={patientId} />;

  return <div className="min-w-0 space-y-7">
    <section aria-labelledby="current-review-heading">
      <h2 id="current-review-heading" className="font-serif text-2xl text-heading">Current review</h2>
      {current ? <RecordTimeline label="Current review" className="mt-4 border-y border-divider">
        <RecordTimelineEntry
          title={current ? reviewLabel(current.reviewType) : `Start ${patient?.givenName ?? "the patient"}'s next review`}
          date={current?.startedAt ?? current?.scheduledOn ?? null}
          dateLabel={current?.startedAt ? "Started" : current?.scheduledOn ? "Planned for" : undefined}
          dateFallback={current ? "No review date recorded" : "Not started"}
          kind={current ? reviewLabel(current.status) : undefined}
          kindTone={current ? reviewStatusTone(current.status) : undefined}
          source="Clinical review"
          sourceDisclosure={reviewer ? <RecordMetadata className="mt-4">Reviewer: {reviewer}</RecordMetadata> : <></>}
          actions={<Button variant={current ? "secondary" : "brand"} onClick={onOpenReview}>{current ? "Resume review" : "Start review"}</Button>}
        >
          <p>{current ? `Continue with the evidence, record decisions and agree what happens next.${hasSavedNotes ? " Your saved notes are ready to resume." : ""}` : "Bring the evidence together, record decisions and agree the next steps."}</p>
        </RecordTimelineEntry>
      </RecordTimeline> : <EmptyState className="mt-4" icon={ClipboardCheck} title={`Start ${patient?.givenName ?? "the patient"}'s next review`} description="Bring the evidence together, record decisions and agree the next steps. Your review will appear here once it is started." action={<Button onClick={onOpenReview}>Start review</Button>} />}
    </section>

    {history.length ? <section aria-labelledby="previous-reviews-heading">
      <header>
        <h2 id="previous-reviews-heading" className="font-serif text-2xl text-heading">Previous reviews</h2>
        <p className="mt-2 text-sm text-text-secondary">{history.length} review{history.length === 1 ? "" : "s"}</p>
      </header>
      <RecordTimeline label="Previous reviews" className="mt-4 border-y border-divider">{history.map(([reviewId, group]) => {
        const clinical = group.reports.filter((item) => item.audience === "clinician")
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
          .find((item) => item.status === "approved" && !group.reports.some((candidate) => candidate.supersedesId === item.id && candidate.status === "approved"));
        const summary = String(clinical?.content.summary ?? "");
        const carePlan = clinical?.content.carePlan as Record<string, unknown> | undefined;
        const actions = String(carePlan?.agreedActions ?? "");
        const nextReview = String(carePlan?.nextReviewDate ?? "");
        const title = group.review ? reviewLabel(group.review.reviewType) : "Clinical review";
        return <RecordTimelineEntry key={reviewId} title={title} date={group.date} kind={group.review ? reviewLabel(group.review.status) : undefined} kindTone={group.review ? reviewStatusTone(group.review.status) : undefined} metadata={group.reports.length ? `${group.reports.length} report${group.reports.length === 1 ? "" : "s"}` : "No reports recorded"} source="Clinical review"
          sourceDisclosure={<InlineDisclosure label="Review details" accessibleLabel={`Review details for ${title}, ${displayDate(group.date)}`}>
            <div className="space-y-5">
              {summary ? <div><h4 className="text-sm font-semibold text-heading">Review summary</h4><p className="mt-1 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-text-secondary">{summary}</p></div> : null}
              {actions ? <div><h4 className="text-sm font-semibold text-heading">Agreed actions</h4><p className="mt-1 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-text-secondary">{actions}</p></div> : null}
              {nextReview ? <p className="text-sm text-text-secondary"><span className="font-semibold text-heading">Next review agreed: </span>{displayDate(nextReview)}</p> : null}
              <ReviewHistory patientId={patientId} reviewId={reviewId} embedded />
            </div>
          </InlineDisclosure>}
        >
          {summary ? <p className="line-clamp-2">{summary}</p> : null}
        </RecordTimelineEntry>;
      })}</RecordTimeline>
    </section> : null}
  </div>;
}
