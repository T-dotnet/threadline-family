import { Activity, BookOpen, Check, Library, LogOut, Mail, Scale, UserCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useDemo } from "./use-demo";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { InstrumentLibrary } from "./InstrumentLibrary";
import { ThreadlineLogo } from "../ui/brand";
import { EvidenceLibrary } from "./EvidenceLibrary";
import { CommunicationsAdmin } from "./CommunicationsAdmin";
import { LegalCentre } from "./LegalCentre";
import { PlatformOperationsPanel } from "./PlatformOperationsPanel";

export function AdminHome() {
  const { state, setClinicianStatus, resolveAccountClosureRequest, recordProfessionalVerificationReview, signOut } = useDemo();
  const clinicians = state.pendingClinicians ?? [];
  const closureRequests = (state.accountClosureRequests ?? []).filter((item) => item.status === "pending");
  const [section, setSection] = useState<"accounts" | "instruments" | "evidence" | "communications" | "governance" | "operations">("accounts");
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { document.title = section === "instruments" ? "Monitor · Instrument Library" : section === "evidence" ? "Monitor · Evidence Library" : section === "communications" ? "Monitor · Communications" : section === "governance" ? "Monitor · Legal and privacy" : section === "operations" ? "Monitor · Platform operations" : "Monitor · Administration"; }, [section]);
  return (
    <main className="min-h-screen bg-workspace-bg">
      <header className="border-b border-divider bg-surface py-4">
        <div className="page-container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <ThreadlineLogo className="w-40" />
            <p className="hidden border-l border-divider pl-4 text-xs text-text-secondary sm:block">Demonstrator administration</p>
          </div>
          <Button variant="ghost" onClick={() => void signOut()}><LogOut className="h-4 w-4" /> Sign out</Button>
        </div>
      </header>
      <nav className="border-b border-divider bg-surface" aria-label="Administration sections"><div className="page-container flex gap-1 overflow-x-auto"><button aria-current={section === "accounts" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "accounts" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("accounts")}><UserCheck className="mr-2 inline h-4 w-4" />Clinician access</button><button aria-current={section === "instruments" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "instruments" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("instruments")}><BookOpen className="mr-2 inline h-4 w-4" />Instrument Library</button><button aria-current={section === "evidence" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "evidence" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("evidence")}><Library className="mr-2 inline h-4 w-4" />Evidence Library</button><button aria-current={section === "communications" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "communications" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("communications")}><Mail className="mr-2 inline h-4 w-4" />Communications</button><button aria-current={section === "operations" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "operations" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("operations")}><Activity className="mr-2 inline h-4 w-4" />Operations</button><button aria-current={section === "governance" ? "page" : undefined} className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${section === "governance" ? "border-primary text-heading" : "border-transparent text-text-secondary"}`} onClick={() => setSection("governance")}><Scale className="mr-2 inline h-4 w-4" />Legal and privacy</button></div></nav>
      <div className="page-container py-6 md:py-8">
        {section === "instruments" ? <InstrumentLibrary /> : section === "evidence" ? <EvidenceLibrary embedded /> : section === "communications" ? <CommunicationsAdmin /> : section === "operations" ? <PlatformOperationsPanel /> : section === "governance" ? <LegalCentre onOpenDocument={(key) => { window.location.href = `/legal?policy=${encodeURIComponent(key)}`; }} /> : <>
        <p className="text-xs font-semibold uppercase tracking-label text-heading">Administrative approval</p>
        <h1 className="mt-2 font-serif text-4xl font-light text-heading">Clinician access</h1>
        <p className="mt-3 max-w-2xl text-text-secondary">Approve access to the synthetic demonstrator. This is not professional registration or identity verification.</p>
        {notice ? <p role="status" className="mt-4 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}
        <Section className="mt-7">
          <SectionHeader><div className="flex items-center justify-between"><SectionHeading>Accounts</SectionHeading><Badge tone="info">{clinicians.length} clinicians</Badge></div></SectionHeader>
          <SectionContent>
            <div className="space-y-3">
              {clinicians.map((clinician) => (
                <div key={clinician.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-divider py-4 last:border-0">
                  <div><p className="font-semibold">{clinician.displayName}</p><p className="mt-1 text-sm text-text-secondary">{clinician.professionalTitle || "Professional title not supplied"}{clinician.practiceAffiliation ? ` · ${clinician.practiceAffiliation}` : ""}</p><p className="mt-1 text-sm text-text-secondary">Registration reference: {clinician.registrationAuthority && clinician.registrationNumber ? `${clinician.registrationAuthority} ${clinician.registrationNumber}` : "not supplied"}</p><p className="mt-1 text-xs text-text-secondary">Status: <Badge tone={clinician.status === "approved" || clinician.status === "active" ? "success" : clinician.status === "pending" ? "warning" : "neutral"}>{clinician.status}</Badge> · Administrative review only</p></div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" onClick={() => void recordProfessionalVerificationReview({ clinicianId: clinician.id, status: "manual_check_pending", sourceName: "Ahpra public register", sourceReference: "https://www.ahpra.gov.au/registration/registers-of-practitioners.aspx", note: "Manual public-register check recorded as pending. No verification conclusion has been made." }).then(() => setNotice("A separate professional verification review was recorded as pending. Account access approval was not changed."))}>Record check pending</Button>
                    <Button variant="secondary" disabled={clinician.status === "approved"} onClick={() => void setClinicianStatus(clinician.id, "approved", "Synthetic demonstrator access approved. This is not professional registration verification.")}><Check className="h-4 w-4" /> Approve</Button>
                    <Button variant="danger" disabled={clinician.status === "rejected"} onClick={() => void setClinicianStatus(clinician.id, "rejected", "Demonstrator access declined")}><X className="h-4 w-4" /> Reject</Button>
                    {clinician.status === "approved" ? <Button variant="ghost" onClick={() => void setClinicianStatus(clinician.id, "suspended", "Administrative suspension")}>Suspend</Button> : null}
                  </div>
                </div>
              ))}
              {clinicians.length === 0 ? <EmptyState compact className="border-t-0" icon={UserCheck} title="No registrations awaiting review" description="New clinician registrations will appear here when they are ready for an access review." /> : null}
            </div>
          </SectionContent>
        </Section>
        {closureRequests.length ? <Section className="mt-6"><SectionHeader><div className="flex items-center justify-between"><SectionHeading>Account closure requests</SectionHeading><Badge tone="warning">{closureRequests.length} pending</Badge></div></SectionHeader><SectionContent className="space-y-3">{closureRequests.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-divider py-4 last:border-0"><div><p className="font-semibold">{request.userDisplayName ?? "Account holder"}</p><p className="mt-1 text-sm capitalize text-text-secondary">{request.userRole ?? "account"} · requested {new Date(request.requestedAt).toLocaleDateString("en-AU")}</p><p className="mt-1 text-sm text-text-secondary">{request.reason || "No reason supplied"}</p></div><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void resolveAccountClosureRequest(request.id, "declined", "Closure request retained for further discussion")}>Keep account open</Button><Button variant="danger" onClick={() => void resolveAccountClosureRequest(request.id, "completed", "Closure completed with relationship revocation and retained audit provenance")}>Complete closure</Button></div></div>)}</SectionContent></Section> : null}
        </>}
      </div>
    </main>
  );
}
