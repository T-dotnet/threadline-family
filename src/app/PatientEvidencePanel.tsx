import { LabelValue, LabelValueList } from "../ui/label-value";
import { EmptyState, SectionHeading } from "../ui/section";
import { ChevronRight, ClipboardList, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { outstandingCheckInWorkload } from "../domain/check-in-burden";
import { displayDate, measurementDomainLabel, measurementSeries, type MeasurementSeries } from "../domain/longitudinal";
import { instrumentName, roleName, scoreMethodName, formatMeasurementValue } from "../domain/presentation";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { EvidenceInfo } from "../ui/evidence-info";
import { RecordHeading, RecordMetadata, RecordTimeline } from "../ui/record-timeline";
import { DisclosureTrigger } from "../ui/inline-disclosure";
import { RecordFilterField, RecordSearchField } from "../ui/record-list-controls";
import { Modal } from "../ui/modal";
import { additionalEvidenceEntries, EvidenceHistoryEntry, type EvidenceHistoryEntryModel } from "./EvidenceResultsHistory";
import { CombinedMeasurementResultChart } from "./ConsolidatedMeasurements";
import { MeasurementPanel } from "./MeasurementPanel";
import { EvidencePackageReviewDrafts } from "./EvidencePackageReviewDrafts";
import { QuestionnairesDialog } from "./QuestionnairesDialog";
import { useDemo } from "./use-demo";

export type EvidenceSection = "results" | "requests" | "history" | "trends";
type MeasurementGroupEntry = { kind: "group"; key: string; date: string; series: MeasurementSeries[] };
type ResultEntry = MeasurementGroupEntry | EvidenceHistoryEntryModel;
type ViewResponses = (resultId: string, trigger: HTMLButtonElement, domainKey?: string) => void;

export function PatientEvidencePanel({ patientId, section, onSectionChange }: {
  patientId: string;
  section?: EvidenceSection; onSectionChange?(section: EvidenceSection): void;
}) {
  const { state, user } = useDemo();
  useEffect(() => {
    if (section === "history" || section === "trends") onSectionChange?.("results");
  }, [section, onSectionChange]);
  const [questionnairesOpen, setQuestionnairesOpen] = useState(section === "requests");
  const questionnairesTrigger = useRef<HTMLButtonElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");
  const [measureFilter, setMeasureFilter] = useState("");
  const [personFilter, setPersonFilter] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const [responseResultId, setResponseResultId] = useState<string | null>(null);
  const [responseImportId, setResponseImportId] = useState<string | null>(null);
  const [responseDomainKey, setResponseDomainKey] = useState<string | undefined>();
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const responseTrigger = useRef<HTMLElement | null>(null);
  const series = measurementSeries(state.measurementResults.filter((item) => item.patientId === patientId))
    .sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date) || a.key.localeCompare(b.key));
  const entries = [...series.map((item) => {
    const latest = item.points.at(-1)!;
    const result = latest.result;
    const definition = state.instrumentDefinitions.find((definition) => definition.key === result.instrumentKey && definition.version === result.instrumentVersion);
    const domainKey = item.key.split("|")[4];
    const domain = definition?.definition.domains?.find((domain) => domain.key === domainKey)?.label ?? measurementDomainLabel(result.instrumentKey, domainKey);
    const measure = definition?.displayName ?? instrumentName(result.instrumentKey);
    const person = result.raterLabel ?? roleName(result.informant);
    const personKey = JSON.stringify([result.informant, result.raterKey ?? null]);
    return { kind: "series" as const, key: item.key, date: latest.date, series: item, measure, measureKey: result.instrumentKey, person, personKey,
      searchText: [measure, domain, person, roleName(result.informant), ...item.points.flatMap((point) => [displayDate(point.date), point.date])].join(" ").toLocaleLowerCase("en-AU") };
  }), ...additionalEvidenceEntries(state, patientId)].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
  const measureOptions = [...new Map(entries.map((item) => [item.measureKey, { value: item.measureKey, label: item.measure }])).values()].sort((a, b) => a.label.localeCompare(b.label));
  const personOptions = [...new Map(entries.map((item) => [item.personKey, { value: item.personKey, label: item.person }])).values()].sort((a, b) => a.label.localeCompare(b.label));
  const term = query.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-AU");
  const matching = entries.filter((item) => (!measureFilter || item.measureKey === measureFilter) && (!personFilter || item.personKey === personFilter) && (!term || item.searchText.includes(term)));
  const compatible = new Map<string, MeasurementSeries[]>();
  const grouped: ResultEntry[] = [];
  for (const item of matching) {
    if (item.kind !== "series") { grouped.push(item); continue; }
    const key = item.series.key.split("|").slice(0, 5).join("|");
    const group = compatible.get(key) ?? [];
    group.push(item.series); compatible.set(key, group);
  }
  for (const [key, series] of compatible) grouped.push({ kind: "group", key, series, date: series[0].points.at(-1)!.date });
  grouped.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
  const visible = showAll ? grouped : grouped.slice(0, 6);
  const visibleCount = visible.reduce((count, item) => count + (item.kind === "group" ? item.series.length : 1), 0);
  const contextSeries = matching.flatMap((item) => item.kind === "series" ? [item.series] : []);
  const hasFilters = Boolean(query.trim() || measureFilter || personFilter);
  const workload = outstandingCheckInWorkload(state, patientId);
  const outstanding = workload.openRequests.length;
  useEffect(() => { setShowAll(false); setResponseResultId(null); setResponseImportId(null); setResponseDomainKey(undefined); }, [patientId]);
  useEffect(() => { setQuestionnairesOpen(section === "requests"); }, [patientId, section]);
  useEffect(() => { setQuery(""); setMeasureFilter(""); setPersonFilter(""); }, [patientId]);
  function openResponses(resultId: string, trigger: HTMLButtonElement, domainKey?: string) {
    responseTrigger.current = trigger;
    setResponseImportId(null); setResponseResultId(resultId); setResponseDomainKey(domainKey);
  }

  function openImport(importId: string, trigger: HTMLButtonElement) {
    responseTrigger.current = trigger;
    setResponseResultId(null); setResponseImportId(importId); setResponseDomainKey(undefined);
  }
  function openQuestionnaires() { setQuestionnairesOpen(true); onSectionChange?.("requests"); }
  function closeQuestionnaires() { setQuestionnairesOpen(false); onSectionChange?.("results"); }
  function clearFilters() { setQuery(""); setMeasureFilter(""); setPersonFilter(""); setShowAll(false); search.current?.focus(); }

  return <EvidencePackageReviewDrafts patientId={patientId}><section aria-label="Patient evidence" className="min-w-0">
    <header className="mb-5 min-w-0">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2 text-sm font-normal leading-6">
        <SectionHeading>Evidence</SectionHeading>
        <Button ref={questionnairesTrigger} variant="ghost" className="px-0 py-0 hover:bg-transparent" aria-haspopup="dialog" onClick={openQuestionnaires}><Badge tone={outstanding ? "warning" : "neutral"}>{outstanding ? `${outstanding} outstanding evidence collection${outstanding === 1 ? "" : "s"}` : "Evidence collections"}</Badge></Button>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Results and questionnaires, with each person's perspective kept separate.</p>
    </header>
    <div className="min-w-0">
        {entries.length ? <>
          <div role="group" aria-label="Search and filter results" className="mt-5 grid min-w-0 gap-4 border-y border-divider py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <RecordSearchField inputRef={search} label="Search results" placeholder="Search measure, domain, person or date" value={query} onChange={(value) => { setQuery(value); setShowAll(false); }} />
            <RecordFilterField label="Measure" value={measureFilter} onChange={(value) => { setMeasureFilter(value); setShowAll(false); }} options={[{ value: "", label: "All measures" }, ...measureOptions]} />
            <RecordFilterField label="Person reporting" value={personFilter} onChange={(value) => { setPersonFilter(value); setShowAll(false); }} options={[{ value: "", label: "All people" }, ...personOptions]} />
          </div>
          <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p role="status" className="text-sm text-text-secondary">Showing {visibleCount} of {matching.length} results{hasFilters ? ` (${entries.length} total)` : ""}.</p>
            {hasFilters && matching.length ? <Button variant="ghost" onClick={clearFilters}>Clear filters</Button> : null}
          </div>
          {matching.length ? <>
            <RecordTimeline label="Latest measurement results">{visible.map((item) => item.kind === "group" ? <MeasurementResultGroup key={item.key} patientId={patientId} series={item.series} contextSeries={contextSeries} onViewResponses={openResponses} /> : <EvidenceHistoryEntry key={item.key} entry={item} patientId={patientId} onViewImport={openImport} onViewResponses={openResponses} />)}</RecordTimeline>
            {grouped.length > 6 ? <Button variant="ghost" className="mt-3" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer results" : `Show all ${matching.length} results`}</Button> : null}
          </> : <EmptyState className="mt-5" level={4} icon={Search} title="No matching results" description="Try another search, measure or person, or clear your filters." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />}
        </> : <EmptyState className="mt-5" level={4} icon={ClipboardList} title="No submitted results yet" description={user?.role === "clinician" ? "View questionnaires or import existing evidence. Submitted results will appear here with the observation date and person reporting. Missing responses are not treated as zero." : "Completed questionnaires will appear here with the observation date and person reporting. Missing responses are not treated as zero."} action={<Button variant="brand" aria-haspopup="dialog" onClick={openQuestionnaires}>View questionnaires</Button>} />}
        <div className="mt-5"><EvidenceInfo label="About these measures" explanationKeys={["uc-04-adhd-symptom-scores", "uc-05-parent-and-teacher-comparisons", "uc-06-functional-impairment-scores", "uc-07-emotional-wellbeing-scores", "uc-14-clinical-global-impression"]} /></div>
    </div>
    {questionnairesOpen ? <QuestionnairesDialog key={patientId} patientId={patientId} returnFocusRef={questionnairesTrigger} onClose={closeQuestionnaires} onNavigateAway={() => setQuestionnairesOpen(false)} /> : null}
    {responseResultId || responseImportId ? <Modal title={responseDomainKey ? "Original responses" : "Original submission"} busy={submissionBusy} context={state.patients.find((item) => item.id === patientId)?.givenName} returnFocusRef={responseTrigger} onClose={() => { setResponseResultId(null); setResponseImportId(null); setResponseDomainKey(undefined); }}>
      <MeasurementPanel patientId={patientId} showPlan={false} sections="history" presentation="submission" resultId={responseResultId ?? undefined} importId={responseImportId ?? undefined} domainKey={responseDomainKey} onBusyChange={setSubmissionBusy} />
    </Modal> : null}
  </section></EvidencePackageReviewDrafts>;
}

