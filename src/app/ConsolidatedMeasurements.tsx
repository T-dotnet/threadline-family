import { createPortal } from "react-dom";
import { useUiTheme } from "../ui/ui-theme";
import { InlineDisclosure } from "../ui/inline-disclosure";
import { Activity } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type UIEvent } from "react";
import type { DemoState, InterventionEvent, MedicationEvent } from "../domain/model";
import { displayDate, measurementDomainLabel, measurementSeries, trajectoryScale, type MeasurementSeries } from "../domain/longitudinal";
import { EvidenceInfo } from "../ui/evidence-info";
import { Modal, ModalActions } from "../ui/modal";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { EmptyState, Section, SectionContent, SectionHeader } from "../ui/section";
import { useDemo } from "./use-demo";
import { medicationUnit, sentenceLabel } from "../domain/story";
import { instrumentName, roleName, scoreMethodName } from "../domain/presentation";

const styles = [
  { stroke: "var(--color-series-1)", dash: "", marker: "circle" },
  { stroke: "var(--color-series-2)", dash: "7 4", marker: "square" },
  { stroke: "var(--color-series-3)", dash: "2 4", marker: "diamond" },
  { stroke: "var(--color-series-4)", dash: "9 3 2 3", marker: "circle" },
  { stroke: "var(--color-series-1)", dash: "6 3", marker: "square" },
  { stroke: "var(--color-series-2)", dash: "2 3", marker: "diamond" },
] as const;
const plot = { left: 52, right: 696, top: 18, bottom: 166 };
type DateRange = { first: string; last: string; start: number; end: number };
type TreatmentRecord = { kind: "medication"; record: MedicationEvent } | { kind: "intervention"; record: InterventionEvent };
type TreatmentEvent = TreatmentRecord & { number: number; inRange: boolean };

function timestamp(date: string) { return Date.parse(`${date.slice(0, 10)}T00:00:00Z`); }
function dateLabel(date: string) { return Number.isFinite(timestamp(date)) ? displayDate(date.slice(0, 10)) : date || "Date unavailable"; }
function xPosition(date: string, range: DateRange) {
  return range.start === range.end ? (plot.left + plot.right) / 2 : plot.left + ((timestamp(date) - range.start) / (range.end - range.start)) * (plot.right - plot.left);
}
function personLabel(series: MeasurementSeries) { return series.points.at(-1)?.result.raterLabel ?? roleName(series.informant); }
function raterIdentity(series: MeasurementSeries) { return `${series.informant}|${series.points[0].result.raterKey ?? `${series.informant}:unidentified`}`; }
function shortDate(time: number) { return new Date(time).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }); }
function dateTicks(range: DateRange) { return range.start === range.end ? [range.start] : [0, .25, .5, .75, 1].map((fraction) => range.start + (range.end - range.start) * fraction); }
function treatmentTitle(event: TreatmentRecord) { return event.kind === "medication" ? `${event.record.medicationName}: ${sentenceLabel(event.record.eventType)}` : event.record.title; }
function treatmentDetail(event: TreatmentRecord) {
  if (event.kind === "intervention") return event.record.detail;
  const record = event.record;
  return [record.formulation, record.doseValue == null ? "" : `${record.doseValue} ${medicationUnit(record.doseUnit)}`, record.schedule].filter(Boolean).join(" · ");
}
function useAlignedChartScroll(rangeKey: string) {
  const root = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const previousRange = useRef(rangeKey);
  const synchronize = useCallback((requested = position.current) => {
    const peers = [...(root.current?.querySelectorAll<HTMLElement>("[data-measurement-time-scroll]") ?? [])];
    // Closed disclosures have no measurable viewport. Keep their position until they reopen.
    const limits = peers.filter((peer) => peer.clientWidth > 0).map((peer) => Math.max(0, peer.scrollWidth - peer.clientWidth));
    const next = Math.max(0, Math.min(requested, ...limits));
    position.current = next;
    for (const peer of peers) {
      if (peer.scrollLeft !== next) peer.scrollLeft = next;
    }
  }, []);
  const onScrollCapture = useCallback((event: UIEvent<HTMLDivElement>) => {
    const source = event.target;
    if (source instanceof HTMLElement && source.hasAttribute("data-measurement-time-scroll")) synchronize(source.scrollLeft);
  }, [synchronize]);

  useLayoutEffect(() => {
    if (previousRange.current !== rangeKey) {
      previousRange.current = rangeKey;
      position.current = 0;
    }
    // A treatment lane can remount while the plot remains mounted after filtering.
    synchronize();
    if (typeof ResizeObserver === "undefined" || !root.current) return;
    const observer = new ResizeObserver(() => synchronize());
    observer.observe(root.current);
    for (const peer of root.current.querySelectorAll<HTMLElement>("[data-measurement-time-scroll]")) observer.observe(peer);
    return () => observer.disconnect();
  });

  return { ref: root, onScrollCapture };
}

