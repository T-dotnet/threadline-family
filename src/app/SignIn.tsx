import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent } from "../ui/section";
import { Input, Checkbox } from "../ui/input";
import { ThreadlineLogo } from "../ui/brand";

type EntryMode = "sign-in" | "register" | "forgot";

export function SignIn() {
  const { signIn, register, requestPasswordReset, error: configurationError } = useDemo();
  const [mode, setMode] = useState<EntryMode>("sign-in");
  const [role, setRole] = useState<"clinician" | "family">("clinician");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [professionalTitle, setProfessionalTitle] = useState("");
  const [registrationAuthority, setRegistrationAuthority] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [practiceAffiliation, setPracticeAffiliation] = useState("");
  const [notice, setNotice] = useState<string | null>(configurationError);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "sign-in") await signIn(email, password);
      else if (mode === "forgot") setNotice(await requestPasswordReset(email));
      else setNotice(await register({ displayName, email, password, role, phone, professionalTitle, registrationAuthority, registrationNumber, practiceAffiliation }));
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next: EntryMode) {
    setMode(next);
    setNotice(null);
    setPassword("");
  }

  return <main className="min-h-screen bg-workspace-bg px-5 py-8 md:px-10 md:py-14">
    <div className="mx-auto max-w-6xl">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <ThreadlineLogo className="h-8 w-auto md:h-[46px]" />
        <Badge tone="warning">Synthetic demonstrator</Badge>
      </div>
      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <section className="lg:pt-10">
          <p className="text-sm font-semibold uppercase tracking-label text-primary">Measurement-based care, made simple</p>
          <h1 className="mt-3 max-w-xl font-serif text-4xl font-light leading-tight text-heading md:text-5xl">One clear place to follow changing care.</h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-text-secondary">Sign in, request clinician access, or create a family account.</p>
          <div className="threadline-feature-corner mt-7 flex items-start gap-3 border border-divider bg-primary-light p-4 text-sm text-heading">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>This private build contains synthetic data only. It is not clinically approved and is not suitable for patient care.</p>
          </div>
        </section>
        <Section className=""><SectionContent className="">
          {mode !== "sign-in" ? <Button className="mb-4 -ml-3" variant="ghost" onClick={() => changeMode("sign-in")}><ArrowLeft className="h-4 w-4" />Back to sign in</Button> : null}
          <p className="text-xs font-semibold uppercase tracking-label text-primary">Measurement-based care</p>
          <h2 className="mt-2 font-serif text-3xl font-light text-heading">{mode === "sign-in" ? "Sign in" : mode === "forgot" ? "Reset your password" : "Create an account"}</h2>
          <p className="mt-2 text-sm text-text-secondary">{mode === "forgot" ? "Enter your account email. The response does not reveal whether an account exists." : mode === "register" ? "Choose the account type that matches how you will use Threadline." : "Use your verified account details."}</p>
          <form className="mt-6 space-y-4" onSubmit={submit}>
            {mode === "register" ? <>
              <fieldset><legend className="text-sm font-semibold">Account type</legend><div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${role === "clinician" ? "border-primary bg-primary-light text-heading" : "border-divider bg-white text-text-secondary"}`} onClick={() => setRole("clinician")}>Clinician</button>
                <button type="button" className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${role === "family" ? "border-primary bg-primary-light text-heading" : "border-divider bg-white text-text-secondary"}`} onClick={() => setRole("family")}>Family</button>
              </div></fieldset>
              <label className="block text-sm font-semibold">Full name<Input className="mt-2" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label>
              <label className="block text-sm font-semibold">Contact phone <span className="font-normal text-text-secondary">(optional)</span><Input className="mt-2" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
              {role === "clinician" ? <Section className="space-y-4 py-4">
                <div><p className="text-sm font-semibold text-heading">Professional information</p><p className="mt-1 text-xs text-text-secondary">Used for administrative review only. Approval does not verify professional registration.</p></div>
                <label className="block text-sm font-semibold">Professional title<Input className="mt-2" value={professionalTitle} onChange={(event) => setProfessionalTitle(event.target.value)} required /></label>
                <label className="block text-sm font-semibold">Registration authority<Input className="mt-2" value={registrationAuthority} onChange={(event) => setRegistrationAuthority(event.target.value)} placeholder="For example, AHPRA" required /></label>
                <label className="block text-sm font-semibold">Registration number<Input className="mt-2" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} required /></label>
                <label className="block text-sm font-semibold">Practice affiliation <span className="font-normal text-text-secondary">(optional)</span><Input className="mt-2" value={practiceAffiliation} onChange={(event) => setPracticeAffiliation(event.target.value)} /></label>
              </Section> : <p className="rounded-xl bg-info-light p-3 text-sm text-info">A family account can monitor independently, manage more than one synthetic child, or accept a clinician invitation later.</p>}
              <label className="flex items-start gap-3 rounded-xl border border-divider p-4 text-sm"><Checkbox className="mt-1 h-4 w-4"  checked={policyAccepted} onChange={(event) => setPolicyAccepted(event.target.checked)} required /><span>I have reviewed the demonstration <a className="font-semibold text-primary underline" href="/legal?policy=terms_of_use" target="_blank" rel="noreferrer">terms of use</a>, <a className="font-semibold text-primary underline" href="/legal?policy=privacy_notice" target="_blank" rel="noreferrer">privacy policy</a>, and collection notice. I understand that final production wording remains under review.</span></label>
            </> : null}
            <label className="block text-sm font-semibold">Email<Input className="mt-2" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            {mode !== "forgot" ? <label className="block text-sm font-semibold">Password<Input className="mt-2" type="password" minLength={10} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required /></label> : null}
            {notice ? <p role="status" className="rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}
            <Button type="submit" fullWidth disabled={busy || Boolean(configurationError) || (mode === "register" && !policyAccepted)}>{busy ? "Please wait" : mode === "sign-in" ? "Sign in" : mode === "forgot" ? "Send recovery instructions" : role === "clinician" ? "Submit access request" : "Create family account"}</Button>
          </form>
          {mode === "sign-in" ? <div className="mt-3 grid gap-2 sm:grid-cols-2"><Button variant="ghost" fullWidth onClick={() => changeMode("register")}>Create an account</Button><Button variant="ghost" fullWidth onClick={() => changeMode("forgot")}><KeyRound className="h-4 w-4" />Forgot password</Button></div> : null}
          <p className="mt-5 border-t border-divider pt-4 text-xs leading-5 text-text-secondary"><a className="font-semibold text-primary" href="/legal">Legal and privacy</a><br />Need help accessing the private demonstrator? Contact the Threadline support address provided with your invitation. Do not send clinical or patient information by email.</p>
        </SectionContent></Section>
      </div>
    </div>
  </main>;
}
