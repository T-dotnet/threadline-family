import { ArrowLeft, ArrowRight, ClipboardList, FileText } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { syntheticNavigatorEvidencePackage, syntheticSnap5Exchange } from "../data/import-fixtures";
import { Button } from "../ui/button";
import { FormIntro } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { FeedbackNotice } from "../ui/save-feedback";
import { DividerList, Section, SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";

type ImportKind = "evidence" | "measurement";
const sources = [
  { kind: "measurement", title: "SNAP-5 ecosystem", description: "A synthetic measurement with original responses, source dates and instrument version.", action: "Preview measurement", icon: ClipboardList },
  { kind: "evidence", title: "Evidence Package", description: "A synthetic Navigator package with background, separate perspectives and historical evidence.", action: "Preview package", icon: FileText },
] as const;

export function EvidenceImportActions({ patientId, onBusyChange, onSaved, actionsActive = true, showPreviewBack = false }: {
  patientId: string; onBusyChange?(busy: boolean): void; onSaved?(message: string): void; actionsActive?: boolean; showPreviewBack?: boolean;
}) {
  const demo = useDemo();
  const [preview, setPreview] = useState<ImportKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const saving = useRef(false);
  const id = useId();
  const selectedSource = useRef<ImportKind | null>(null);
  const sourceTriggers = useRef<Partial<Record<ImportKind, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (preview) document.getElementById(`${id}-preview`)?.focus();
    else if (selectedSource.current) sourceTriggers.current[selectedSource.current]?.focus();
  }, [id, preview]);

  if (demo.user?.role !== "clinician") return null;

  function choose(kind: ImportKind) {
    selectedSource.current = kind;
    setPreview(kind); setError(""); setNotice("");
  }

  async function runImport() {
    if (!preview || saving.current) return;
    saving.current = true; setBusy(true); onBusyChange?.(true); setError("");
    let message = "";
    try {
      if (preview === "evidence") await demo.importEvidencePackage(patientId, { ...syntheticNavigatorEvidencePackage, subject: { ...syntheticNavigatorEvidencePackage.subject, externalId: patientId } });
      else await demo.importMeasurement(patientId, { ...syntheticSnap5Exchange, subject: { ...syntheticSnap5Exchange.subject, externalId: patientId } });
      message = preview === "evidence" ? "Evidence Package imported. Its source snapshot is immutable." : "Historical measurement imported. Original responses and dates were retained.";
      setPreview(null); setNotice(message);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The import did not complete. Try again.");
    } finally {
      saving.current = false; setBusy(false); onBusyChange?.(false);
    }
    if (message) onSaved?.(message);
  }

  const source = preview === "evidence" ? syntheticNavigatorEvidencePackage : syntheticSnap5Exchange;
  return <div className="space-y-5">
    <FormIntro>Import existing measurements or an evidence package. Review the source before adding it to this record.</FormIntro>
    <FeedbackNotice tone="success">{notice}</FeedbackNotice>
    {preview ? <Section className="space-y-5 pt-5">
      {showPreviewBack ? <Button variant="ghost" disabled={busy} onClick={() => { setPreview(null); setError(""); }}><ArrowLeft className="size-4" aria-hidden="true" />Back to import sources</Button> : null}
      <SectionHeading id={`${id}-preview`} level={3} tabIndex={-1}>{preview === "evidence" ? "Synthetic Navigator Evidence Package" : "Synthetic snap5.org ecosystem measurement"}</SectionHeading>
      <LabelValueList collapse={false}>
        <LabelValue label="Client">{demo.state.patients.find((patient) => patient.id === patientId)?.givenName ?? patientId}</LabelValue>
        <LabelValue label="Source">{preview === "evidence" ? "Threadline Navigator (synthetic)" : "SNAP-5 ecosystem (synthetic)"}</LabelValue>
        <LabelValue label="Source version">{source.sourceVersion}</LabelValue>
        <LabelValue label="Exported">{new Date(source.exportedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}</LabelValue>
      </LabelValueList>
      <p className="text-sm leading-6 text-text-secondary">{preview === "evidence" ? "The original package, source dates and separate perspectives will be retained. Candidate goals remain unconfirmed evidence for clinician review." : "The original instrument version, responses, person reporting and source dates will be retained. This preview uses the interim SWAN definition."}</p>
      <p className="text-sm leading-6 text-text-secondary">The import checks the patient match, transfer authorisation and checksum before saving. Importing the same source version again keeps the existing record.</p>
      <FeedbackNotice tone="error">{error}</FeedbackNotice>
      {actionsActive ? <ModalActions busy={busy} onCancel={() => { setPreview(null); setError(""); }}>
        <Button disabled={busy} onClick={() => void runImport()}>{busy ? "Importing..." : "Authorise import"}</Button>
      </ModalActions> : null}
    </Section> : <DividerList role="list" aria-label="Import sources" className="border-t border-divider">
      {sources.map(({ kind, title, description, action, icon: Icon }) => <div key={kind} role="listitem" className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-4 py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4">
        <Icon className="mt-0.5 size-5 text-primary" aria-hidden="true" />
        <div className="min-w-0"><SectionHeading id={`${id}-${kind}`} level={3}>{title}</SectionHeading><p className="mt-1 max-w-prose text-sm leading-6 text-text-secondary">{description}</p></div>
        <Button ref={(element) => { sourceTriggers.current[kind] = element; }} variant="secondary" aria-describedby={`${id}-${kind}`} className="col-start-2 justify-self-start sm:col-start-3 sm:self-center" onClick={() => choose(kind)}>{action}<ArrowRight className="size-4" aria-hidden="true" /></Button>
      </div>)}
    </DividerList>}
  </div>;
}
