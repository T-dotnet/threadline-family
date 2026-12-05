import { Disclosure } from "../ui/disclosure";
import { Checkbox } from "../ui/input";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { policyContent } from "../legal/policies";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent } from "../ui/section";
import { ThreadlineLogo } from "../ui/brand";

interface PolicyRow { id: string; policy_key: string; version: number; title: string; status: string; summary: string; }

export function PolicyAcceptanceGate({ role, children }: { role: string; children: React.ReactNode }) {
  const [required, setRequired] = useState<PolicyRow[]>([]);
  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(import.meta.env.MODE !== "test");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (import.meta.env.MODE !== "test") void load(); }, [role]);
  async function load() {
    if (!supabase) return;
    setLoading(true);
    const [documents, acceptances] = await Promise.all([
      supabase.from("policy_documents").select("id,policy_key,version,title,status,summary,audience,effective_from").eq("required_for_access", true).in("status", ["demonstration_draft", "approved"]).lte("effective_from", new Date().toISOString()),
      supabase.from("policy_acceptances").select("policy_document_id"),
    ]);
    if (documents.error || acceptances.error) setError(documents.error?.message ?? acceptances.error?.message ?? "Policies could not be loaded.");
    else {
      const applicable = (documents.data ?? []).filter((item: any) => item.audience.includes("all") || item.audience.includes(role));
      setRequired(applicable as PolicyRow[]);
      setAcceptedIds((acceptances.data ?? []).map((item: any) => item.policy_document_id));
    }
    setLoading(false);
  }
  const outstanding = useMemo(() => required.filter((item) => !acceptedIds.includes(item.id)), [required, acceptedIds]);
  if (loading) return <main className="flex min-h-screen items-center justify-center bg-workspace-bg text-sm text-text-secondary">Checking current policies</main>;
  if (!outstanding.length) return <>{children}</>;
  async function accept() {
    if (!supabase || checkedIds.length !== outstanding.length) return;
    setBusy(true); setError(null);
    for (const document of outstanding) {
      const result = await supabase.rpc("accept_policy_version", { p_policy_document_id: document.id, p_context: { surface: "access_gate", working_draft_acknowledged: true } });
      if (result.error) { setError(result.error.message); setBusy(false); return; }
    }
    await load(); setBusy(false);
  }
  return <main className="min-h-screen bg-workspace-bg px-5 py-8"><div className="mx-auto max-w-3xl"><div className="flex items-center justify-between gap-4"><ThreadlineLogo className="h-8 w-auto" /><Badge tone="warning">Synthetic demonstrator</Badge></div><Section className="mt-8"><SectionContent className=""><p className="text-xs font-semibold uppercase tracking-label text-primary">Before you continue</p><h1 className="mt-2 font-serif text-4xl font-light text-heading">Review the current demonstration terms</h1><p className="mt-3 text-sm leading-6 text-text-secondary">These are working drafts for private evaluation, not final production legal documents. Acceptance is versioned and auditable. A material change will require acceptance of a new version.</p><div className="mt-6 space-y-4">{outstanding.map((document) => { const content = policyContent(document.policy_key); return <label key={document.id} className="block rounded-xl border border-divider p-4"><span className="flex items-start gap-3"><Checkbox className="mt-1 h-4 w-4"  checked={checkedIds.includes(document.id)} onChange={(event) => setCheckedIds((current) => event.target.checked ? [...current, document.id] : current.filter((id) => id !== document.id))} /><span><strong className="text-heading">{content?.shortTitle ?? document.title}</strong><span className="mt-1 block text-sm text-text-secondary">{document.summary}</span><Disclosure className="mt-3"><summary>Read summary</summary><div className="mt-3 space-y-3">{content?.sections.map((section) => <div key={section.heading}><p className="text-sm font-semibold text-heading">{section.heading}</p><p className="mt-1 text-xs leading-5 text-text-secondary">{section.paragraphs.join(" ")}</p></div>)}</div></Disclosure></span></span></label>; })}</div>{error ? <p role="alert" className="mt-4 rounded-xl bg-error-light p-3 text-sm text-error">{error}</p> : null}<Button className="mt-6" fullWidth disabled={busy || checkedIds.length !== outstanding.length} onClick={() => void accept()}>{busy ? "Recording acceptance" : "Accept and continue"}</Button><p className="mt-4 text-xs text-text-secondary">Threadline remains synthetic-only, private and unsuitable for patient care.</p></SectionContent></Section></div></main>;
}
