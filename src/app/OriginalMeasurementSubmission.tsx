import { InlineDisclosure } from "../ui/inline-disclosure";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { FileText } from "lucide-react";
import { useState } from "react";
import type { InstrumentDefinition, MeasurementResponse, ResponseValue } from "../domain/instrument";
import { displayDate } from "../domain/longitudinal";
import { instrumentName, roleName, scoreMethodName, titleCase } from "../domain/presentation";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { EmptyState } from "../ui/section";
import { MeasurementBaselineActions } from "./MeasurementBaselineActions";
import { useDemo } from "./use-demo";

type OriginalSubmissionProps = { patientId: string; resultId?: string; importId?: string; domainKey?: string; onBusyChange?(busy: boolean): void };

/** Preserve the selected source/domain when the caller opens another observation. */
export function OriginalMeasurementSubmission(props: OriginalSubmissionProps) {
  return <SubmissionReadingView key={JSON.stringify([props.patientId, props.resultId ?? null, props.importId ?? null, props.domainKey ?? null])} {...props} />;
}

function SubmissionReadingView({ patientId, resultId, importId, domainKey, onBusyChange }: OriginalSubmissionProps) {
  const { state, user } = useDemo();
  const [showFullSubmission, setShowFullSubmission] = useState(false);
  const result = !importId && resultId ? state.measurementResults.find((item) => item.patientId === patientId && item.id === resultId) : undefined;
  const imported = !resultId && importId ? state.measurementImports.find((item) => item.patientId === patientId && item.importId === importId) : undefined;
  if (!result && !imported) return <EmptyState compact level={3} icon={FileText} className="border-t-0" title="This submission is no longer available." description="Return to the record to view the submissions available for this client." />;

  const original = asRecord(imported?.originalImport);
  const instrument = asRecord(original.instrument);
  const scoring = asRecord(original.scoring);
  const informant = asRecord(original.informant);
  const authorisation = asRecord(original.sharingAuthorisation ?? imported?.sharingAuthorisation);
  const instrumentKey = result?.instrumentKey ?? imported!.instrumentKey;
  const instrumentVersion = result?.instrumentVersion ?? imported!.instrumentVersion;
  const definitionRecord = state.instrumentDefinitions.find((item) => item.key === instrumentKey && item.version === instrumentVersion);
  const definition = definitionRecord?.definition;
  const session = result ? state.measurementSessions.find((item) => item.patientId === patientId && item.id === result.sessionId) : undefined;
  const responses: MeasurementResponse[] = result ? session?.responses ?? [] : Array.isArray(original.responses) ? original.responses : [];
  const values: Record<string, unknown> = result?.values ?? asRecord(scoring.values);
  const scores = Object.entries(values).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]));
  const measure = imported ? text(instrument.displayName) ?? instrumentName(instrumentKey) : definition?.displayName ?? instrumentName(instrumentKey);
  const observedOn = result?.observedOn ?? text(original.measuredAt) ?? imported?.measuredAt ?? text(original.recordedAt) ?? imported?.recordedAt ?? imported!.importedAt;
  const person = result?.raterLabel ?? text(informant.displayLabel) ?? text(imported?.informantIdentity?.displayLabel) ?? roleName(result?.informant ?? imported!.respondent);
  const historical = Boolean(imported) || result?.sourceKind === "historical_import";
  const sourceLabel = historical ? "Historical import" : "Collected in Threadline";
  const sourceId = result?.id ?? imported!.importId;
  const baseline = state.measurementBaselines.find((item) => item.patientId === patientId && (result ? item.resultId === result.id : item.measurementImportId === imported!.importId));
  const scoringKey = result?.scoringKey ?? text(scoring.methodologyKey) ?? text(instrument.scoringMethod);
  const scoringVersion = result?.scoringVersion ?? text(scoring.methodologyVersion);
  const focused = Boolean(domainKey && !showFullSubmission);
  const recordedHashes = [session?.definitionHash, result?.calculationProvenance?.definitionHash, result?.calculationProvenance?.definition_hash, imported?.definitionHash,
    instrument.definitionHash, asRecord(scoring.calculationProvenance).definitionHash, imported?.scoringProvenance?.definitionHash].flatMap((value) => text(value) ? [String(value)] : []);
  const importedIdentityVerified = !imported || Boolean(text(instrument.key) && text(instrument.version) && recordedHashes.length
    && recordedHashes.every((hash) => /^[a-f0-9]{64}$/.test(hash)));
  const identityMatches = Boolean(importedIdentityVerified && definition && definition.key === instrumentKey && definition.version === instrumentVersion
    && definition.scoring?.key === scoringKey && definition.scoring?.version === scoringVersion
    && (!session?.instrumentKey || session.instrumentKey === instrumentKey) && (!session?.instrumentVersion || session.instrumentVersion === instrumentVersion)
    && (!text(instrument.key) || instrument.key === instrumentKey) && (!text(instrument.version) || instrument.version === instrumentVersion)
    && recordedHashes.every((hash) => Boolean(definitionRecord?.contentHash && hash === definitionRecord.contentHash)));
  const verifiedDefinition = identityMatches ? definition : undefined;
  const configuredOutput = domainKey ? verifiedDefinition?.scoring.outputs?.find((output) => output.key === domainKey) : undefined;
  const selectedDomainLabel = domainKey ? configuredOutput?.label ?? (imported && !verifiedDefinition ? domainKey : domainLabel(verifiedDefinition, domainKey)) : undefined;
  const itemKeys = domainKey ? configuredOutput?.itemKeys ?? (verifiedDefinition?.scoring.method === "domain_mean" ? verifiedDefinition.items.filter((item) => item.domainKey === domainKey).map((item) => item.key) : []) : [];
  const hasResponseMapping = Boolean(domainKey && scores.some(([key]) => key === domainKey) && itemKeys.length
    && itemKeys.every((key) => verifiedDefinition?.items.some((item) => item.key === key)));
  const visibleScores = focused ? scores.filter(([key]) => key === domainKey) : scores;
  const visibleResponses = focused ? hasResponseMapping ? responses.filter((response) => itemKeys.includes(response.itemKey)) : [] : responses;
  const responseDefinition = imported || domainKey ? verifiedDefinition : definition;

  return <article aria-label={focused ? `${selectedDomainLabel} submission` : `${measure} submission`} className="min-w-0">
    <header className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0"><h3 className="font-serif text-2xl leading-tight text-heading">{focused ? selectedDomainLabel : measure}</h3>{domainKey ? <p className="mt-2 text-sm leading-6 text-text-secondary">{focused ? measure : "Full submission"}</p> : null}</div>{domainKey ? <Button variant="ghost" className="shrink-0" onClick={() => setShowFullSubmission((value) => !value)}>{focused ? "View full submission" : `Back to ${selectedDomainLabel}`}</Button> : null}</div>
      <div className="mt-3 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-2 text-sm leading-6 text-text-secondary"><time dateTime={observedOn}>{displayDate(observedOn)}</time><span aria-hidden="true">·</span><span>{person}</span><Badge tone="info">{sourceLabel}</Badge>{baseline ? <Badge tone="success">{titleCase(baseline.baselineType)}</Badge> : null}</div>
    </header>

    <section aria-label="Recorded scores" className={focused ? "mt-4 border-b border-divider pb-4" : "mt-6 border-y border-divider py-5"}>
      {visibleScores.length ? <LabelValueList className="min-w-0">{visibleScores.map(([key, value]) => <LabelValue key={key} className="min-w-0" label={imported && !verifiedDefinition ? key : verifiedDefinition?.scoring.outputs?.find((output) => output.key === key)?.label ?? domainLabel(responseDefinition, key)}>{value.toFixed(2)}</LabelValue>)}</LabelValueList> : <p className="text-sm leading-6 text-text-secondary">{focused ? "No numeric score was recorded for this domain." : "No numeric score was recorded for this submission."}</p>}
    </section>

    {focused && !hasResponseMapping ? <section aria-label="Original responses" className="mt-5"><h4 className="text-base font-semibold text-heading">Responses</h4><p className="mt-3 text-sm leading-6 text-text-secondary">A verified response mapping is not available for this recorded score. View the full submission to inspect its original responses.</p></section> : <SubmissionResponses key={focused ? domainKey : "full"} responses={visibleResponses} definition={responseDefinition} openGroups={focused} />}

    <InlineDisclosure label="Source" accessibleLabel={`Source and scoring details for ${focused ? selectedDomainLabel : measure}, ${person}, ${displayDate(observedOn)}`} className="mt-5">
      <LabelValueList className="mt-4 min-w-0">
        <SourceValue label="Source">{sourceLabel}</SourceValue>
        <SourceValue label="Instrument version">{instrumentVersion}</SourceValue>
        {scoringKey ? <SourceValue label="Scoring method">{scoreMethodName(scoringKey)}{scoringVersion ? <span className="mt-1 block text-xs">Version {scoringVersion}</span> : null}</SourceValue> : null}
        <SourceValue label="Record reference">{sourceId}</SourceValue>
        {imported ? <><SourceValue label="Imported"><time dateTime={imported.importedAt}>{displayDate(imported.importedAt)}</time></SourceValue>{text(original.sourceSystem) ? <SourceValue label="Source system">{text(original.sourceSystem)}</SourceValue> : null}{text(original.sourceRecordId) ? <SourceValue label="Source record">{text(original.sourceRecordId)}</SourceValue> : null}{text(original.sourceVersion) ? <SourceValue label="Source version">{text(original.sourceVersion)}</SourceValue> : null}</> : null}
        {text(authorisation.reference) ? <SourceValue label="Sharing authorisation">{text(authorisation.grantedByRole) ? <span className="block">Granted by {roleName(String(authorisation.grantedByRole))}</span> : null}{text(authorisation.reference)}</SourceValue> : null}
      </LabelValueList>
      <p className="mt-4 text-xs leading-6 text-text-secondary">Missing responses retain their recorded state and are not converted to zero. Recorded changes do not establish a treatment effect.</p>
    </InlineDisclosure>
    {user?.role === "clinician" && !baseline ? <MeasurementBaselineActions patientId={patientId} source={result ? { resultId: result.id } : { measurementImportId: imported!.importId }} className="mt-5 border-t border-divider pt-5" onBusyChange={onBusyChange} /> : null}
  </article>;
}

