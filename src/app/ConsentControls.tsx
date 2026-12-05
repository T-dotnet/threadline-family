import { FeedbackNotice, useFeedback } from "../ui/save-feedback";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { ShieldCheck } from "lucide-react";
import { DividerList, Section, SectionContent, SectionHeader } from "../ui/section";
import { RecordHeading, RecordMetadata, RecordText } from "../ui/record-timeline";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useDemo } from "./use-demo";

interface ConsentRow { id: string; subject_user_id: string; purpose: string; decision: "granted" | "declined" | "withdrawn" | "not_required"; authority_basis: string; occurred_at: string; }

const purposes = [
  { key: "care_team_access", label: "Care team access", detail: "For a family account, withdrawal ends its invited patient relationship and future access, including shared reports. It does not erase retained records or determine statutory access rights." },
  { key: "questionnaire_sharing", label: "Questionnaire sharing", detail: "Authorises future teacher or child questionnaire links. Withdrawal revokes outstanding links and blocks new sharing." },
  { key: "data_export", label: "Structured export", detail: "Creation of a patient-scoped structured data export." },
];

export function ConsentControls({ patientId, appearance = "divider" }: { patientId: string; appearance?: "card" | "divider" | "page" }) {
  const divider = appearance !== "card";
  const { user, state, localPreview, recordConsentEvent } = useDemo();
  const localEvents = (state as unknown as { localConsentEvents?: (ConsentRow & { patient_id: string })[] }).localConsentEvents;
  const [events, setEvents] = useState<ConsentRow[]>([]);
  const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  async function load() {
    if (!supabase) return;
    const result = await supabase.from("consent_events").select("id,subject_user_id,purpose,decision,authority_basis,occurred_at").eq("patient_id", patientId).order("occurred_at", { ascending: false });
    if (!result.error) setEvents(result.data as ConsentRow[]);
  }
  useEffect(() => { if (localPreview) setEvents((localEvents ?? []).filter(event => event.patient_id === patientId)); else void load(); }, [patientId, localPreview, localEvents]);
  const latest = useMemo(() => new Map(purposes.map((purpose) => [purpose.key, events.find((event) => event.purpose === purpose.key && (user?.role !== "family" || event.subject_user_id === user.id))])), [events, user]);
  async function record(purpose: string, decision: "granted" | "withdrawn") {
    const prior = latest.get(purpose);
    await recordConsentEvent({ patientId, purpose, decision, authorityBasis: decision === "granted" ? `${user?.role ?? "Account"} user recorded purpose-specific authority in the patient profile` : `${user?.role ?? "Account"} user withdrew the prior purpose-specific authority`, scope: { patient_scoped: true, synthetic_only: true }, supersedesId: prior?.id ?? null });
    await load(); setNotice(decision === "granted" ? "Purpose-specific authority recorded." : purpose === "care_team_access" ? "Care team access withdrawn. This account can no longer access the patient through the invited relationship. Retained clinical and audit records are unchanged." : "Purpose-specific authority withdrawn. Existing audit and provenance records are retained.");
  }
  return <Section className={divider ? "border-0" : undefined}>
    <SectionHeader variant={appearance === "page" ? "page" : divider ? "divided" : "section"} heading="Permissions" icon={<ShieldCheck />}
      description="Consent, guardian authority, care relationships, policy acceptance and access permissions remain separate. Withdrawal stops the controlled future operation but does not erase historical clinical or audit records." />
    <SectionContent variant={divider ? user?.role === "family" ? "flush" : "divided" : "section"}>
      {user?.role !== "family" ? <FeedbackNotice tone="info" className="mt-0">Family authority must be recorded by the family account. Clinicians can review the history but cannot record a guardian's decision.</FeedbackNotice> : null}
      <DividerList className={user?.role === "family" ? "border-b border-divider" : "mt-5 border-y border-divider"}>{purposes.map((purpose) => {
        const current = latest.get(purpose.key);
        const active = current?.decision === "granted";
        return <div key={purpose.key} className="flex min-w-0 flex-wrap items-start justify-between gap-4 py-5">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2"><RecordHeading>{purpose.label}</RecordHeading><Badge tone={active ? "success" : "neutral"} className="capitalize">{current?.decision ?? "not recorded"}</Badge></div>
            <RecordText className="mt-3 max-w-prose">{purpose.detail}</RecordText>
            {current ? <RecordMetadata className="mt-2"><span>Last recorded</span><time dateTime={current.occurred_at}>{new Date(current.occurred_at).toLocaleString("en-AU")}</time></RecordMetadata> : null}
          </div>
          {user?.role === "family" ? <Button variant={active ? "ghost" : "secondary"} onClick={() => void record(purpose.key, active ? "withdrawn" : "granted").catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to record this decision."))}>{active ? "Withdraw" : "Record authority"}</Button> : null}
        </div>;
      })}</DividerList>
      <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
    </SectionContent>
  </Section>;
}
