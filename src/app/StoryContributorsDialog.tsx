import type { RefObject } from "react";
import type { StoryDevelopment } from "../domain/story";
import { storyContributorDetails } from "../domain/story-contributors";
import { displayDate } from "../domain/longitudinal";
import { Modal } from "../ui/modal";
import { RecordHeading } from "../ui/record-timeline";
import { useDemo } from "./use-demo";

export function StoryContributorsDialog({ patientId, developments, since, onClose, returnFocusRef }: {
  patientId: string; developments: StoryDevelopment[]; since: string; onClose(): void; returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const { state } = useDemo();
  const { contributors, unattributedCount } = storyContributorDetails(state, patientId, developments);
  const context = state.patients.find((patient) => patient.id === patientId)?.givenName;

  return <Modal title="Chapter contributors" context={context} dirty={false} onClose={onClose} returnFocusRef={returnFocusRef}>
    <p className="text-sm leading-6 text-text-secondary">{developments.length} contribution{developments.length === 1 ? "" : "s"} since {displayDate(since)}. Counts cover the whole current chapter.</p>
    <ul aria-label="Contributors" className="mt-5 divide-y divide-divider border-y border-divider">
      {contributors.map((contributor) => <li key={contributor.key} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-5 gap-y-1 py-4">
        <RecordHeading>{contributor.name}</RecordHeading>
        <p className="text-sm text-text-secondary">{contributor.contributionCount} contribution{contributor.contributionCount === 1 ? "" : "s"}</p>
      </li>)}
      {unattributedCount ? <li className="py-4">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-5 gap-y-1"><RecordHeading>Contributor not recorded</RecordHeading><p className="text-sm text-text-secondary">{unattributedCount} contribution{unattributedCount === 1 ? "" : "s"}</p></div>
        <p className="mt-2 text-sm leading-6 text-text-secondary">These entries retain their source, but do not identify a person.</p>
      </li> : null}
    </ul>
  </Modal>;
}