function SubmissionResponses({ responses, definition, openGroups = false }: { responses: MeasurementResponse[]; definition?: InstrumentDefinition; openGroups?: boolean }) {
  const groups = new Map<string, { label: string; rows: { response: MeasurementResponse; item?: InstrumentDefinition["items"][number]; number: number }[] }>();
  responses.forEach((response, index) => {
    const itemIndex = definition?.items.findIndex((item) => item.key === response.itemKey) ?? -1;
    const item = itemIndex >= 0 ? definition!.items[itemIndex] : undefined;
    const key = item?.domainKey ?? "other-responses";
    const label = definition?.domains.find((domain) => domain.key === key)?.label ?? "Responses";
    const group = groups.get(key) ?? { label, rows: [] };
    group.rows.push({ response, item, number: itemIndex >= 0 ? itemIndex + 1 : index + 1 }); groups.set(key, group);
  });
  const missing = responses.filter((response) => response.state !== "answered").length;
  return <section aria-label="Original responses" className="mt-6">
    <header className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h4 className="text-base font-semibold text-heading">{openGroups ? "Responses" : "Original responses"}</h4><p className="text-xs leading-5 text-text-secondary">{responses.length} {responses.length === 1 ? "response" : "responses"}{missing ? ` · ${missing} not answered` : ""}</p></header>
    {!responses.length ? <p className="mt-3 text-sm leading-6 text-text-secondary">No original responses are available for this record.</p> : <div className="mt-3 border-b border-divider">{[...groups.entries()].map(([key, group]) => {
      const content = <ol aria-label={`${group.label} original responses`} className="divide-y divide-divider pb-3">{group.rows.map(({ response, item, number }) => <li key={response.itemKey} className="grid min-w-0 grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-3 text-sm leading-6 sm:grid-cols-[1.5rem_minmax(0,1fr)_minmax(4rem,9rem)]">
        <span aria-hidden="true" className="text-xs tabular-nums text-text-secondary">{number}</span><span className="min-w-0 break-words text-heading">{item?.prompt ?? response.itemKey}</span><span className="col-start-2 min-w-0 break-words font-semibold tabular-nums text-heading sm:col-start-auto sm:text-right">{response.state === "answered" ? rawLabel(response.rawValue) : titleCase(response.state)}</span>
      </li>)}</ol>;
      return openGroups ? <div key={key} role="group" aria-label={`${group.label} responses`}>{content}</div> : <Disclosure key={key} aria-label={`${group.label} responses`} className="group py-1"><summary className="flex items-center justify-between gap-3"><span>{group.label}</span><span className="flex items-center gap-3"><span className="text-xs font-normal text-text-secondary">{group.rows.length}</span></span></summary>{content}</Disclosure>;
    })}</div>}
  </section>;
}

function SourceValue({ label, children }: { label: string; children: import("react").ReactNode }) { return <LabelValue className="min-w-0" label={label}>{children}</LabelValue>; }
function asRecord(value: unknown): Record<string, any> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {}; }
function text(value: unknown): string | undefined { return typeof value === "string" && value ? value : undefined; }
function rawLabel(value: ResponseValue): string { return value && typeof value === "object" ? JSON.stringify(value) : String(value); }
function domainLabel(definition: InstrumentDefinition | undefined, key: string) {
  const rcadsLabels: Record<string, string> = { depression_raw: "Depression raw score", anxiety_raw: "Anxiety raw score", total_raw: "Combined raw score", depression_t: "Depression T-score", anxiety_t: "Anxiety T-score", total_t: "Combined T-score" };
  return rcadsLabels[key] ?? definition?.domains.find((domain) => domain.key === key)?.label ?? key.replaceAll("_", " ");
}
