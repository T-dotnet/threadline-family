import { useEffect, useRef, useState } from "react";
import { beforeAppNavigation } from "./app-navigation";
import { useDemo } from "./use-demo";
import { supabase } from "../lib/supabase";
import type { FeedbackTone } from "../ui/save-feedback";

type RequestResult = { requestId: string; expiresAt: string; familyAuthorisationUrl: string };
type PreviewResult = {
  attemptId: string | null;
  match: { status: "match" | "name_confirmation_required"; reason: string };
  package: { sourceVersion: string; items: unknown[]; seal: { sealedAt: string } };
  pdf: { filename: string; sha256: string; size: number };
  alreadyImported: { committed_at: string } | null;
};

async function authenticatedPost<T>(path: string, body: unknown): Promise<T> {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error("Sign in again before continuing.");
  const response = await fetch(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({ code: "The request could not be completed." })) as T & { code?: string };
  if (!response.ok) {
    if (result?.code === "navigator_import_not_available") throw new Error("The Navigator transfer service is not available in this environment.");
    if (result?.code === "application_authentication_required") throw new Error("Sign in again before continuing.");
    throw new Error(result?.code ?? "The request could not be completed.");
  }
  if (!result || typeof result !== "object") throw new Error("The transfer service returned an unexpected response.");
  return result;
}

export type NavigatorTransferOptions = { patientId: string; active?: boolean; onBusyChange?(busy: boolean): void };
export type NavigatorEvidenceTransfer = ReturnType<typeof useNavigatorEvidenceTransfer>;

/** The collection action owns this state so dialog and method changes do not discard a transfer. */
export function useNavigatorEvidenceTransfer({ patientId, active = true, onBusyChange }: NavigatorTransferOptions) {
  const { refresh, user } = useDemo();
  const returnedAuthorisation = useRef<string | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  const busyListener = useRef(onBusyChange);
  const [request, setRequest] = useState<RequestResult | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [nameReason, setNameReason] = useState("");
  const [notice, setNotice] = useState<{ text: string; tone: FeedbackTone } | null>(null);
  const [pending, setPending] = useState(false);
  const [imported, setImported] = useState(false);

  useEffect(() => {
    busyListener.current = onBusyChange;
    onBusyChange?.(busy.current);
  }, [onBusyChange]);

  function setBusy(value: boolean) {
    busy.current = value;
    if (mounted.current) { setPending(value); busyListener.current?.(value); }
  }

  useEffect(() => {
    mounted.current = true;
    const navigating = (event: Event) => { if (busy.current) event.preventDefault(); };
    const leaving = (event: BeforeUnloadEvent) => { if (busy.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", leaving);
    return () => {
      mounted.current = false;
      busyListener.current?.(false);
      window.removeEventListener(beforeAppNavigation, navigating);
      window.removeEventListener("beforeunload", leaving);
    };
  }, []);

  useEffect(() => {
    if (!active || !supabase || user?.role !== "clinician") return;
    const query = new URLSearchParams(window.location.search);
    const requestId = query.get("navigator_request");
    const authorisationCode = query.get("navigator_code");
    const identity = `${requestId}:${authorisationCode}`;
    if (!requestId || !authorisationCode || returnedAuthorisation.current === identity) return;
    returnedAuthorisation.current = identity;
    setBusy(true);
    authenticatedPost<PreviewResult>("/api/navigator-import/preview", { requestId, authorisationCode })
      .then((result) => {
        if (!result.match || !["match", "name_confirmation_required"].includes(result.match.status) || !Array.isArray(result.package?.items) || !result.pdf || typeof result.pdf.filename !== "string" || typeof result.pdf.sha256 !== "string" || typeof result.pdf.size !== "number") throw new Error("The transfer service did not return a complete preview.");
        if (!mounted.current) return;
        setPreview(result);
        setNameReason("");
        setNotice({ text: result.alreadyImported ? `This release was already imported on ${new Date(result.alreadyImported.committed_at).toLocaleDateString("en-AU")}.` : "The family authorised this transfer. Review the match before importing.", tone: result.alreadyImported ? "info" : "success" });
        const address = new URL(window.location.href);
        address.searchParams.delete("navigator_request");
        address.searchParams.delete("navigator_code");
        window.history.replaceState(window.history.state, "", `${address.pathname}${address.search}${address.hash}`);
      })
      .catch((error) => { if (mounted.current) setNotice({ text: error instanceof Error ? error.message : "The transfer could not be previewed.", tone: "error" }); })
      .finally(() => { setBusy(false); });
  }, [active]);

  async function createRequest() {
    if (busy.current || !supabase || user?.role !== "clinician") return;
    setBusy(true); setNotice(null);
    try {
      const result = await authenticatedPost<RequestResult>("/api/navigator-import/requests", { patientId });
      if (!result.requestId || !result.expiresAt || !result.familyAuthorisationUrl) throw new Error("The transfer service did not return a valid authorisation link.");
      if (!mounted.current) return;
      setRequest(result); setPreview(null); setImported(false); setNameReason("");
    } catch (error) {
      if (mounted.current) setNotice({ text: error instanceof Error ? error.message : "The request could not be created.", tone: "error" });
    } finally { setBusy(false); }
  }

  async function confirm() {
    if (busy.current || user?.role !== "clinician" || !preview?.attemptId || preview.alreadyImported || (preview.match.status === "name_confirmation_required" && !nameReason.trim())) return;
    setBusy(true); setNotice(null);
    try {
      const result = await authenticatedPost<{ code: string }>("/api/navigator-import/confirm", {
        attemptId: preview.attemptId,
        nameConfirmationReason: preview.match.status === "name_confirmation_required" ? nameReason.trim() : undefined,
      });
      if (result.code !== "committed") throw new Error("The server did not confirm a completed import.");
      if (!mounted.current) return;
      setImported(true); setRequest(null); setPreview(null); setNameReason("");
      setNotice({ text: "Navigator evidence and the original report were imported as one complete record.", tone: "success" });
      try { await refresh(); }
      catch { if (mounted.current) setNotice({ text: "Navigator evidence was imported. The record could not be refreshed; reload it to see the saved evidence. Do not import the release again.", tone: "warning" }); }
    } catch (error) {
      if (mounted.current) setNotice({ text: `We could not confirm whether the import was saved. Check the refreshed record before trying again. ${error instanceof Error ? error.message : "The request could not be completed."}`, tone: "error" });
    } finally { setBusy(false); }
  }

  return { patientId, userId: user?.id ?? null, request, preview, nameReason, notice, pending, imported, setNameReason, createRequest, confirm };
}

