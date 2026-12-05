import { LabelValue, LabelValueList } from "../ui/label-value";
import { formatMeasurementValue } from "../domain/presentation";
import { useEffect, useId, useState } from "react";
import { displayDate } from "../domain/longitudinal";
import { storyMeasurementComparisons, type StoryMeasurementComparison } from "../domain/story";
import { Button } from "../ui/button";
import { RecordHeading, RecordMetadata } from "../ui/record-timeline";
import { DividerList, SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";

export type { OverviewRecordKind } from "./OverviewCareRecords";

export function OverviewLatest({ patientId, onOpenEvidence }: { patientId: string; onOpenEvidence(): void }) {
  const { state } = useDemo();
  const headingId = useId();
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setShowAll(false); }, [patientId]);
  const latestByMeasure = new Map<string, StoryMeasurementComparison>();
  for (const item of storyMeasurementComparisons(state, patientId)) {
    const key = JSON.stringify([item.key.split("|")[0], item.key.split("|")[4]]);
    if (!latestByMeasure.has(key)) latestByMeasure.set(key, item);
  }
  const comparisons = [...latestByMeasure.values()];
  if (!comparisons.length) return null;
  const rows = comparisons.map((item) => <MeasurementSummary key={item.key} item={item} />);

  return <section aria-labelledby={headingId} className="min-w-0 border-t border-divider pt-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <SectionHeading id={headingId}>Evidence</SectionHeading>
      <Button variant="ghost" onClick={onOpenEvidence}>All evidence</Button>
    </header>

    <DividerList className="mt-1">{showAll ? rows : rows.slice(0, 5)}</DividerList>
    {rows.length > 5 ? <Button variant="ghost" className="mt-3" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer measures" : "Show all measures"}</Button> : null}

    {comparisons.length ? <p className="mt-3 max-w-prose text-xs leading-5 text-text-secondary">Descriptive only. Changes do not establish a treatment effect. Threadline does not interpret results.</p> : null}
  </section>;
}

function MeasurementSummary({ item }: { item: StoryMeasurementComparison }) {
  return <article className="grid min-w-0 grid-cols-2 items-start gap-x-6 gap-y-4 py-5 sm:grid-cols-[minmax(0,1.8fr)_minmax(0,0.7fr)_minmax(0,1fr)]">
    <div className="col-span-2 min-w-0 space-y-1 sm:col-span-1">
      <RecordHeading>{item.domain}</RecordHeading>
      <RecordMetadata>{item.instrumentName}</RecordMetadata>
    </div>
    <LabelValueList columns={1}><LabelValue label="Latest score" variant="metric" detail={<>Collected <time dateTime={item.latest.date}>{displayDate(item.latest.date)}</time></>}>{formatMeasurementValue(item.latest.value)}</LabelValue></LabelValueList>
    {item.previous ? <LabelValueList columns={1}><LabelValue label="Previous score" variant="metric" detail={<time dateTime={item.previous.date}>{displayDate(item.previous.date)}</time>}>{formatMeasurementValue(item.previous.value)}</LabelValue></LabelValueList> : null}
  </article>;
}
