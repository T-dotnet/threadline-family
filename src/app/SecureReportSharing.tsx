import { LabelValue, LabelValueList } from "../ui/label-value";
import { Section } from "../ui/section";
import { Disclosure } from "../ui/disclosure";
import { RefreshCw, Search, Send, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReviewReport } from "../domain/model";
import { createProfessionalReportPdf } from "../domain/professional-report";
import { acknowledgementMeaning, buildSyntheticRefI12, sha256Bytes } from "../domain/secure-messaging";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input, Select, Radio } from "../ui/input";
import { useDemo } from "./use-demo";

const scenarios = [
  ["positive_ack", "Positive acknowledgement"], ["negative_ack", "Negative acknowledgement"],
  ["missing_ack", "Missing acknowledgement"], ["temporary_failure", "Temporary transmission failure"],
  ["invalid_recipient", "Invalid recipient"], ["invalid_message", "Invalid message"], ["message_size_failure", "Message-size failure"],
] as const;

export function SecureReportSharing({ report }: { report: ReviewReport }) {
  const demo = useDemo();
  const [query, setQuery] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [scenario, setScenario] = useState("positive_ack");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const patient = demo.state.patients.find((item) => item.id === report.patientId);
  const existing = demo.state.secureMessages.find((item) => item.reportId === report.id && (!recipientId || item.recipientId === recipientId));
  const acknowledgement = existing ? demo.state.secureAcknowledgements.find((item) => item.messageId === existing.id) : undefined;
  const providers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return demo.state.syntheticProviderDirectory.filter((item) => !needle || `${item.clinicianName} ${item.practiceName}`.toLowerCase().includes(needle));
  }, [demo.state.syntheticProviderDirectory, query]);

  async function prepare() {
    const recipient = demo.state.syntheticProviderDirectory.find((item) => item.id === recipientId);
    if (!recipient || !patient || !demo.user) return;
    setBusy(true); setNotice("");
    try {
      const approverName = demo.state.users.find((item) => item.id === report.approvedBy)?.displayName ?? "Authorised approver";
      const pdf = await createProfessionalReportPdf(report, patient, approverName);
      const messageIdentifier = `MON-${crypto.randomUUID()}`;
      const built = buildSyntheticRefI12({
        messageIdentifier, generatedAt: new Date().toISOString(), reportId: report.id, reportVersion: report.version,
        reportTitle: report.title, patient: { id: patient.id, givenName: patient.givenName, dateOfBirth: patient.dateOfBirth },
        sender: { clinicianName: demo.user.displayName, organisationName: "Threadline synthetic demonstrator", providerIdentifier: `MONITOR-${demo.user.id.slice(0, 8)}`, messagingAddress: "MONITOR1" },
        recipient: { clinicianName: recipient.clinicianName, organisationName: recipient.practiceName, providerIdentifier: recipient.providerIdentifier, messagingAddress: recipient.messagingAddress },
        pdfBytes: pdf, plainText: String((report.content as any).summary ?? "Synthetic clinical review report attached."), supersedesReportId: report.supersedesId,
      });
      if (!built.validation.valid) throw new Error(built.validation.errors.join(" "));
      const digest = await sha256Bytes(pdf);
      await demo.prepareSyntheticSecureMessage({
        reportId: report.id, recipientId: recipient.id, messageIdentifier,
        idempotencyKey: `synthetic-secure-message:${report.id}:${report.version}:${recipient.id}`,
        contentSha256: digest, pdfBytes: built.validation.pdfBytes, encodedPayloadBytes: built.validation.encodedPayloadBytes, messageBytes: built.validation.messageBytes,
        messageSnapshot: { format: "HL7 v2.3.1 REF^I12", syntheticTransport: "true", message: built.message, validation: built.validation, generatedAt: new Date().toISOString(), formalComplianceTested: false },
      });
      setNotice("Synthetic REF message prepared from the approved PDF. Confirm the simulated outcome to submit.");
    } catch (error) { setNotice(message(error)); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (!existing) return;
    setBusy(true); setNotice("");
    try { await demo.submitSyntheticSecureMessage(existing.id, scenario); setNotice("Synthetic transport outcome recorded. No external message was sent."); }
    catch (error) { setNotice(message(error)); }
    finally { setBusy(false); }
  }

  async function retry() {
    if (!existing) return;
    setBusy(true); setNotice("");
    try { await demo.retrySyntheticSecureMessage(existing.id, scenario); setNotice("Controlled synthetic retry recorded."); }
    catch (error) { setNotice(message(error)); }
    finally { setBusy(false); }
  }

  if (report.status !== "approved" || report.audience !== "clinician") return null;
  return <Disclosure className="mt-4 py-4">
    <summary>Share through Secure Messaging</summary>
    <div className="mt-4 rounded-xl bg-info-light p-4 text-sm text-info"><strong>Synthetic transport only.</strong> This workflow prepares and validates an internal REF^I12 message. It does not connect to HealthLink or any external clinical system.</div>
    {!existing ? <div className="mt-4 space-y-4">
      <label className="block text-sm font-semibold">Find a synthetic clinician or practice<div className="relative mt-2"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-secondary" /><Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the synthetic directory" /></div></label>
      <div className="space-y-2">{providers.map((provider) => <label key={provider.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-divider p-3 text-sm"><Radio className="mt-1"  name={`recipient-${report.id}`} checked={recipientId === provider.id} onChange={() => setRecipientId(provider.id)} /><span><span className="block font-semibold text-heading">{provider.clinicianName}</span><span className="text-text-secondary">{provider.practiceName} · {provider.messagingAddress} · Synthetic</span></span></label>)}</div>
      <Button disabled={!recipientId || busy} onClick={() => void prepare()}><ShieldCheck className="h-4 w-4" />{busy ? "Preparing..." : "Confirm recipient and prepare"}</Button>
    </div> : <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2"><Badge tone={existing.status === "import_confirmed" ? "success" : existing.status === "failed" || existing.status === "retry_required" ? "warning" : "info"}>{existing.status.replaceAll("_", " ")}</Badge><span className="text-sm text-text-secondary">Report v{existing.reportVersion} · {existing.messageIdentifier}</span></div>
      <LabelValueList columns={3} className="rounded-xl bg-workspace-bg p-4"><LabelValue label="PDF">{size(existing.pdfBytes)}</LabelValue><LabelValue label="Encoded payload">{size(existing.encodedPayloadBytes)}</LabelValue><LabelValue label="Whole message">{size(existing.messageBytes)}</LabelValue></LabelValueList>
      {existing.status === "ready" || existing.status === "retry_required" ? <div className="flex flex-wrap items-end gap-3"><label className="text-sm font-semibold">Simulated outcome<Select className="mt-2 block" value={scenario} onChange={(event) => setScenario(event.target.value)}>{scenarios.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</Select></label>{existing.status === "retry_required" ? <Button disabled={busy} onClick={() => void retry()}><RefreshCw className="h-4 w-4" />Controlled retry</Button> : <Button disabled={busy} onClick={() => void submit()}><Send className="h-4 w-4" />Submit synthetically</Button>}</div> : null}
      {acknowledgement ? <Section className="py-4 text-sm"><p className="font-semibold">Synthetic acknowledgement {acknowledgement.code}</p><p className="mt-2 text-text-secondary">{acknowledgementMeaning(acknowledgement.code)}</p></Section> : existing.status === "awaiting_acknowledgement" ? <p className="rounded-xl bg-warning-light p-4 text-sm text-warning">No acknowledgement has been received. Delivery and import must not be assumed.</p> : null}
      {existing.failureDetail ? <p className="rounded-xl bg-warning-light p-4 text-sm text-warning">{existing.failureDetail}. Attempts: {existing.attemptCount} of 3.</p> : null}
    </div>}
    {notice ? <p role="status" className="mt-4 rounded-xl bg-primary-light p-3 text-sm text-text-secondary">{notice}</p> : null}
  </Disclosure>;
}

function size(bytes: number) { return `${(bytes / 1024).toFixed(1)} KB`; }
function message(error: unknown) { return error instanceof Error ? error.message : "Secure Messaging could not be completed."; }
