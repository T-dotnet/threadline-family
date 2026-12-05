import { useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import { Button } from "../ui/button";
import { Section, SectionContent } from "../ui/section";
import { Input } from "../ui/input";
import { ThreadlineLogo } from "../ui/brand";

export function PasswordRecovery() {
  const { completePasswordRecovery, signOut } = useDemo();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) { setNotice("Passwords do not match."); return; }
    setBusy(true);
    try { await completePasswordRecovery(password); setNotice("Password updated. You can continue to Threadline."); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : "Password could not be updated."); }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-workspace-bg p-5"><Section className="w-full max-w-lg"><SectionContent variant="auth"><ThreadlineLogo className="w-40" /><p className="mt-7 text-xs font-semibold uppercase tracking-label text-primary">Account security</p><h1 className="mt-2 font-serif text-4xl font-light text-heading">Choose a new password</h1><p className="mt-3 text-sm text-text-secondary">Use at least 10 characters and a password you do not use elsewhere.</p><form className="mt-6 space-y-4" onSubmit={submit}><label className="block text-sm font-semibold">New password<Input className="mt-2" type="password" minLength={10} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><label className="block text-sm font-semibold">Confirm password<Input className="mt-2" type="password" minLength={10} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>{notice ? <p role="status" className="rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}<Button fullWidth type="submit" disabled={busy}>{busy ? "Updating" : "Update password"}</Button></form><Button className="mt-3" variant="ghost" fullWidth onClick={() => void signOut()}>Cancel and sign out</Button></SectionContent></Section></main>;
}
