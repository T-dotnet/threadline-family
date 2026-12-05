import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export interface NavigatorImportEnv {
  NAVIGATOR_IMPORT_ENABLED?: string;
  NAVIGATOR_EXPORT_BASE_URL?: string;
  NAVIGATOR_EXPORT_HMAC_SECRET?: string;
  NAVIGATOR_CLINIC_NAME?: string;
  APPLICATION_ORIGIN?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface TransferEnvelope {
  requestId: string;
  requestNonce: string;
  authorisationId: string;
  subjectProfile: { firstName: string; dobOrAge: string | null; schoolYear: string | null };
  evidencePackage: Record<string, unknown> & { packageId: string; seal: { manifestHash: string } };
  instrumentDefinitions: unknown[];
  pdf: { filename: string; mediaType: string; sha256: string; size: number; bytesBase64: string };
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((entry) => canonical(entry === undefined ? null : entry)).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).filter((key) => record[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

function sha256(value: Uint8Array | string) {
  return createHash("sha256").update(value).digest("hex");
}

function signRequest(secret: string, method: string, path: string, timestamp: string, nonce: string, body: string) {
  return createHmac("sha256", secret).update([method, path, timestamp, nonce, sha256(body)].join("\n")).digest("hex");
}

function envelopeSignature(secret: string, envelope: unknown) {
  return createHmac("sha256", secret).update(canonical(envelope)).digest("hex");
}

function safeEqualHex(actual: string, expected: string) {
  if (!/^[a-f0-9]{64}$/i.test(actual) || !/^[a-f0-9]{64}$/i.test(expected)) return false;
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function authorisationCode(secret: string, id: string, requestId: string) {
  const signature = createHmac("sha256", secret).update(`${id}\n${requestId}`).digest("base64url");
  return `${id}.${signature}`;
}

function configured(env: NavigatorImportEnv) {
  return env.NAVIGATOR_IMPORT_ENABLED === "true" && Boolean(env.NAVIGATOR_EXPORT_BASE_URL && env.NAVIGATOR_EXPORT_HMAC_SECRET && env.APPLICATION_ORIGIN && env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY);
}

function bearer(request: Request) {
  const value = request.headers.get("Authorization") ?? "";
  if (!value.startsWith("Bearer ")) throw new Error("application_authentication_required");
  return value;
}

async function userRpc<T>(env: NavigatorImportEnv, authorization: string, name: string, body: unknown): Promise<T> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.text()).slice(0, 300) || `rpc_${name}_failed`);
  return await response.json() as T;
}

async function userRows<T>(env: NavigatorImportEnv, authorization: string, query: string): Promise<T[]> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, { headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization } });
  if (!response.ok) throw new Error(response.status === 401 ? "application_authentication_required" : "record_access_denied");
  return await response.json() as T[];
}

function serviceHeaders(env: NavigatorImportEnv, contentType?: string) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return {
    apikey: key,
    ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }),
    ...(contentType ? { "Content-Type": contentType } : {}),
  };
}