function MeasurementResultGroup({ patientId, series, contextSeries, onViewResponses }: {
  patientId: string; series: MeasurementSeries[]; contextSeries: MeasurementSeries[];
  onViewResponses: ViewResponses;
}) {
  const { state } = useDemo();
  const id = useId();
  const result = series[0].points.at(-1)!.result;
  const definition = state.instrumentDefinitions.find((item) => item.key === result.instrumentKey && item.version === result.instrumentVersion);
  const domainKey = series[0].key.split("|")[4];
  const domain = definition?.definition.domains?.find((item) => item.key === domainKey)?.label ?? measurementDomainLabel(result.instrumentKey, domainKey);
  return <li className="min-w-0 py-6">
    <section aria-labelledby={`${id}-heading`} className="min-w-0">
      <header>
        <div className="flex min-w-0 flex-col items-start gap-2"><RecordHeading id={`${id}-heading`} level={3} variant="domain">{domain}</RecordHeading><Badge tone="info">{definition?.displayName ?? instrumentName(result.instrumentKey)}</Badge></div>
        <p className="mt-2 break-words text-xs leading-5 text-text-secondary">Instrument version {result.instrumentVersion} · {scoreMethodName(result.scoringKey)} version {result.scoringVersion}</p>
      </header>
      <div className="mt-5 grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)] lg:gap-8">
        <div className="min-w-0 divide-y divide-divider">{series.map((item) => <LatestReporterResult key={item.key} series={item} onViewResponses={onViewResponses} />)}</div>
        <div className="min-w-0 border-t border-divider pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"><CombinedMeasurementResultChart patientId={patientId} series={series} contextSeries={contextSeries} /></div>
      </div>
    </section>
  </li>;
}

