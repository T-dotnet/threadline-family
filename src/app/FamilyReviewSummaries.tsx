import { BookOpen } from "lucide-react";
import { useEffect, useRef } from "react";
import { familySharedReports } from "../domain/family-understanding";
import { displayDate } from "../domain/longitudinal";
import { Badge } from "../ui/badge";
import { Disclosure } from "../ui/disclosure";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { RecordRow } from "../ui/record-row";
import { SectionHeading } from "../ui/section";
import { FamilySummaryContent } from "./FamilyStoryView";
import { useDemo } from "./use-demo";
import "../family-reviews.css";

/** Reviews use the shared surface and native disclosure with a readable report layout. */
export function FamilyReviewSummaries({ patientId, openId }: { patientId: string; openId: string | null }) {
  const { state } = useDemo();
  const reports = familySharedReports(state, patientId);
  const selected = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (openId && reports.some((report) => report.id === openId) && selected.current) {
      selected.current.open = true;
      selected.current.querySelector("summary")?.focus({ preventScroll: true });
      selected.current.scrollIntoView?.({ block: "start" });
    }
  }, [openId, patientId]);
  if (!reports.length) return null;
  return <section className="family-review-summaries" aria-labelledby="family-shared-summaries">
    <header className="family-review-summaries-header">
      <SectionHeading id="family-shared-summaries">Shared summaries</SectionHeading>
      <p>Approved by your care team and shared with your family.</p>
    </header>
    <div className="family-review-summary-list">{reports.map((report) => <FamilySurface as="article" padding="inherit" className="family-review-summary-card" key={report.id}>
      <Disclosure className="family-review-summary-disclosure" ref={report.id === openId ? selected : undefined}>
        <summary className="family-review-summary-toggle" tabIndex={0}>
          <RecordRow as="div" density="flush" title={report.title} leading={<BookOpen aria-hidden="true" />} leadingKind="icon"
            eyebrow={<FamilySectionLabel>Shared <time dateTime={report.sharedAt ?? report.createdAt}>{displayDate(report.sharedAt ?? report.createdAt)}</time></FamilySectionLabel>}
            metadata={<><Badge tone="success">Approved</Badge><span>Version {report.version}</span></>} />
        </summary>
        <FamilySummaryContent report={report} headingLevel={4} appearance="review" />
      </Disclosure>
    </FamilySurface>)}</div>
  </section>;
}
