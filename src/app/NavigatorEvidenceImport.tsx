import { CheckCircle2, Copy, ExternalLink, FileText, ShieldCheck } from "lucide-react";
import { useDemo } from "./use-demo";
import { supabase } from "../lib/supabase";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { Input } from "../ui/input";
import { FeedbackNotice } from "../ui/save-feedback";
import { useNavigatorEvidenceTransfer, type NavigatorEvidenceTransfer, type NavigatorTransferOptions } from "./navigator-transfer-state";

type NavigatorEvidenceImportProps = NavigatorTransferOptions & { embedded?: boolean; transfer?: NavigatorEvidenceTransfer };

export function NavigatorEvidenceImport({ patientId, embedded = false, transfer, ...options }: NavigatorEvidenceImportProps) {
  const { user } = useDemo();
  if (user?.role !== "clinician") return null;
  if (transfer) return transfer.patientId === patientId && transfer.userId === user.id ? <NavigatorTransferView embedded={embedded} transfer={transfer} /> : null;
  return <StandaloneNavigatorTransfer key={`${patientId}:${user.id}`} patientId={patientId} embedded={embedded} {...options} />;
}

function StandaloneNavigatorTransfer({ embedded, ...options }: NavigatorEvidenceImportProps) {
  const transfer = useNavigatorEvidenceTransfer(options);
  return <NavigatorTransferView embedded={embedded} transfer={transfer} />;
}

function NavigatorTransferView({ embedded, transfer }: { embedded?: boolean; transfer: NavigatorEvidenceTransfer }) {
  const { request, preview, nameReason, notice, pending, imported, setNameReason, createRequest, confirm } = transfer;
  if (!supabase) return <EmptyState compact icon={ShieldCheck} title="Navigator is not connected" description="Navigator transfers are not configured in this environment. A connected Monitor account and Navigator transfer service are required." className={embedded ? "border-t-0 pb-0 pt-4" : undefined} />;

  const authorised = Boolean(preview);
  const status = imported ? "Imported" : preview?.alreadyImported ? "Previously imported" : authorised ? "Family authorised" : request ? "Awaiting family authorisation" : "Authorisation required";
  return <Section className={embedded ? "border-t-0" : undefined}>
    <SectionHeader variant={embedded ? "compact" : "section"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1"><SectionHeading level={embedded ? 3 : 2}>{embedded ? "Family authorisation" : "Import from Navigator"}</SectionHeading><p className="mt-2 text-sm leading-6 text-text-secondary">The family chooses a released assessment and authorises both parts of the transfer.</p></div>
        <Badge tone={imported || authorised ? "success" : "info"}>{status}</Badge>
      </div>
    </SectionHeader>
    <SectionContent className="space-y-4">
      <FeedbackNotice tone={notice?.tone}>{notice?.text}</FeedbackNotice>
      {!request && !preview ? <Button disabled={pending} onClick={() => void createRequest()}><ShieldCheck className="size-4" aria-hidden="true" />{pending ? "Preparing transfer..." : imported ? "Create another transfer request" : "Create transfer request"}</Button> : null}
      {request ? <Section className="py-4">
        <p className="font-semibold text-heading">Share this private link with the family</p>
        <p className="mt-1 text-sm text-text-secondary">It expires on {new Date(request.expiresAt).toLocaleDateString("en-AU")} and can be used once.</p>
        <p className="mt-3 break-all rounded-lg bg-workspace-bg p-3 text-sm text-text-secondary">{request.familyAuthorisationUrl}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void navigator.clipboard.writeText(request.familyAuthorisationUrl)}><Copy className="h-4 w-4" />Copy link</Button><Button variant="ghost" onClick={() => window.open(request.familyAuthorisationUrl, "_blank", "noopener,noreferrer")}><ExternalLink className="h-4 w-4" />Open Navigator</Button></div>
      </Section> : null}
      {preview ? <Section className="space-y-4 py-4">
        <div className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-primary" /><div><Badge tone={preview.match.status === "match" ? "success" : "warning"}>{preview.match.status === "match" ? "Patient details match" : "First name needs confirmation"}</Badge><p className="text-sm text-text-secondary">{preview.package.items.length} structured items · release {preview.package.sourceVersion}</p></div></div>
        <div className="flex items-start gap-3 rounded-lg bg-workspace-bg p-3"><FileText className="mt-0.5 h-5 w-5 text-primary" /><div><p className="font-semibold text-heading">{preview.pdf.filename}</p><p className="text-xs text-text-secondary">Original PDF · {(preview.pdf.size / 1024).toFixed(0)} KB · SHA-256 {preview.pdf.sha256.slice(0, 12)}…</p></div></div>
        {preview.match.status === "name_confirmation_required" ? <label className="block text-sm font-semibold text-heading">Reason this is the same patient<Input className="mt-2" value={nameReason} disabled={pending} onChange={(event) => setNameReason(event.target.value)} /></label> : null}
        <Button disabled={pending || Boolean(preview.alreadyImported) || !preview.attemptId || (preview.match.status === "name_confirmation_required" && !nameReason.trim())} onClick={() => void confirm()}>{pending ? "Importing..." : "Confirm complete import"}</Button>
      </Section> : null}
    </SectionContent>
  </Section>;
}