async function storagePut(env: NavigatorImportEnv, path: string, bytes: Uint8Array) {
  const response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/navigator-evidence-reports/${path}`, {
    method: "POST",
    headers: { ...serviceHeaders(env, "application/pdf"), "x-upsert": "false" },
    body: Buffer.from(bytes),
  });
  if (!response.ok) throw new Error(`pdf_storage_upload_failed:${response.status}`);
}

async function storageGet(env: NavigatorImportEnv, path: string): Promise<Uint8Array> {
  const response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/navigator-evidence-reports/${path}`, { headers: serviceHeaders(env) });
  if (!response.ok) throw new Error(`pdf_storage_read_failed:${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function storageDelete(env: NavigatorImportEnv, paths: string[]) {
  await fetch(`${env.SUPABASE_URL}/storage/v1/object/navigator-evidence-reports`, {
    method: "DELETE",
    headers: serviceHeaders(env, "application/json"),
    body: JSON.stringify({ prefixes: paths }),
  });
}

function parseAge(value: string, at: Date): number | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const dob = new Date(`${trimmed}T00:00:00Z`);
    let age = at.getUTCFullYear() - dob.getUTCFullYear();
    const beforeBirthday = at.getUTCMonth() < dob.getUTCMonth() || (at.getUTCMonth() === dob.getUTCMonth() && at.getUTCDate() < dob.getUTCDate());
    if (beforeBirthday) age -= 1;
    return age;
  }
  const match = trimmed.match(/\b(\d{1,2})\b/);
  return match ? Number(match[1]) : null;
}

function normalizeName(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function matchNavigatorSubject(
  patient: { given_name: string; date_of_birth: string | null },
  subject: TransferEnvelope["subjectProfile"],
  sealedAt: string,
) {
  if (!patient.date_of_birth) return { status: "blocked", reason: "monitor_date_of_birth_missing" };
  if (!subject.dobOrAge) return { status: "blocked", reason: "navigator_date_or_age_missing" };
  const fullDate = /^\d{4}-\d{2}-\d{2}$/.test(subject.dobOrAge);
  if (fullDate && subject.dobOrAge !== patient.date_of_birth) return { status: "blocked", reason: "date_of_birth_mismatch" };
  if (!fullDate) {
    const at = new Date(sealedAt);
    const sourceAge = parseAge(subject.dobOrAge, at);
    const monitorAge = parseAge(patient.date_of_birth, at);
    if (sourceAge === null || sourceAge !== monitorAge) return { status: "blocked", reason: "age_mismatch" };
  }
  if (normalizeName(patient.given_name) !== normalizeName(subject.firstName)) {
    return { status: "name_confirmation_required", reason: "first_name_mismatch" };
  }
  return { status: "match", reason: fullDate ? "date_of_birth_and_name" : "age_and_name" };
}

async function navigatorPost<T>(env: NavigatorImportEnv, path: string, bodyValue: unknown): Promise<T> {
  const secret = env.NAVIGATOR_EXPORT_HMAC_SECRET ?? "";
  const body = JSON.stringify(bodyValue);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(24).toString("base64url");
  const response = await fetch(new URL(path, env.NAVIGATOR_EXPORT_BASE_URL).toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Threadline-Timestamp": timestamp,
      "X-Threadline-Nonce": nonce,
      "X-Threadline-Signature": signRequest(secret, "POST", path, timestamp, nonce, body),
    },
    body,
  });
  const result = await response.json().catch(() => ({ error: "invalid_partner_response" })) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? `navigator_${response.status}`);
  return result;
}

export async function handleNavigatorImport(request: Request, env: NavigatorImportEnv, path: string): Promise<Response> {
  if (!configured(env)) return json({ code: "navigator_import_not_available" }, 404);
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  try {
    if (path.endsWith("/requests")) return await createRequest(request, env);
    if (path.endsWith("/preview")) return await previewImport(request, env);
    if (path.endsWith("/confirm")) return await confirmImport(request, env);
    if (path.endsWith("/cancel")) return await cancelRequest(request, env);
    return json({ code: "not_found" }, 404);
  } catch (error) {
    const code = error instanceof Error ? error.message : "navigator_import_failed";
    const status = code === "application_authentication_required" ? 401 : code.includes("access_denied") ? 403 : code.includes("mismatch") || code.includes("blocked") || code.includes("consumed") ? 409 : 400;
    return json({ code }, status);
  }
}

async function createRequest(request: Request, env: NavigatorImportEnv) {
  const authorization = bearer(request);
  const input = await request.json() as { patientId?: string };
  if (!/^[0-9a-f-]{36}$/i.test(input.patientId ?? "")) throw new Error("invalid_patient_id");
  const row = await userRpc<{ id: string; expires_at: string }>(env, authorization, "create_navigator_transfer_request", {
    p_patient_id: input.patientId,
    p_clinic_name: env.NAVIGATOR_CLINIC_NAME ?? "Your clinic",
  });
  const expires = Math.floor(new Date(row.expires_at).getTime() / 1000);
  const clinic = env.NAVIGATOR_CLINIC_NAME ?? "Your clinic";
  const returnUrl = new URL("/api/navigator-return", env.APPLICATION_ORIGIN).toString();
  const secret = env.NAVIGATOR_EXPORT_HMAC_SECRET ?? "";
  const sig = createHmac("sha256", secret).update(`${row.id}\n${expires}\n${clinic}\n${returnUrl}`).digest("hex");
  const link = new URL("/monitor-transfer", env.NAVIGATOR_EXPORT_BASE_URL);
  link.searchParams.set("request", row.id);
  link.searchParams.set("expires", String(expires));
  link.searchParams.set("clinic", clinic);
  link.searchParams.set("sig", sig);
  return json({ requestId: row.id, expiresAt: row.expires_at, familyAuthorisationUrl: link.toString() }, 201);
}

async function previewImport(request: Request, env: NavigatorImportEnv) {
  const authorization = bearer(request);
  const input = await request.json() as { requestId?: string; authorisationCode?: string };
  if (!input.requestId || !input.authorisationCode) throw new Error("invalid_preview_request");
  const rows = await userRows<{ id: string; patient_id: string; state: string }>(env, authorization, `navigator_transfer_requests?id=eq.${encodeURIComponent(input.requestId)}&select=id,patient_id,state`);
  const transfer = rows[0];
  if (!transfer || transfer.state !== "pending") throw new Error("transfer_request_not_available");
  const requestNonce = randomBytes(24).toString("base64url");
  const partner = await navigatorPost<{ envelope: TransferEnvelope; signature: string }>(env, "/api/integrations/monitor/v1/evidence-package", {
    authorisationCode: input.authorisationCode,
    requestId: input.requestId,
    requestNonce,
  });
  if (!safeEqualHex(partner.signature, envelopeSignature(env.NAVIGATOR_EXPORT_HMAC_SECRET ?? "", partner.envelope))) throw new Error("navigator_response_signature_mismatch");
  if (partner.envelope.requestId !== input.requestId || partner.envelope.requestNonce !== requestNonce) throw new Error("navigator_response_binding_mismatch");
  const pkg = partner.envelope.evidencePackage;
  const importedAlready = await userRows<{ id: string; committed_at: string }>(
    env,
    authorization,
    `navigator_import_attempts?patient_id=eq.${encodeURIComponent(transfer.patient_id)}&package_id=eq.${encodeURIComponent(pkg.packageId)}&state=eq.committed&select=id,committed_at`,
  );
  const items = (pkg as { items?: unknown }).items;
  const checksum = ((pkg as { manifest?: { checksum?: string } }).manifest?.checksum) ?? "";
  if (!safeEqualHex(checksum, sha256(canonical(items)))) throw new Error("evidence_package_checksum_mismatch");
  const bytes = new Uint8Array(Buffer.from(partner.envelope.pdf.bytesBase64, "base64"));
  if (bytes.byteLength !== partner.envelope.pdf.size || bytes.byteLength > MAX_PDF_BYTES || sha256(bytes) !== partner.envelope.pdf.sha256) throw new Error("pdf_integrity_mismatch");
  const patients = await userRows<{ id: string; given_name: string; date_of_birth: string | null }>(env, authorization, `patients?id=eq.${encodeURIComponent(transfer.patient_id)}&select=id,given_name,date_of_birth`);
  const patient = patients[0];
  if (!patient) throw new Error("patient_access_denied");
  const sealedAt = (pkg as { seal?: { sealedAt?: string } }).seal?.sealedAt ?? "";
  const match = matchNavigatorSubject(patient, partner.envelope.subjectProfile, sealedAt);
  if (match.status === "blocked") throw new Error(`patient_match_blocked:${match.reason}`);
  if (importedAlready[0]) {
    return json(
      {
        attemptId: null,
        match,
        package: pkg,
        pdf: { ...partner.envelope.pdf, bytesBase64: undefined },
        alreadyImported: importedAlready[0],
      },
      200,
    );
  }
  const storagePath = `staged/${randomUUID()}.pdf`;
  const storedEnvelope = { ...partner.envelope, pdf: { ...partner.envelope.pdf, bytesBase64: undefined } };
  await storagePut(env, storagePath, bytes);
  try {
    const attemptId = await userRpc<string>(env, authorization, "stage_navigator_import", {
      p_request_id: input.requestId,
      p_authorisation_id: partner.envelope.authorisationId,
      p_package_id: pkg.packageId,
      p_manifest_hash: pkg.seal.manifestHash,
      p_pdf_sha256: partner.envelope.pdf.sha256,
      p_pdf_size: bytes.byteLength,
      p_storage_path: storagePath,
      p_envelope: storedEnvelope,
      p_match_result: match,
    });
    return json({ attemptId, match, package: pkg, pdf: storedEnvelope.pdf, alreadyImported: null }, 201);
  } catch (error) {
    await storageDelete(env, [storagePath]);
    throw error;
  }
}

async function confirmImport(request: Request, env: NavigatorImportEnv) {
  const authorization = bearer(request);
  const input = await request.json() as { attemptId?: string; nameConfirmationReason?: string };
  if (!input.attemptId) throw new Error("invalid_confirmation_request");
  const rows = await userRows<{ id: string; request_id: string; authorisation_id: string; manifest_hash: string; pdf_sha256: string; pdf_size: number; storage_path: string; state: string; staged_envelope: TransferEnvelope; patient_id: string }>(env, authorization, `navigator_import_attempts?id=eq.${encodeURIComponent(input.attemptId)}&select=*`);
  const attempt = rows[0];
  if (!attempt || attempt.state !== "staged") throw new Error("staged_attempt_not_available");
  const stagedBytes = await storageGet(env, attempt.storage_path);
  if (stagedBytes.byteLength !== attempt.pdf_size || sha256(stagedBytes) !== attempt.pdf_sha256) throw new Error("staged_pdf_integrity_mismatch");
  const patients = await userRows<{ given_name: string; date_of_birth: string | null }>(env, authorization, `patients?id=eq.${encodeURIComponent(attempt.patient_id)}&select=given_name,date_of_birth`);
  const sealedAt = (attempt.staged_envelope.evidencePackage as { seal?: { sealedAt?: string } }).seal?.sealedAt ?? "";
  const match = matchNavigatorSubject(patients[0], attempt.staged_envelope.subjectProfile, sealedAt);
  if (match.status === "blocked") throw new Error(`patient_match_blocked:${match.reason}`);
  const code = authorisationCode(env.NAVIGATOR_EXPORT_HMAC_SECRET ?? "", attempt.authorisation_id, attempt.request_id);
  const partner = await navigatorPost<{ receipt: Record<string, unknown>; signature: string }>(env, "/api/integrations/monitor/v1/authorisations/confirm", {
    authorisationCode: code,
    requestId: attempt.request_id,
    manifestHash: attempt.manifest_hash,
  });
  if (!safeEqualHex(partner.signature, envelopeSignature(env.NAVIGATOR_EXPORT_HMAC_SECRET ?? "", partner.receipt))) throw new Error("navigator_receipt_signature_mismatch");
  const committedPath = attempt.storage_path.replace("staged/", "committed/");
  await storagePut(env, committedPath, stagedBytes);
  try {
    const evidenceImportId = await userRpc<string>(env, authorization, "commit_navigator_import", {
      p_attempt_id: attempt.id,
      p_receipt: partner.receipt,
      p_name_reason: input.nameConfirmationReason ?? null,
    });
    await storageDelete(env, [attempt.storage_path]);
    return json({ code: "committed", evidenceImportId }, 201);
  } catch (error) {
    await storageDelete(env, [committedPath, attempt.storage_path]);
    await userRpc(env, authorization, "fail_navigator_import", { p_attempt_id: attempt.id, p_reason: error instanceof Error ? error.message : "commit_failed" }).catch(() => undefined);
    throw error;
  }
}

async function cancelRequest(request: Request, env: NavigatorImportEnv) {
  const authorization = bearer(request);
  const input = await request.json() as { requestId?: string };
  if (!input.requestId) throw new Error("invalid_cancel_request");
  await userRpc(env, authorization, "cancel_navigator_transfer_request", { p_request_id: input.requestId });
  return json({ code: "cancelled" });
}