function LatestReporterResult({ series, onViewResponses }: { series: MeasurementSeries; onViewResponses: ViewResponses }) {
  const { state } = useDemo();
  const id = useId();
  const [showHistory, setShowHistory] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const latest = series.points.at(-1)!;
  const result = latest.result;
  const domainKey = series.key.split("|")[4];
  const definition = state.instrumentDefinitions.find((item) => item.key === result.instrumentKey && item.version === result.instrumentVersion);
  const domain = definition?.definition.domains?.find((item) => item.key === domainKey)?.label ?? measurementDomainLabel(result.instrumentKey, domainKey);
  const person = result.raterLabel ?? roleName(result.informant);
  return <article aria-label={`${domain}, ${person}`} className="min-w-0 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="min-w-0">
          <div className="flex min-w-0 items-start justify-between gap-5">
            <header className="min-w-0">
              <RecordHeading level={4}>{person}</RecordHeading>
              <RecordMetadata className="mt-1.5"><time dateTime={result.observedOn}>{displayDate(result.observedOn)}</time></RecordMetadata>
            </header>
            <p className="shrink-0 text-right"><span className="block text-xs leading-5 text-text-secondary">Latest value: </span><span className="mt-1 block text-3xl font-semibold leading-9 tabular-nums text-heading">{formatMeasurementValue(latest.value)}</span></p>
          </div>
    <div className="mt-2 flex flex-wrap items-center gap-x-6 text-sm">
      <DisclosureTrigger label="Source" accessibleLabel={`Source for ${domain}, ${person}, version ${result.instrumentVersion}`} expanded={showSource} panelId={`${id}-source`} onToggle={() => setShowSource((value) => !value)} />
      <DisclosureTrigger label="History" accessibleLabel={`History for ${domain}, ${person}`} expanded={showHistory} panelId={`${id}-history`} onToggle={() => setShowHistory((value) => !value)} />
    </div>
        </div>
      </div>
    {showSource ? <div id={`${id}-source`} role="region" aria-label={`Source for ${domain}, ${person}`} className="mt-5 border-t border-divider pt-4 text-sm">
      <LabelValueList><LabelValue label="Instrument">{definition?.displayName ?? instrumentName(result.instrumentKey)} · Version {result.instrumentVersion}</LabelValue><LabelValue label="Scoring method">{scoreMethodName(result.scoringKey)} · Version {result.scoringVersion}</LabelValue><LabelValue label="Source">{result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"}</LabelValue><LabelValue label="Record reference">{result.id}</LabelValue></LabelValueList>
      <p className="mt-3 max-w-2xl text-xs leading-5 text-text-secondary">Different instruments, versions, scoring methods and individual raters remain separate. Recorded changes do not establish a treatment effect.</p>
    </div> : null}
    {showHistory ? <div id={`${id}-history`} role="region" aria-label={`History for ${domain}, ${person}`} className="mt-5 overflow-x-auto border-t border-divider pt-4 text-sm">
      <table className="w-full text-left text-sm">
        <caption className="pb-3 text-left font-semibold text-heading">Measurements over time for {domain}, {person}</caption>
        <thead><tr className="border-b border-divider text-text-secondary"><th scope="col" className="pb-2 pr-3 font-semibold">Observed</th><th scope="col" className="pb-2 pr-3 font-semibold">Value</th><th scope="col" className="pb-2 font-semibold"><span className="sr-only">Original submission</span></th></tr></thead>
        <tbody>{series.points.toReversed().map((point) => <tr key={point.id} className="border-b border-divider"><td className="py-2 pr-3 text-text-secondary"><time dateTime={point.date}>{displayDate(point.date)}</time><span className="mt-1 block text-xs">{point.result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"}</span></td><td className="py-2 pr-3 font-semibold tabular-nums text-heading">{formatMeasurementValue(point.value)}{state.measurementBaselines.filter((baseline) => baseline.patientId === result.patientId && baseline.resultId === point.result.id).map((baseline) => <span key={baseline.id ?? baseline.baselineType} className="mt-1 block text-xs font-normal text-text-secondary">{baseline.baselineType.replaceAll("_", " ")}</span>)}</td><td className="py-2 text-right"><Button variant="ghost" onClick={(event) => onViewResponses(point.result.id, event.currentTarget, domainKey)}>View responses<span className="sr-only"> for {domain}, {person}, {displayDate(point.date)}</span><ChevronRight className="size-4" aria-hidden="true" /></Button></td></tr>)}</tbody>
      </table>
    </div> : null}

  </article>;
}