function prepareCharts(state: DemoState, patientId: string, suppliedSeries?: MeasurementSeries[], contextSeries?: MeasurementSeries[]) {
  const patientSeries = measurementSeries(state.measurementResults.filter((item) => item.patientId === patientId));
  const allSeries = suppliedSeries ?? patientSeries;
  const identitySeries = [...patientSeries, ...(contextSeries ?? []), ...allSeries];
  const identities = [...new Set(identitySeries.map(raterIdentity))].sort();
  const raterStyles = new Map(identities.map((key, index) => [key, styles[index % styles.length]]));
  const names = new Map(identitySeries.map((series) => [raterIdentity(series), personLabel(series)]));
  const raterLabels = new Map(identities.map((key) => {
    const name = names.get(key)!;
    const sameName = identities.filter((identity) => names.get(identity) === name);
    return [key, sameName.length > 1 ? `${name} (${sameName.indexOf(key) + 1})` : name];
  }));
  const groups = new Map<string, MeasurementSeries[]>();
  for (const series of allSeries) {
    const key = series.key.split("|").slice(0, 5).join("|");
    groups.set(key, [...(groups.get(key) ?? []), series]);
  }
  const dates = (contextSeries ?? allSeries).flatMap((series) => series.points.map((point) => point.date)).filter((date) => Number.isFinite(timestamp(date))).sort();
  const range: DateRange | null = dates.length ? { first: dates[0], last: dates.at(-1)!, start: timestamp(dates[0]), end: timestamp(dates.at(-1)!) } : null;
  const treatmentRecords: TreatmentRecord[] = [
    ...state.medicationEvents.filter((item) => item.patientId === patientId).map((record) => ({ kind: "medication" as const, record })),
    ...state.interventionEvents.filter((item) => item.patientId === patientId).map((record) => ({ kind: "intervention" as const, record })),
  ];
  const events: TreatmentEvent[] = treatmentRecords
    .toSorted((left, right) => left.record.occurredOn.localeCompare(right.record.occurredOn) || left.record.id.localeCompare(right.record.id))
    .map((event, index) => ({ ...event, number: index + 1, inRange: Boolean(range && timestamp(event.record.occurredOn) >= range.start && timestamp(event.record.occurredOn) <= range.end) }));
  const orderedGroups = [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
  return { orderedGroups, range, events, raterStyles, raterLabels };
}

export function ConsolidatedMeasurementTrajectories({ patientId, series: suppliedSeries, defaultExpanded = false, embedded = false, headingLevel, collapsibleGroups = false, showHeader = true, showTreatmentHistory = true }: { patientId: string; series?: MeasurementSeries[]; defaultExpanded?: boolean; embedded?: boolean; headingLevel?: 2 | 3; collapsibleGroups?: boolean; showHeader?: boolean; showTreatmentHistory?: boolean }) {
  const { state } = useDemo();
  const id = useId();
  const Heading = (headingLevel ?? (embedded ? 3 : 2)) === 3 ? "h3" : "h2";
  const { orderedGroups, range, events, raterStyles, raterLabels } = prepareCharts(state, patientId, suppliedSeries);
  const timeScroll = useAlignedChartScroll(JSON.stringify([patientId, range?.start, range?.end]));
  const chartContent = range ? <div className={`${embedded ? "" : "mt-5 "}space-y-8`} {...timeScroll}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-2 border-b border-divider pb-4"><p className="text-sm font-semibold text-heading">{dateLabel(range.first)}{range.first !== range.last ? ` to ${dateLabel(range.last)}` : ""}</p><p className="text-xs leading-5 text-text-secondary">All charts use the same date axis. Each measure keeps its own score scale.</p></div>
    <TreatmentTimeline events={events} range={range} />
    {orderedGroups.map(([key, series]) => <CompatibleGroup key={`${patientId}:${key}`} series={series} range={range} events={events.filter((event) => event.inRange)} raterStyles={raterStyles} raterLabels={raterLabels} collapsible={collapsibleGroups} />)}
  </div> : null;

  return <Section>
    {showHeader ? <SectionHeader><div className="flex items-start justify-between gap-3"><div><Heading className="font-serif text-2xl text-heading">Measurements over time</Heading><p className="mt-2 max-w-prose text-sm leading-6 text-text-secondary">Compare recorded results and treatment dates. Each person's ratings remain a separate series.</p></div><Activity className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" /></div><EvidenceInfo explanationKey="uc-11-medication-history-and-outcome-charts" /></SectionHeader> : null}
    <SectionContent variant={showHeader ? "section" : "flush"}>
      {!range ? <EmptyState compact className="border-t-0" icon={Activity} title="No trajectory to show yet" description="Submitted numeric results will appear here with their original dates. Missing responses are not plotted or converted to zero." /> : embedded ? chartContent : <Disclosure open={defaultExpanded} className="border-t-0 py-0">
        <summary>Show trajectories with treatment context</summary>
        {chartContent}
      </Disclosure>}
      {showTreatmentHistory ? <TreatmentHistory events={events} headingId={`${id}-treatment-heading`} hasChartDates={Boolean(range)} /> : null}
      <p className="mt-5 max-w-prose text-xs leading-6 text-text-secondary">Treatment events provide temporal context only. Recorded changes do not establish a treatment effect. Incompatible instruments, versions and scoring methods are kept in separate charts.</p>
    </SectionContent>
  </Section>;
}

/** Inline result-row chart. The parent owns the visible measure heading and latest values. */
export function CombinedMeasurementResultChart({ patientId, series, contextSeries }: { patientId: string; series: MeasurementSeries[]; contextSeries?: MeasurementSeries[] }) {
  const { state } = useDemo();
  const id = useId();
  const [showTreatmentRecords, setShowTreatmentRecords] = useState(false);
  const { orderedGroups, range, events, raterStyles, raterLabels } = prepareCharts(state, patientId, series, contextSeries);
  const timeScroll = useAlignedChartScroll(JSON.stringify([patientId, range?.start, range?.end]));
  if (!range || !orderedGroups.length) return <p className="text-sm leading-6 text-text-secondary">No numeric measurements match these filters.</p>;

  return <div className="min-w-0 space-y-4" data-ui="combined-measurement-result-chart" {...timeScroll}>
    <p className="text-xs leading-5 text-text-secondary">{dateLabel(range.first)}{range.first !== range.last ? ` to ${dateLabel(range.last)}` : ""} · Shared date axis; this measure keeps its own score scale.</p>
    <TreatmentTimeline events={events} range={range} compact />
    {orderedGroups.map(([key, group]) => <CompatibleGroup key={`${patientId}:${key}`} series={group} range={range} events={events.filter((event) => event.inRange)} raterStyles={raterStyles} raterLabels={raterLabels} inline />)}
    {events.length ? <Disclosure className="py-2" open={showTreatmentRecords} onToggle={(event) => setShowTreatmentRecords(event.currentTarget.open)}>
      <summary>View treatment records and sources</summary>
      <TreatmentHistory events={events} headingId={`${id}-treatment-heading`} hasChartDates embedded />
    </Disclosure> : null}
    <p className="text-xs leading-5 text-text-secondary">Treatment dates provide context only and do not establish a treatment effect.</p>
  </div>;
}

function TreatmentTimeline({ events, range, compact = false }: { events: TreatmentEvent[]; range: DateRange; compact?: boolean }) {
  const modalId = useId();
  const theme = useUiTheme();
  const returnFocus = useRef<HTMLButtonElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ date: string; left: number; top: number; above: boolean; width: number } | null>(null);
  const inRange = events.filter((event) => event.inRange);
  const grouped = new Map<string, TreatmentEvent[]>();
  for (const event of inRange) grouped.set(event.record.occurredOn, [...(grouped.get(event.record.occurredOn) ?? []), event]);
  const selectedEvents = selectedDate ? events.filter(event => event.record.occurredOn === selectedDate) : events;
  const tooltipEvents = tooltip ? grouped.get(tooltip.date) ?? [] : [];
  const scope = events.map(event => `${event.kind}:${event.record.id}`).join("|");
  function cancelHide() { if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; } }
  function hideTooltip() { cancelHide(); setTooltip(null); }
  function queueHide() { cancelHide(); hideTimer.current = setTimeout(() => setTooltip(null), 120); }
  function showTooltip(date: string, target: HTMLButtonElement) {
    cancelHide();
    const rect = target.getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 24);
    const above = rect.bottom + 140 > window.innerHeight;
    setTooltip({ date, width, left: Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)), top: above ? rect.top - 8 : rect.bottom + 8, above });
  }
  function openRecords(target: HTMLButtonElement, date: string | null) {
    hideTooltip(); returnFocus.current = target; setSelectedDate(date); setModalOpen(true);
  }
  useEffect(() => { hideTooltip(); setModalOpen(false); setSelectedDate(null); }, [scope]);
  useEffect(() => () => cancelHide(), []);
  useEffect(() => {
    if (!tooltip) return;
    const dismiss = () => setTooltip(null);
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("scroll", dismiss, true); window.addEventListener("resize", dismiss); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("scroll", dismiss, true); window.removeEventListener("resize", dismiss); window.removeEventListener("keydown", key); };
  }, [Boolean(tooltip)]);

  return <section aria-label="Treatment dates on the measurement timeline">
    <div className="flex flex-wrap items-baseline justify-between gap-3">{compact ? <p className="text-xs font-semibold text-heading">Treatment context</p> : <h3 className="text-sm font-semibold text-heading">Treatment context</h3>}<p className="text-xs text-text-secondary">{inRange.length} recorded {inRange.length === 1 ? "event" : "events"} within these dates</p></div>
    {inRange.length ? <div className="mt-3 overflow-x-auto" data-measurement-time-scroll="lane" tabIndex={0} role="region" aria-label="Scrollable treatment timeline"><div className="relative min-w-[34rem]">
      <svg viewBox="0 0 720 90" className="block min-w-[34rem] w-full" role="img" aria-label={`Recorded treatment events from ${dateLabel(range.first)} to ${dateLabel(range.last)}. Event numbers identify the recorded treatment events.`}>
        <line x1={plot.left} x2={plot.right} y1="36" y2="36" stroke="var(--color-divider)" />
        {[...grouped.entries()].map(([date, sameDay]) => { const x = xPosition(date, range); return <g key={date} data-treatment-date={date}><line x1={x} x2={x} y1="20" y2="47" stroke="var(--color-text-secondary)" /><circle cx={x} cy="36" r="4" fill="var(--color-heading)" /><text x={x} y="14" textAnchor="middle" className="fill-heading text-[16px] font-semibold">T{sameDay[0].number}{sameDay.length > 1 ? ` + ${sameDay.length - 1}` : ""}</text></g>; })}
        <AxisDates range={range} y={73} />
      </svg>
      {[...grouped.entries()].map(([date, sameDay]) => <Button key={date} variant="ghost" className="treatment-dot-trigger" style={{ left: `${xPosition(date, range) / 720 * 100}%`, top: "40%" }} aria-label={sameDay.map(event => `T${event.number} ${dateLabel(date)} ${treatmentTitle(event)}`).join("; ")} aria-describedby={tooltip?.date === date ? `${modalId}-tooltip` : undefined} aria-haspopup="dialog" onMouseEnter={event => showTooltip(date, event.currentTarget)} onMouseLeave={queueHide} onFocus={event => showTooltip(date, event.currentTarget)} onBlur={hideTooltip} onClick={event => openRecords(event.currentTarget, date)} />)}
    </div></div> : <p className="mt-3 text-sm leading-6 text-text-secondary">No treatment events were recorded within the chart dates.</p>}
    {events.length ? <Button variant="link" className="mt-2 min-h-11 text-sm" aria-haspopup="dialog" onClick={event => openRecords(event.currentTarget, null)}>View treatments<span className="text-xs text-text-secondary">({events.length})</span></Button> : null}
    {tooltip && tooltipEvents.length ? createPortal(<div role="tooltip" id={`${modalId}-tooltip`} className={`treatment-dot-tooltip${theme === "family" ? " family-ui-scope" : ""}`} style={{ position: "fixed", width: tooltip.width, left: tooltip.left, top: tooltip.top, transform: tooltip.above ? "translateY(-100%)" : undefined }} onMouseEnter={cancelHide} onMouseLeave={queueHide}>
      <p className="text-xs text-text-secondary">{dateLabel(tooltip.date)}</p>
      {tooltipEvents.map(event => <p key={`${event.kind}-${event.record.id}`} className="mt-2 text-sm font-semibold text-heading">T{event.number} · {treatmentTitle(event)}</p>)}
    </div>, document.body) : null}
    {modalOpen && selectedEvents.length ? <Modal title={selectedDate && selectedEvents.length === 1 ? treatmentTitle(selectedEvents[0]) : selectedDate ? `Treatments on ${dateLabel(selectedDate)}` : "Treatments"} context="Recorded treatment context" closeLabel="Close treatment details" returnFocusRef={returnFocus} onClose={() => setModalOpen(false)}>
      <ModalActions cancelLabel="Close" />
      <TreatmentHistory events={selectedEvents} headingId={`${modalId}-record`} hasChartDates embedded />
      <p className="mt-5 text-xs leading-6 text-text-secondary">Treatment dates provide context only and do not establish a treatment effect.</p>
    </Modal> : null}
  </section>;
}

