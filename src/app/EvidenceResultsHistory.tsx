import { useId, useState, type ReactNode } from "react";
import type { DemoState, MeasurementResult, StoredEvidenceImport, StoredMeasurementImport } from "../domain/model";
import { displayDate } from "../domain/longitudinal";
import { instrumentName, roleName } from "../domain/presentation";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DisclosureTrigger } from "../ui/inline-disclosure";
import { RecordHeading, RecordMetadata } from "../ui/record-timeline";
import { EvidencePackageHistory } from "./EvidencePackageHistory";
import { useDemo } from "./use-demo";

type Metadata = { key: string; date: string; measure: string; measureKey: string; person: string; personKey: string; searchText: string };
export type EvidenceHistoryEntryModel = Metadata & (
  { kind: "import"; imports: StoredMeasurementImport[] } |
  { kind: "package"; packages: StoredEvidenceImport[] } |
  { kind: "submission"; result: MeasurementResult }
);

function record(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}

function importDetails(item: StoredMeasurementImport) {
  const source = record(item.originalImport);
  const informant = record(source.informant ?? item.informantIdentity);
  return { source, informant, date: source.measuredAt ?? item.measuredAt ?? source.recordedAt ?? item.recordedAt ?? item.importedAt,
    person: informant.displayLabel ?? roleName(item.respondent), measure: source.instrument?.displayName ?? instrumentName(item.instrumentKey) };
}

/** Keep unplotted sources discoverable without reproducing the collected-results timeline. */
export function additionalEvidenceEntries(state: DemoState, patientId: string): EvidenceHistoryEntryModel[] {
  const entries: EvidenceHistoryEntryModel[] = [];
  const imports = new Map<string, StoredMeasurementImport[]>();
  const seenImports = new Set<string>();
  for (const item of state.measurementImports) {
    if (item.patientId !== patientId || seenImports.has(item.importId)) continue;
    seenImports.add(item.importId);
    const { source, informant } = importDetails(item);
    const key = JSON.stringify(["import", item.instrumentKey, item.instrumentVersion, source.scoring?.methodologyKey ?? null,
      source.scoring?.methodologyVersion ?? null, source.sourceSystem ?? null, item.respondent, informant.sourceId ?? item.importId]);
    const group = imports.get(key) ?? [];
    group.push(item); imports.set(key, group);
  }
  for (const [key, items] of imports) {
    items.sort((a, b) => importDetails(b).date.localeCompare(importDetails(a).date));
    const { date, person, measure, informant } = importDetails(items[0]);
    entries.push({ kind: "import", key, imports: items, date, measure, measureKey: items[0].instrumentKey, person,
      personKey: JSON.stringify([items[0].respondent, informant.sourceId ?? items[0].importId]),
      searchText: [measure, person, roleName(items[0].respondent), "historical import", ...items.flatMap((item) => {
        const detail = importDetails(item);
        return [detail.date, displayDate(detail.date), detail.source.sourceSystem, detail.source.sourceRecordId, detail.source.sourceVersion];
      })].join(" ").toLocaleLowerCase("en-AU") });
  }
  const packages = new Map<string, StoredEvidenceImport[]>();
  const seenPackages = new Set<string>();
  for (const item of state.evidenceImports) {
    if (item.patientId !== patientId || seenPackages.has(item.id ?? item.packageId)) continue;
    seenPackages.add(item.id ?? item.packageId);
    const key = JSON.stringify(["package", item.sourceSystem, item.sourceRecordId]);
    const group = packages.get(key) ?? [];
    group.push(item); packages.set(key, group);
  }
  for (const [key, items] of packages) {
    items.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
    const itemIds = new Set(items.map((item) => item.id));
    const perspectives = [...new Set(state.evidenceImportItems.filter((item) => item.patientId === patientId && itemIds.has(item.evidenceImportId))
      .map((item) => String(item.informant.displayLabel ?? roleName(String(item.informant.role ?? "Source")))))];
    const person = perspectives.length > 1 ? "Multiple perspectives" : perspectives[0] ?? "Source not recorded";
    entries.push({ kind: "package", key, packages: items, date: items[0].importedAt, measure: "Evidence package", measureKey: "evidence-package", person,
      personKey: JSON.stringify(["package", person]),
      searchText: ["evidence package", person, ...perspectives, ...items.flatMap((item) => [item.sourceSystem, item.sourceRecordId, item.sourceVersion, item.importedAt, displayDate(item.importedAt)])].join(" ").toLocaleLowerCase("en-AU") });
  }
  for (const result of state.measurementResults) {
    if (result.patientId !== patientId || Object.values(result.values).some((value) => typeof value === "number" && Number.isFinite(value))) continue;
    const measure = state.instrumentDefinitions.find((item) => item.key === result.instrumentKey && item.version === result.instrumentVersion)?.displayName ?? instrumentName(result.instrumentKey);
    const person = result.raterLabel ?? roleName(result.informant);
    entries.push({ kind: "submission", key: `submission:${result.id}`, result, date: result.observedOn, measure, measureKey: result.instrumentKey,
      person, personKey: JSON.stringify([result.informant, result.raterKey ?? null]),
      searchText: [measure, person, result.observedOn, displayDate(result.observedOn)].join(" ").toLocaleLowerCase("en-AU") });
  }
  return entries;
}

