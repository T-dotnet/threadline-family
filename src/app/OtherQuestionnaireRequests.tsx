import type { MeasurementRequest } from "../domain/model";
import { requestStatusLabel } from "../domain/collection";
import { displayDate } from "../domain/longitudinal";
import { roleName } from "../domain/presentation";
import { Badge } from "../ui/badge";
import { Disclosure } from "../ui/disclosure";
import { RecordHeading, RecordMetadata } from "../ui/record-timeline";

export function OtherQuestionnaireRequests({ requests }: { requests: MeasurementRequest[] }) {
  if (!requests.length) return null;
  return <Disclosure className="mt-8">
    <summary>Other questionnaire requests</summary>
    <p className="mt-4 max-w-prose text-sm leading-6 text-text-secondary">These questionnaires are completed by the person named. You can follow their status here.</p>
    <ul aria-label="Other questionnaire requests" className="family-other-questionnaire-list mt-4 divide-y divide-divider border-y border-divider">{requests.map((request) => <li key={request.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-5">
      <div className="min-w-0">
        <RecordHeading level={3}>{request.displayName}</RecordHeading>
        <RecordMetadata className="mt-2"><span>{roleName(request.respondent)}</span>{request.dueDate ? <time dateTime={request.dueDate}>Due {displayDate(request.dueDate)}</time> : request.dueLabel ? <span>{request.dueLabel}</span> : null}</RecordMetadata>
      </div>
      <Badge tone={request.status === "overdue" ? "warning" : request.status === "in_progress" ? "info" : "neutral"}>{requestStatusLabel(request.status)}</Badge>
    </li>)}</ul>
  </Disclosure>;
}