function CompatibleGroup({ series, range, events, raterStyles, raterLabels, inline = false, collapsible = false }: { series: MeasurementSeries[]; range: DateRange; events: TreatmentEvent[]; raterStyles: Map<string, (typeof styles)[number]>; raterLabels: Map<string, string>; inline?: boolean; collapsible?: boolean }) {
  const id = useId();
  const [hidden, setHidden] = useState<string[]>([]);
  const labelFor = (item: MeasurementSeries) => raterLabels.get(raterIdentity(item))!;
  const sorted = series.toSorted((left, right) => left.informant.localeCompare(right.informant) || labelFor(left).localeCompare(labelFor(right)) || left.key.localeCompare(right.key));
  const parts = sorted[0].key.split("|");
  const firstResult = sorted[0].points[0].result;
  const domain = sentenceLabel(measurementDomainLabel(firstResult.instrumentKey, parts[4] ?? "result"));
  const instrument = instrumentName(firstResult.instrumentKey);
  const merged: MeasurementSeries = { ...sorted[0], points: sorted.flatMap((item) => item.points).sort((left, right) => left.date.localeCompare(right.date)) };
  const scale = trajectoryScale(merged);
  const y = (value: number) => plot.top + ((scale.maximum - value) / Math.max(.0001, scale.maximum - scale.minimum)) * (plot.bottom - plot.top);
  const visible = sorted.filter((item) => !hidden.includes(item.key));
  const chartLabel = `${instrument} ${domain} trajectories from ${dateLabel(range.first)} to ${dateLabel(range.last)}. Each informant and rater remains separate.`;
  function toggle(key: string) { setHidden((previous) => previous.includes(key) ? previous.filter((value) => value !== key) : [...previous, key]); }

  const Container = collapsible && !inline ? Disclosure : "section";
  return <Container className={inline ? "min-w-0" : collapsible ? "family-measurement-group py-6" : "border-t border-divider pt-6"} aria-labelledby={inline ? undefined : `${id}-heading`} aria-label={inline ? `${instrument}: ${domain} combined measurement chart` : undefined} data-compatible-key={parts.slice(0, 5).join("|")}>
    {inline ? null : collapsible ? <summary className="family-score-summary">
      <h3 id={`${id}-heading`} className="font-serif text-xl font-normal text-heading">{instrument}: {domain}</h3>
      <span className="family-score-caption">Latest recorded scores</span>
      <span className="family-score-grid">
        {sorted.map(item => { const latest = item.points.at(-1)!; return <span key={item.key} className="family-score-person"><span className="family-score-person-label">{labelFor(item)}</span>{" "}<strong className="family-score-value">{latest.value.toFixed(2)}</strong><time dateTime={latest.date} className="family-score-date">{dateLabel(latest.date)}</time></span>; })}
      </span>
    </summary> : <header><h3 id={`${id}-heading`} className="font-serif text-xl text-heading">{instrument}: {domain}</h3></header>}
    {collapsible ? <div className="family-chart-toolbar"><p className="family-chart-toolbar-title">People shown</p><p className="family-chart-toolbar-hint">Select a person to show or hide their results.</p></div> : inline ? null : <header className="mt-2"><p className="text-xs leading-5 text-text-secondary">Instrument version {firstResult.instrumentVersion} · {scoreMethodName(firstResult.scoringKey)} version {firstResult.scoringVersion}</p><p className="mt-2 text-xs leading-5 text-text-secondary">Choose a person to show or hide their series. Points retain their recorded dates.</p></header>}
    <div className={collapsible ? "family-chart-people" : "mt-3 flex flex-wrap gap-x-3 gap-y-1"} role="group" aria-label={`People reporting ${domain}`}>
      {sorted.map((item) => { const style = raterStyles.get(raterIdentity(item))!; const active = !hidden.includes(item.key); return <Button key={item.key} variant="ghost" className={`${collapsible ? "family-chart-person" : "justify-start px-2 text-xs"} ${active ? "text-heading" : "text-text-secondary"}`} aria-pressed={active} aria-label={`${active ? "Hide" : "Show"} ${labelFor(item)} for ${domain}`} onClick={() => toggle(item.key)}><span aria-hidden="true" className="inline-block size-2.5 shrink-0 border-2" style={{ borderColor: style.stroke, background: active ? style.stroke : "transparent", borderRadius: style.marker === "circle" ? "999px" : "0", transform: style.marker === "diamond" ? "rotate(45deg)" : undefined }} /><span>{inline || collapsible ? labelFor(item) : `${labelFor(item)}: ${item.points.at(-1)!.value.toFixed(2)}`}</span></Button>; })}
    </div>
    {visible.length ? null : <p role="status" className="mt-3 text-sm text-text-secondary">No people selected. Choose a person above to show their results.</p>}
    <div className={collapsible ? "family-chart-plot overflow-x-auto" : "mt-3 overflow-x-auto"} data-measurement-time-scroll="plot" tabIndex={0} role="region" aria-label={`Scrollable chart for ${domain}`}><svg viewBox="0 0 720 210" className="block min-w-[34rem] w-full" role="img" aria-label={chartLabel}>
      {[0, .25, .5, .75, 1].map((fraction) => { const value = scale.maximum - ((scale.maximum - scale.minimum) * fraction); const at = plot.top + fraction * (plot.bottom - plot.top); return <g key={fraction}><line x1={plot.left} x2={plot.right} y1={at} y2={at} stroke="var(--color-divider)" /><text x={plot.left - 10} y={at + 4} textAnchor="end" className="fill-text-secondary text-[16px] tabular-nums">{Number(value.toFixed(2))}</text></g>; })}
      {events.map((event) => <line key={`${event.kind}-${event.record.id}`} data-context-date={event.record.occurredOn} x1={xPosition(event.record.occurredOn, range)} x2={xPosition(event.record.occurredOn, range)} y1={plot.top} y2={plot.bottom} stroke="var(--color-text-secondary)" strokeDasharray="3 5" opacity=".45"><title>T{event.number}: {treatmentTitle(event)}</title></line>)}
      {sorted.map((item) => { if (hidden.includes(item.key)) return null; const style = raterStyles.get(raterIdentity(item))!; const points = item.points.filter((point) => Number.isFinite(timestamp(point.date))); return <g key={item.key} data-rater-series={item.key}>{points.length > 1 ? <polyline data-rater-line={item.key} points={points.map((point) => `${xPosition(point.date, range)},${y(point.value)}`).join(" ")} fill="none" stroke={style.stroke} strokeWidth="2.5" strokeDasharray={style.dash} /> : null}{points.map((point) => <g key={point.id} data-measurement-date={point.date} data-measurement-value={point.value}><Marker x={xPosition(point.date, range)} y={y(point.value)} style={style} /><title>{labelFor(item)}: {point.value.toFixed(2)} on {dateLabel(point.date)}</title></g>)}</g>; })}
      <AxisDates range={range} y={194} />
    </svg></div>
    <p className="mt-2 text-xs leading-5 text-text-secondary sm:hidden">Scroll the chart to explore dates. The data table below lists every recorded value.</p>
    {merged.points.length === 1 ? <p className="mt-3 text-xs text-text-secondary">One observation is shown as a point. A trajectory needs another result from the same person.</p> : null}
    <Disclosure className={collapsible ? "family-chart-source mt-4" : "mt-4"}><summary>{collapsible ? "Recorded values and sources" : "View accessible data table and provenance"}</summary><p className="mt-3 text-xs leading-6 text-text-secondary">{instrument} version {firstResult.instrumentVersion}. {scoreMethodName(firstResult.scoringKey)} version {firstResult.scoringVersion}. Individual raters are kept separate.</p><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">{instrument}: {domain} recorded values and source references</caption><thead><tr className="border-b border-divider text-xs text-text-secondary"><th scope="col" className="py-3 pr-4 font-semibold">Date</th><th scope="col" className="py-3 pr-4 font-semibold">Person reporting</th><th scope="col" className="py-3 pr-4 font-semibold">Value</th><th scope="col" className="py-3 font-semibold">Source record</th></tr></thead><tbody>{merged.points.toReversed().map((point) => <tr key={`${point.result.raterKey}-${point.id}`} className="border-b border-divider last:border-0"><td className="py-3 pr-4 whitespace-nowrap"><time dateTime={point.date}>{dateLabel(point.date)}</time></td><td className="py-3 pr-4">{point.result.raterLabel ?? roleName(point.result.informant)}<span className="mt-1 block break-all text-xs text-text-secondary">Rater reference: {point.result.raterKey ?? `${point.result.informant}:unidentified`}</span></td><td className="py-3 pr-4 font-semibold tabular-nums">{point.value.toFixed(2)}</td><td className="py-3 text-xs text-text-secondary"><span className="block">{point.result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"}</span><span className="mt-1 block break-all">{point.result.id}</span></td></tr>)}</tbody></table></div></Disclosure>
  </Container>;
}