function HistoryRow({ entry, children }: { entry: EvidenceHistoryEntryModel; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const label = `History for ${entry.measure}, ${entry.person}`;
  return <li className="grid min-w-0 gap-2 py-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
    <time dateTime={entry.date} className="text-xs leading-[1.5] text-text-secondary sm:pt-1">{displayDate(entry.date)}</time>
    <article className="min-w-0">
      <RecordHeading level={4}>{entry.measure}</RecordHeading>
      <RecordMetadata className="mt-1.5"><Badge tone="info">{entry.kind === "package" ? "Imported evidence" : entry.kind === "import" ? "Historical import" : "Original submission"}</Badge><span aria-hidden="true">·</span><span>{entry.person}</span>{entry.kind === "package" ? <><span aria-hidden="true">·</span><span className="break-all">{entry.packages[0].sourceSystem}</span></> : entry.kind === "import" ? <><span aria-hidden="true">·</span><span>Version {entry.imports[0].instrumentVersion}</span></> : null}</RecordMetadata>
      <div className="mt-2 min-w-0 text-sm"><DisclosureTrigger label="History" accessibleLabel={label} expanded={open} panelId={id} onToggle={() => { setVisited(true); setOpen((value) => !value); }} />{visited ? <div id={id} role="region" aria-label={label} hidden={!open} className="mt-5 border-t border-divider pt-4 text-sm">{children}</div> : null}</div>
    </article>
  </li>;
}

export function EvidenceHistoryEntry({ entry, patientId, onViewImport, onViewResponses }: {
  entry: EvidenceHistoryEntryModel; patientId: string;
  onViewImport(importId: string, trigger: HTMLButtonElement): void;
  onViewResponses(resultId: string, trigger: HTMLButtonElement): void;
}) {
  const { state } = useDemo();
  if (entry.kind === "package") return <HistoryRow entry={entry}>
    {entry.packages.map((item) => <EvidencePackageHistory key={item.id ?? item.packageId} item={item} patientId={patientId} />)}
  </HistoryRow>;
  if (entry.kind === "submission") return <HistoryRow entry={entry}>
    <p className="text-sm text-text-secondary">No numeric result was recorded. Original responses and missing-answer states are retained.</p>
    <Button variant="ghost" className="mt-2" onClick={(event) => onViewResponses(entry.result.id, event.currentTarget)}>View responses</Button>
  </HistoryRow>;
  return <HistoryRow entry={entry}>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <caption className="pb-3 text-left font-semibold text-heading">Imported measurements for {entry.measure}, {entry.person}</caption>
      <thead><tr className="border-b border-divider text-text-secondary"><th scope="col" className="pb-2 pr-3 font-semibold">Observed</th><th scope="col" className="pb-2 pr-3 font-semibold">Source</th><th scope="col" className="pb-2 font-semibold"><span className="sr-only">Original submission</span></th></tr></thead>
      <tbody>{entry.imports.map((item) => {
        const { source, date } = importDetails(item);
        const baseline = state.measurementBaselines.find((baseline) => baseline.patientId === patientId && baseline.measurementImportId === item.importId);
        return <tr key={item.importId} className="border-b border-divider">
          <td className="py-2 pr-3 align-top text-text-secondary"><time dateTime={date}>{displayDate(date)}</time><span className="mt-1 block text-xs">Imported {displayDate(item.importedAt)}</span></td>
          <td className="break-words py-2 pr-3 align-top text-text-secondary">{source.sourceSystem ?? "Historical import"}<span className="mt-1 block text-xs">Version {source.sourceVersion ?? item.instrumentVersion}</span>{baseline ? <span className="mt-1 block text-xs">{baseline.baselineType.replaceAll("_", " ")}</span> : null}</td>
          <td className="py-2 text-right align-top"><Button variant="ghost" onClick={(event) => onViewImport(item.importId, event.currentTarget)}>View responses<span className="sr-only"> for {entry.measure}, {entry.person}, {displayDate(date)}</span></Button></td>
        </tr>;
      })}</tbody>
    </table></div>
  </HistoryRow>;
}
