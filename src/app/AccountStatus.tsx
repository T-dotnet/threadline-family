import { Clock3, LogOut, MailCheck, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Section, SectionContent } from "../ui/section";
import { Input } from "../ui/input";
import { ThreadlineLogo } from "../ui/brand";

export function AccountStatus() {
  const { user, signOut, resendEmailVerification, updateOwnProfile, submitClinicianAccessRequest } = useDemo();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [professionalTitle, setProfessionalTitle] = useState(user?.professionalTitle ?? "");
  const [registrationAuthority, setRegistrationAuthority] = useState(user?.registrationAuthority ?? "");
  const [registrationNumber, setRegistrationNumber] = useState(user?.registrationNumber ?? "");
  const [practiceAffiliation, setPracticeAffiliation] = useState(user?.practiceAffiliation ?? "");
  const [notice, setNotice] = useState<string | null>(null);
  if (!user) return null;
  const pending = user.status === "pending";
  const detailsComplete = Boolean(user.professionalTitle && user.registrationAuthority && user.registrationNumber);
  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    try {
      await updateOwnProfile({ displayName, phone, professionalTitle, registrationAuthority, registrationNumber, practiceAffiliation });
      await submitClinicianAccessRequest();
      setEditing(false);
      setNotice("Professional information saved and access request submitted.");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Unable to update the access request."); }
  }
  return <main className="min-h-screen bg-workspace-bg p-5"><div className="mx-auto max-w-2xl py-8"><ThreadlineLogo className="w-40" /><Section className="mt-8"><SectionContent variant="auth"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-light text-primary">{pending ? <Clock3 aria-hidden="true" /> : <ShieldAlert aria-hidden="true" />}</div><p className="mt-6 text-xs font-semibold uppercase tracking-label text-primary">Clinician account</p><h1 className="mt-2 font-serif text-4xl font-light text-heading">{pending ? "Approval pending" : `Access ${user.status}`}</h1><p className="mt-4 leading-7 text-text-secondary">{pending ? "A Threadline administrator must approve this demonstrator account before client features are available." : user.subtitle}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><Section className="py-4"><p className="text-xs text-text-secondary">Email</p><p className="mt-1 text-sm font-semibold">{user.email ?? "Account email"}</p><p className="mt-1"><Badge tone={user.emailVerified ? "success" : "warning"}>{user.emailVerified ? "Verified" : "Verification required"}</Badge></p></Section><Section className="py-4"><p className="text-xs text-text-secondary">Professional details</p><p className="mt-1"><Badge tone={detailsComplete ? "info" : "warning"}>{detailsComplete ? "Submitted" : "Incomplete"}</Badge></p><p className="mt-1 text-xs text-text-secondary">Administrative review only</p></Section></div>
        {!user.emailVerified ? <Button className="mt-4" variant="secondary" onClick={() => void resendEmailVerification().then(setNotice).catch((cause) => setNotice(cause instanceof Error ? cause.message : "Unable to request verification."))}><MailCheck className="h-4 w-4" />Resend verification email</Button> : null}
        <p className="mt-5 rounded-xl bg-warning-light p-4 text-sm text-warning">Administrative approval only controls access to this synthetic demonstrator. It does not verify identity, qualifications or professional registration.</p>
        {pending ? <Button className="mt-5" variant="secondary" onClick={() => setEditing((value) => !value)}>{editing ? "Cancel changes" : detailsComplete ? "Review professional information" : "Complete professional information"}</Button> : null}
        {editing ? <form className="divider-row mt-5 space-y-4 py-5" onSubmit={save}><label className="block text-sm font-semibold">Full name<Input className="mt-2" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label><label className="block text-sm font-semibold">Contact phone<Input className="mt-2" value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label className="block text-sm font-semibold">Professional title<Input className="mt-2" value={professionalTitle} onChange={(event) => setProfessionalTitle(event.target.value)} required /></label><label className="block text-sm font-semibold">Registration authority<Input className="mt-2" value={registrationAuthority} onChange={(event) => setRegistrationAuthority(event.target.value)} required /></label><label className="block text-sm font-semibold">Registration number<Input className="mt-2" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} required /></label><label className="block text-sm font-semibold">Practice affiliation <span className="font-normal text-text-secondary">(optional)</span><Input className="mt-2" value={practiceAffiliation} onChange={(event) => setPracticeAffiliation(event.target.value)} /></label><Button type="submit">Save and submit request</Button></form> : null}
        {notice ? <p role="status" className="mt-4 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}
        <Button className="mt-6" variant="ghost" onClick={() => void signOut()}><LogOut className="h-4 w-4" aria-hidden="true" />Sign out</Button>
      </SectionContent></Section></div></main>;
}