function AxisDates({ range, y }: { range: DateRange; y: number }) {
  const ticks = dateTicks(range);
  return <>{ticks.map((time, index) => { const x = range.start === range.end ? (plot.left + plot.right) / 2 : plot.left + (index / (ticks.length - 1)) * (plot.right - plot.left); return <text key={time} x={x} y={y} textAnchor={ticks.length === 1 ? "middle" : index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"} className="fill-text-secondary text-[16px]">{shortDate(time)}</text>; })}</>;
}

function TreatmentHistory({ events, headingId, hasChartDates, embedded = false }: { events: TreatmentEvent[]; headingId: string; hasChartDates: boolean; embedded?: boolean }) {
  return <section className={embedded ? "mt-4" : "mt-8 border-t border-divider pt-6"} aria-label={embedded ? "Treatment records" : undefined} aria-labelledby={embedded ? undefined : headingId}>{!embedded ? <h3 id={headingId} className="font-serif text-xl text-heading">Recorded treatment context</h3> : null}
    {events.length ? <ol className={embedded ? "divide-y divide-divider border-y border-divider" : "mt-4 divide-y divide-divider border-y border-divider"}>{events.map((event) => { const { record, number, inRange } = event; return <li key={`${event.kind}-${record.id}`} id={`${headingId}-${event.kind}-${number}`} tabIndex={-1} className="grid scroll-mt-24 gap-2 py-4 sm:grid-cols-[9rem_minmax(0,1fr)]" data-treatment-record={record.id}><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-text-secondary"><span className="font-semibold text-heading">T{number}</span><time dateTime={record.occurredOn}>{dateLabel(record.occurredOn)}</time></div><div className="min-w-0"><p className="mb-1 text-xs text-text-secondary">{event.kind === "medication" ? "Medication" : `Intervention · ${sentenceLabel(event.record.interventionType)}`}</p><p className="text-sm font-semibold text-heading">{treatmentTitle(event)}</p><p className="mt-1 text-sm leading-6 text-text-secondary">{treatmentDetail(event)}</p>{event.kind === "medication" && event.record.adherence ? <p className="mt-1 text-sm text-text-secondary">Reported adherence: {event.record.adherence}</p> : null}{event.kind === "medication" && event.record.reason ? <p className="mt-1 text-sm leading-6 text-text-secondary">{event.record.reason}</p> : null}{event.kind === "intervention" && event.record.endedOn ? <p className="mt-1 text-sm text-text-secondary">Ended <time dateTime={event.record.endedOn}>{dateLabel(event.record.endedOn)}</time></p> : null}{hasChartDates && !inRange ? <p className="mt-1 text-xs text-text-secondary">Outside chart dates</p> : null}<InlineDisclosure label="Source" accessibleLabel={`Source for ${treatmentTitle(event)}, ${dateLabel(record.occurredOn)}`} className="mt-2"><p className="mt-2 break-all text-xs leading-5 text-text-secondary">{sentenceLabel(record.sourceKind)} · {record.sourceRecordKey || record.id}</p></InlineDisclosure></div></li>; })}</ol> : <p className="mt-3 text-sm leading-6 text-text-secondary">No treatment events recorded.</p>}
  </section>;
}

function Marker({ x, y, style }: { x: number; y: number; style: (typeof styles)[number] }) {
  if (style.marker === "square") return <rect x={x - 4} y={y - 4} width="8" height="8" fill={style.stroke} />;
  if (style.marker === "diamond") return <rect x={x - 4} y={y - 4} width="8" height="8" fill={style.stroke} transform={`rotate(45 ${x} ${y})`} />;
  return <circle cx={x} cy={y} r="4.5" fill={style.stroke} />;
}
