import { Disclosure } from "../ui/disclosure";
import { ArrowRight, FileCheck2, Scale, ShieldCheck } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { supabase } from "../lib/supabase";
import { legalPolicies } from "../legal/policies";
import { Badge } from "../ui/badge";
import { cn } from "../ui/utils";
import { SectionNavigation } from "../ui/section-navigation";
import { FamilySurface } from "../ui/family/surface";
import { LegalDocumentView } from "./LegalDocumentView";
import "../family-legal.css";
import { Modal } from "../ui/modal";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";

interface Acceptance { id: string; accepted_at: string; policy_documents: { title: string; version: number; status: string } | null; }
interface Consent { id: string; purpose: string; decision: string; occurred_at: string; authority_basis: string; }

export function LegalCentre({ onOpenDocument, showHeader = true, presentation = "buttons", policyKey }: { onOpenDocument(key: string): void; showHeader?: boolean; presentation?: "buttons" | "tabs"; policyKey?: string }) {
  const id = useId();
  const [history, setHistory] = useState<"policy" | "consent" | null>(null);
  const selectedPolicy = legalPolicies.find((policy) => policy.key === policyKey) ?? legalPolicies[0];
  const panelId = `${id}-policy-panel`;
  const navigationId = `${id}-policies`;
  const [acceptances, setAcceptances] = useState<Acceptance[]>([]);
  const [consents, setConsents] = useState<Consent[]>([]);
  useEffect(() => {
    if (presentation !== "tabs") return;
    const tab = document.getElementById(`${navigationId}-${selectedPolicy.key}`);
    const row = tab?.parentElement;
    if (!tab || !row || row.scrollWidth <= row.clientWidth) return;
    const selected = tab.getBoundingClientRect();
    const visible = row.getBoundingClientRect();
    row.scrollLeft += Math.min(0, selected.left - visible.left) + Math.max(0, selected.right - visible.right);
  }, [presentation, navigationId, selectedPolicy.key]);
  useEffect(() => { if (!supabase) return; void Promise.all([
    supabase.from("policy_acceptances").select("id,accepted_at,policy_documents(title,version,status)").order("accepted_at", { ascending: false }),
    supabase.from("consent_events").select("id,purpose,decision,occurred_at,authority_basis").order("occurred_at", { ascending: false }).limit(25),
  ]).then(([policyResult, consentResult]) => { if (!policyResult.error) setAcceptances(policyResult.data as unknown as Acceptance[]); if (!consentResult.error) setConsents(consentResult.data as Consent[]); }); }, []);
  const policyHistory = <div className="space-y-2">{acceptances.map((item) => <div className="flex flex-wrap items-center justify-between gap-2 text-sm" key={item.id}><span>{item.policy_documents?.title ?? "Policy"} v{item.policy_documents?.version ?? "?"}</span><span className="text-text-secondary">{new Date(item.accepted_at).toLocaleString("en-AU")}</span></div>)}{!acceptances.length ? <EmptyState compact className="border-t-0" icon={FileCheck2} title="No policy acceptances recorded" description="Recorded policy acceptances will appear here with the document version and acceptance date." /> : null}</div>;
  const consentHistory = <div className="space-y-2">{consents.map((item) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-muted p-3 text-sm" key={item.id}><span><FileCheck2 className="mr-2 inline h-4 w-4 text-primary" />{item.purpose.replaceAll("_", " ")}</span><span className="flex items-center gap-2"><Badge tone={item.decision === "granted" ? "success" : "warning"}>{item.decision}</Badge>{new Date(item.occurred_at).toLocaleDateString("en-AU")}</span></div>)}{!consents.length ? <EmptyState compact className="border-t-0" icon={FileCheck2} title="No consent events recorded" description="Purpose-specific consent and authority events will appear here when recorded." /> : null}</div>;
  const historyContent = <><Disclosure className="mt-5 py-4"><summary>Policy acceptance history</summary><div className="mt-3">{policyHistory}</div></Disclosure><Disclosure className="mt-3 py-4"><summary>Consent and authority history</summary><div className="mt-3">{consentHistory}</div></Disclosure></>;
  const historyCards = <div className="family-legal-history" aria-label="Policy and consent history">
    <FamilySurface className="family-legal-history-card" aria-labelledby={`${id}-acceptance-title`}>
      <FileCheck2 className="family-legal-history-icon" aria-hidden="true" />
      <SectionHeading level={2} id={`${id}-acceptance-title`}>Policy acceptance history</SectionHeading>
      <p>Review recorded policy acceptances, including document versions and dates.</p>
      <Button variant="ghost" className="family-legal-history-link" aria-label="View policy acceptance history" aria-haspopup="dialog" onClick={() => setHistory("policy")}>View history<ArrowRight className="size-4" aria-hidden="true" /></Button>
    </FamilySurface>
    <FamilySurface tone="mint" className="family-legal-history-card" aria-labelledby={`${id}-consent-title`}>
      <ShieldCheck className="family-legal-history-icon" aria-hidden="true" />
      <SectionHeading level={2} id={`${id}-consent-title`}>Consent and authority history</SectionHeading>
      <p>Review purpose-specific consent and authority events recorded for your account.</p>
      <Button variant="ghost" className="family-legal-history-link" aria-label="View consent and authority history" aria-haspopup="dialog" onClick={() => setHistory("consent")}>View history<ArrowRight className="size-4" aria-hidden="true" /></Button>
    </FamilySurface>
  </div>;
  return <Section className={cn(!showHeader && "border-0", presentation === "tabs" && "family-legal-centre")}>{showHeader ? <SectionHeader><div className="flex items-center gap-3"><Scale className="h-5 w-5 text-primary" /><SectionHeading>Legal and privacy</SectionHeading></div></SectionHeader> : null}<SectionContent variant={showHeader ? "section" : "flush"}><p className="text-sm text-text-secondary">Review working drafts, recorded policy versions, and purpose-specific authority or consent events. Final production wording remains subject to specialist review.</p>{presentation === "tabs" ? historyCards : null}{presentation === "tabs" ? <>
      <SectionNavigation className="family-policy-tabs mt-4" id={navigationId} label="Policy documents" mode="tabs" panelId={panelId} items={legalPolicies.map((policy) => ({ value: policy.key, label: policy.shortTitle }))} value={selectedPolicy.key} onChange={onOpenDocument} />
      <div className="mt-6" id={panelId} role="tabpanel" aria-labelledby={`${navigationId}-${selectedPolicy.key}`} tabIndex={0}>
        <LegalDocumentView embedded withinSettings inline policyKey={selectedPolicy.key} />
      </div>
    </> : <div className="mt-4 flex flex-wrap gap-2">{legalPolicies.map((policy) => <Button key={policy.key} variant="secondary" onClick={() => onOpenDocument(policy.key)}>{policy.shortTitle}</Button>)}</div>}{presentation !== "tabs" ? historyContent : null}{history ? <Modal title={history === "policy" ? "Policy acceptance history" : "Consent and authority history"} onClose={() => setHistory(null)}>{history === "policy" ? policyHistory : consentHistory}</Modal> : null}</SectionContent></Section>;
}
