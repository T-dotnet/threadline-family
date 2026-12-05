import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface ThreadSyncEnv {
  THREAD_SYNC_ENABLED?: string;
  THREAD_SOURCE_CONFIG_JSON?: string;
  THREAD_DOCUMENT_MODE?: string;
  THREAD_SCAN_ADAPTER?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const requestPreviewPath = "/api/partner/v1/connection-requests/preview";

interface SourceConfig {
  sourceSystem: "snap5" | "navigator";
  baseUrl: string;
  credentialId: string;
  hmacKey: string;
}

interface ProductConnection {
  id: string;
  source_system: "snap5" | "navigator";
  feed_cursor: number;
  status: string;
  last_successful_sync_at?: string | null;
  remote_revoke_status?: string;
}

interface InboxItem {
  id: string;
  connection_id: string;
  event_id: string;
  item_key: string | null;
  item_version: number | null;
  event_type: string;
}

interface ChangeEvent {
  eventId: string;
  connectionId: string;
  seq: number;
  type: string;
  itemKey?: string;
  itemVersion?: number;
  supersedesVersion?: number;
  contract?: string;
  contentSha256?: string;
  control?: Record<string, unknown>;
}

interface ThreadDocument {
  documentId: string;
  originalFilename: string;
  mimeType: string;
  byteLength: number;
  contentSha256: string;
  classification: string;
  scanStatus: string;
}

const allowedMimeTypes = new Set(["application/pdf", "application/json", "text/plain"]);
const maxDocumentBytes = 5 * 1024 * 1024;

export function isThreadReceiverPartnerApi(pathname: string): boolean {
  return pathname === requestPreviewPath;
}

export async function handleThreadReceiverPartnerApi(request: Request, env: ThreadSyncEnv): Promise<Response> {
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!env.THREAD_SOURCE_CONFIG_JSON || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ code: "thread_partner_unavailable" }, 503);
  const credentialId = request.headers.get("X-Threadline-Credential") ?? "";
  let configs: SourceConfig[];
  try { configs = parseSourceConfigs(env.THREAD_SOURCE_CONFIG_JSON); } catch { return json({ code: "thread_partner_unavailable" }, 503); }
  const config = configs.find((candidate) => candidate.credentialId === credentialId);
  if (!config) return json({ code: "forbidden" }, 403);
  const timestamp = request.headers.get("X-Threadline-Timestamp") ?? "";
  const nonce = request.headers.get("X-Threadline-Nonce") ?? "";
  const supplied = request.headers.get("X-Threadline-Signature") ?? "";
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > 8192 || !verifyPartnerSignature({ method: request.method, pathAndQuery: requestPreviewPath, timestamp, nonce, bodyBytes: bytes, supplied, secret: config.hmacKey })) return json({ code: "invalid_partner_request" }, 401);
  const accepted = await serviceRpc<boolean>(env, "record_thread_partner_nonce", { p_credential_id: credentialId, p_nonce_sha256: sha256(new TextEncoder().encode(nonce)), p_request_timestamp: timestamp, p_expires_at: new Date(Date.parse(timestamp) + 300_000).toISOString() });
  if (!accepted) return json({ code: "replayed_partner_request" }, 409);
  let input: { requestCode?: string };
  try { input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return json({ code: "invalid_json" }, 400); }
  if (!/^[A-Za-z0-9_-]{43}$/.test(input.requestCode ?? "")) return json({ code: "invalid_request" }, 400);
  const result = await serviceRpc<Record<string, unknown>>(env, "preview_thread_connection_request", { p_code_sha256: sha256(new TextEncoder().encode(input.requestCode!)), p_source_system: config.sourceSystem });
  const code = String(result?.code ?? "unavailable");
  return json(result, code === "ok" ? 200 : code === "gone" ? 410 : code === "not_found" ? 404 : 409);
}

export async function handleThreadManualSync(request: Request, env: ThreadSyncEnv): Promise<Response> {
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!syncConfigured(env)) return json({ code: "thread_sync_disabled" }, 503);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ code: "application_authentication_required" }, 401);
  const input = await request.json().catch(() => ({})) as { connectionId?: string };
  if (!input.connectionId || !isUuid(input.connectionId)) return json({ code: "invalid_connection_id" }, 400);
  const visible = await supabaseUserGet(env, authorization, `product_connections?id=eq.${encodeURIComponent(input.connectionId)}&status=eq.active&select=id`);
  if (!visible.ok) return json({ code: visible.status === 401 ? "application_authentication_required" : "connection_access_denied" }, visible.status === 401 ? 401 : 403);
  const rows = await visible.json() as Array<{ id: string }>;
  if (rows.length !== 1) return json({ code: "connection_access_denied" }, 403);
  const result = await runThreadSync(env, input.connectionId);
  return json(result, result.failed > 0 ? 207 : 200);
}

export async function handleThreadInvitationPreview(request: Request, env: ThreadSyncEnv): Promise<Response> {
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!syncConfigured(env)) return json({ code: "thread_sync_disabled" }, 503);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ code: "application_authentication_required" }, 401);
  const input = await request.json().catch(() => ({})) as { sourceSystem?: string; invitationToken?: string };
  if (!["snap5", "navigator"].includes(input.sourceSystem ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(input.invitationToken ?? "")) return json({ code: "invalid_invitation" }, 400);
  if (!await applicationUserIsCurrent(env, authorization)) return json({ code: "application_authentication_required" }, 401);
  const config = parseSourceConfigs(env.THREAD_SOURCE_CONFIG_JSON ?? "[]").find((candidate) => candidate.sourceSystem === input.sourceSystem);
  if (!config) return json({ code: "source_not_configured" }, 503);
  try {
    const preview = await partnerJson<Record<string, unknown>>(config, "/api/partner/v1/invitations/preview", "POST", { invitationToken: input.invitationToken });
    return json(preview, 200);
  } catch (error) { const normalized = normalizeSyncError(error); return json({ code: normalized.code }, normalized.retryable ? 502 : 400); }
}

export async function handleThreadConnectionEstablish(request: Request, env: ThreadSyncEnv): Promise<Response> {
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!syncConfigured(env)) return json({ code: "thread_sync_disabled" }, 503);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ code: "application_authentication_required" }, 401);
  const input = await request.json().catch(() => ({})) as { patientId?: string; sourceSystem?: string; invitationToken?: string; connectionRequestId?: string | null; identityOutcome?: string };
  if (!isUuid(input.patientId ?? "") || !["snap5", "navigator"].includes(input.sourceSystem ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(input.invitationToken ?? "") || !["consistent", "minor_difference_confirmed"].includes(input.identityOutcome ?? "")) return json({ code: "invalid_connection_request" }, 400);
  if (input.connectionRequestId && !isUuid(input.connectionRequestId)) return json({ code: "invalid_connection_request" }, 400);
  const patient = await supabaseUserGet(env, authorization, `patients?id=eq.${encodeURIComponent(input.patientId!)}&select=id`);
  if (!patient.ok || ((await patient.json()) as unknown[]).length !== 1) return json({ code: "patient_access_denied" }, 403);
  if (input.connectionRequestId) {
    const validRequest = await supabaseUserRpc(env, authorization, "validate_thread_connection_request", { p_request_id: input.connectionRequestId, p_patient_id: input.patientId, p_source_system: input.sourceSystem });
    if (!validRequest.ok || await validRequest.json() !== true) return json({ code: "connection_request_invalid_or_expired" }, 409);
  }
  const config = parseSourceConfigs(env.THREAD_SOURCE_CONFIG_JSON ?? "[]").find((candidate) => candidate.sourceSystem === input.sourceSystem);
  if (!config) return json({ code: "source_not_configured" }, 503);
  const claimKey = sha256(new TextEncoder().encode(`${input.sourceSystem}\n${input.invitationToken}\n${input.patientId}`));
  const receiverSubjectRef = `monitor:${randomBytes(24).toString("base64url")}`;
  try {
    const source = await partnerJson<{ invitation: Record<string, unknown>; connection: { connectionId: string }; grant: Record<string, unknown> }>(config, "/api/partner/v1/connections", "POST", { invitationToken: input.invitationToken, receiverConnectionRequestId: input.connectionRequestId ?? null, receiverSubjectRef, identityCheck: { outcome: input.identityOutcome } }, { "Idempotency-Key": claimKey });
    const claimReceipt = { invitationId: source.invitation?.invitationId, connectionId: source.connection?.connectionId, claimStatus: "accepted", claimKeySha256: sha256(new TextEncoder().encode(claimKey)) };
    const established = await supabaseUserRpc(env, authorization, "establish_thread_connection", { p_patient_id: input.patientId, p_invitation: source.invitation, p_claim_receipt: claimReceipt, p_identity_outcome: input.identityOutcome === "consistent" ? "none" : "minor" });
    if (!established.ok) return json({ code: established.status === 403 ? "family_authority_required" : "receiver_establishment_failed" }, established.status === 403 ? 403 : 409);
    const connectionId = await established.json() as string;
    const sync = await runThreadSync(env, connectionId);
    return json({ code: "established", connectionId, sync }, sync.failed > 0 ? 207 : 201);
  } catch (error) { const normalized = normalizeSyncError(error); return json({ code: normalized.code }, normalized.retryable ? 502 : 409); }
}

export async function handleThreadDocumentDownload(request: Request, env: ThreadSyncEnv, documentId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ code: "method_not_allowed" }, 405);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ code: "thread_storage_unavailable" }, 503);
  if (!isUuid(documentId)) return json({ code: "invalid_document_id" }, 400);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ code: "application_authentication_required" }, 401);
  const lookup = await supabaseUserRpc(env, authorization, "get_received_thread_document", { p_document_id: documentId });
  if (!lookup.ok) return json({ code: lookup.status === 401 ? "application_authentication_required" : "document_access_denied" }, lookup.status === 401 ? 401 : 403);
  const documents = await lookup.json() as Array<{ original_filename: string; mime_type: string; byte_length: number; content_sha256: string; storage_bucket: string; storage_path: string; status: string }>;
  const document = documents[0];
  if (!document || document.status !== "available") return json({ code: "document_not_found" }, 404);
  const object = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${encodeURIComponent(document.storage_bucket)}/${document.storage_path.split("/").map(encodeURIComponent).join("/")}`, {
    headers: serviceHeaders(env),
  });
  if (!object.ok) return json({ code: "document_storage_read_failed" }, 502);
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.byteLength !== Number(document.byte_length) || sha256(bytes) !== document.content_sha256) return json({ code: "document_integrity_failed" }, 502);
  const headers = new Headers({
    "Content-Type": document.mime_type,
    "Content-Length": String(bytes.byteLength),
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeFilename(document.original_filename))}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(request.method === "HEAD" ? null : bytes, { status: 200, headers });
}

export async function runThreadSync(env: ThreadSyncEnv, onlyConnectionId?: string): Promise<{ connections: number; events: number; committed: number; failed: number; disabled?: boolean }> {
  if (!syncConfigured(env)) return { connections: 0, events: 0, committed: 0, failed: 0, disabled: true };
  const configs = parseSourceConfigs(env.THREAD_SOURCE_CONFIG_JSON ?? "[]");
  const suffix = onlyConnectionId ? `&id=eq.${encodeURIComponent(onlyConnectionId)}` : "";
  const connectionsResponse = await supabaseServiceGet(env, `product_connections?status=eq.active&select=id,source_system,feed_cursor,status,last_successful_sync_at${suffix}`);
  if (!connectionsResponse.ok) throw new Error("thread_connections_read_failed");
  const connections = await connectionsResponse.json() as ProductConnection[];
  let events = 0;
  let committed = 0;
  let failed = 0;
  for (const connection of connections) {
    const config = configs.find((candidate) => candidate.sourceSystem === connection.source_system);
    if (!config) { failed += 1; continue; }
    try {
      let after = connection.feed_cursor;
      const received: ChangeEvent[] = [];
      for (let page = 0; page < 100; page += 1) {
        const changes = await partnerJson<{ events: ChangeEvent[] }>(config, `/api/partner/v1/connections/${encodeURIComponent(connection.id)}/changes?after=${after}&limit=100`);
        const batch = changes.events ?? [];
        received.push(...batch);
        if (batch.length < 100) break;
        const next = Math.max(...batch.map((event) => event.seq));
        if (next <= after) throw Object.assign(new Error("source_cursor_did_not_advance"), { retryable: false });
        after = next;
      }
      const ordered = received.sort((left, right) => left.seq - right.seq);
      const hasGap = ordered.some((event, index) => event.seq !== (index === 0 ? connection.feed_cursor + 1 : ordered[index - 1].seq + 1));
      const stale = connection.last_successful_sync_at ? Date.now() - Date.parse(connection.last_successful_sync_at) > 24 * 60 * 60 * 1000 : false;
      if (hasGap || stale) {
        const manifest = await partnerJson<{ items: Array<{ seq: number; eventId: string; itemKey: string; currentVersion: number; contract: string; contentSha256: string }> }>(config, `/api/partner/v1/connections/${encodeURIComponent(connection.id)}/manifest`);
        for (const item of manifest.items ?? []) if (!ordered.some((event) => event.eventId === item.eventId)) ordered.push({ seq: item.seq, eventId: item.eventId, connectionId: connection.id, type: "item.available", itemKey: item.itemKey, itemVersion: item.currentVersion, contract: item.contract, contentSha256: item.contentSha256 });
        ordered.sort((left, right) => left.seq - right.seq);
      }
      for (const event of ordered) {
        await serviceRpc(env, "enqueue_thread_event", { p_connection_id: connection.id, p_event: event });
        events += 1;
      }
    } catch {
      failed += 1;
    }
  }
  await deliverPendingRevocations(env, configs);
  const lease = await serviceRpc<InboxItem[]>(env, "lease_thread_inbox", { p_limit: 50, p_lease_seconds: 120 });
  for (const inbox of lease) {
    const connection = connections.find((candidate) => candidate.id === inbox.connection_id) ?? await getConnection(env, inbox.connection_id);
    const config = connection && configs.find((candidate) => candidate.sourceSystem === connection.source_system);
    if (!config) {
      await failInbox(env, inbox.id, "source_configuration_missing", "The source connection is not configured.", false);
      failed += 1;
      continue;
    }
    try {
      if (["grant.changed", "item.withdrawn", "connection.suspended", "connection.disconnected"].includes(inbox.event_type)) {
        await serviceRpc(env, "commit_thread_control_event", { p_inbox_id: inbox.id });
        await partnerJson(config, `/api/partner/v1/connections/${encodeURIComponent(inbox.connection_id)}/acks`, "POST", { acks: [{ eventId: inbox.event_id, outcome: "imported" }] });
        committed += 1;
        continue;
      }
      if (!inbox.item_key || !inbox.item_version) throw Object.assign(new Error("invalid_item_event"), { retryable: false });
      const item = await partnerJson<Record<string, unknown>>(config, `/api/partner/v1/connections/${encodeURIComponent(inbox.connection_id)}/items/${encodeURIComponent(inbox.item_key)}/versions/${inbox.item_version}`);
      const status = await partnerJson<{ connectionStatus: string; grantVersion: number; assertedAt: string; items: Array<Record<string, unknown>> }>(config, `/api/partner/v1/connections/${encodeURIComponent(inbox.connection_id)}/status`, "POST", { items: [{ itemKey: inbox.item_key, itemVersion: inbox.item_version }] });
      const assertion = { connectionId: inbox.connection_id, grantVersion: status.grantVersion, assertedAt: status.assertedAt, ...(status.items?.[0] ?? {}) };
      const receiverDocument = await receiveDocumentIfPresent(env, config, inbox, item);
      await serviceRpc(env, "commit_thread_item", { p_inbox_id: inbox.id, p_item: item, p_status_assertion: assertion, p_receiver_document: receiverDocument });
      await partnerJson(config, `/api/partner/v1/connections/${encodeURIComponent(inbox.connection_id)}/acks`, "POST", { acks: [{ eventId: inbox.event_id, outcome: "imported" }] });
      committed += 1;
    } catch (error) {
      const normalized = normalizeSyncError(error);
      await failInbox(env, inbox.id, normalized.code, normalized.safeMessage, normalized.retryable);
      failed += 1;
    }
  }
  await serviceRpc(env, "mark_thread_connection_stale", { p_as_of: new Date().toISOString() });
  return { connections: connections.length, events, committed, failed };
}

async function deliverPendingRevocations(env: ThreadSyncEnv, configs: SourceConfig[]): Promise<void> {
  const response = await supabaseServiceGet(env, "product_connections?status=eq.disconnected&remote_revoke_status=eq.pending&select=id,source_system,feed_cursor,status,remote_revoke_status&limit=50");
  if (!response.ok) throw new Error("pending_revocations_read_failed");
  const pending = await response.json() as ProductConnection[];
  for (const connection of pending) {
    const config = configs.find((candidate) => candidate.sourceSystem === connection.source_system);
    if (!config) continue;
    let accepted = false;
    try { await partnerJson(config, `/api/partner/v1/connections/${encodeURIComponent(connection.id)}/revoke`, "POST", { reason: "Disconnected in Threadline Monitor" }); accepted = true; } catch { accepted = false; }
    await serviceRpc(env, "record_thread_remote_revoke", { p_connection_id: connection.id, p_accepted: accepted });
  }
}

export function buildPartnerSignature(method: string, pathAndQuery: string, timestamp: string, nonce: string, bodyBytes: Uint8Array, secret: string): string {
  const bodyHash = sha256(bodyBytes);
  return createHmac("sha256", Buffer.from(secret, "base64url")).update(`${method.toUpperCase()}\n${pathAndQuery}\n${timestamp}\n${nonce}\n${bodyHash}`).digest("base64url");
}

export function verifyPartnerSignature(input: { method: string; pathAndQuery: string; timestamp: string; nonce: string; bodyBytes: Uint8Array; supplied: string; secret: string; now?: Date }): boolean {
  const timestampMs = Date.parse(input.timestamp);
  const now = input.now?.getTime() ?? Date.now();
  if (!Number.isFinite(timestampMs) || Math.abs(now - timestampMs) > 300_000 || !/^[A-Za-z0-9_-]{16,128}$/.test(input.nonce)) return false;
  const expected = Buffer.from(buildPartnerSignature(input.method, input.pathAndQuery, input.timestamp, input.nonce, input.bodyBytes, input.secret));
  const supplied = Buffer.from(input.supplied);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function syncConfigured(env: ThreadSyncEnv): boolean {
  return env.THREAD_SYNC_ENABLED === "true" && Boolean(env.THREAD_SOURCE_CONFIG_JSON && env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY);
}

function parseSourceConfigs(value: string): SourceConfig[] {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error("invalid_thread_source_config"); }
  if (!Array.isArray(parsed)) throw new Error("invalid_thread_source_config");
  return parsed.map((entry) => {
    const item = entry as Partial<SourceConfig>;
    if (!item || !["snap5", "navigator"].includes(item.sourceSystem ?? "") || !item.baseUrl || !/^https:\/\//.test(item.baseUrl) || !isUuid(item.credentialId ?? "") || !/^[A-Za-z0-9_-]{43,}$/.test(item.hmacKey ?? "")) throw new Error("invalid_thread_source_config");
    return { sourceSystem: item.sourceSystem as SourceConfig["sourceSystem"], baseUrl: item.baseUrl.replace(/\/$/, ""), credentialId: item.credentialId as string, hmacKey: item.hmacKey as string };
  });
}

async function partnerJson<T = Record<string, unknown>>(config: SourceConfig, pathAndQuery: string, method = "GET", body?: unknown, additionalHeaders: Record<string, string> = {}): Promise<T> {
  const bodyText = body === undefined ? "" : JSON.stringify(body);
  const bodyBytes = new TextEncoder().encode(bodyText);
  const timestamp = new Date().toISOString();
  const nonce = randomBytes(24).toString("base64url");
  const response = await fetch(`${config.baseUrl}${pathAndQuery}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Threadline-Credential": config.credentialId,
      "X-Threadline-Timestamp": timestamp,
      "X-Threadline-Nonce": nonce,
      "X-Threadline-Signature": buildPartnerSignature(method, pathAndQuery, timestamp, nonce, bodyBytes, config.hmacKey),
      ...additionalHeaders,
    },
    body: body === undefined ? undefined : bodyText,
  });
  if (!response.ok) throw Object.assign(new Error("partner_request_failed"), { retryable: response.status >= 500 || response.status === 429, status: response.status });
  return response.status === 204 ? {} as T : await response.json() as T;
}

async function receiveDocumentIfPresent(env: ThreadSyncEnv, config: SourceConfig, inbox: InboxItem, item: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const document = item.document as ThreadDocument | undefined;
  if (!document) return null;
  if (env.THREAD_DOCUMENT_MODE !== "synthetic_only" || document.classification !== "synthetic") throw Object.assign(new Error("real_document_transfer_disabled"), { retryable: false });
  if (!allowedMimeTypes.has(document.mimeType) || document.byteLength < 1 || document.byteLength > maxDocumentBytes) throw Object.assign(new Error("document_metadata_rejected"), { retryable: false });
  const content = await partnerBytes(config, `/api/partner/v1/connections/${encodeURIComponent(inbox.connection_id)}/items/${encodeURIComponent(inbox.item_key ?? "")}/versions/${inbox.item_version}/content`);
  if (content.bytes.byteLength !== document.byteLength || content.mimeType !== document.mimeType || sha256(content.bytes) !== document.contentSha256) throw Object.assign(new Error("document_integrity_failed"), { retryable: false });
  const scanAdapter = env.THREAD_SCAN_ADAPTER ?? "synthetic-eicar-v1";
  if (!scanSyntheticDocument(content.bytes, scanAdapter)) throw Object.assign(new Error("document_scan_rejected"), { retryable: false });
  const path = `${inbox.connection_id}/${document.documentId}/${document.contentSha256}`;
  const upload = await fetch(`${env.SUPABASE_URL}/storage/v1/object/threadline-received-documents/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: { ...serviceHeaders(env), "Content-Type": document.mimeType, "x-upsert": "false" },
    body: content.bytes.buffer.slice(content.bytes.byteOffset, content.bytes.byteOffset + content.bytes.byteLength) as ArrayBuffer,
  });
  if (!upload.ok && upload.status !== 409) throw Object.assign(new Error("document_storage_failed"), { retryable: true });
  return { contentSha256: document.contentSha256, byteLength: document.byteLength, scanStatus: "clean", scanAdapterVersion: scanAdapter, storageBucket: "threadline-received-documents", storagePath: path };
}

async function partnerBytes(config: SourceConfig, pathAndQuery: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const timestamp = new Date().toISOString();
  const nonce = randomBytes(24).toString("base64url");
  const empty = new Uint8Array();
  const response = await fetch(`${config.baseUrl}${pathAndQuery}`, { headers: {
    "X-Threadline-Credential": config.credentialId,
    "X-Threadline-Timestamp": timestamp,
    "X-Threadline-Nonce": nonce,
    "X-Threadline-Signature": buildPartnerSignature("GET", pathAndQuery, timestamp, nonce, empty, config.hmacKey),
  } });
  if (!response.ok) throw Object.assign(new Error("document_fetch_failed"), { retryable: response.status >= 500 || response.status === 429 });
  const declaredLength = Number(response.headers.get("Content-Length") ?? 0);
  if (declaredLength > maxDocumentBytes) throw Object.assign(new Error("document_too_large"), { retryable: false });
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxDocumentBytes) throw Object.assign(new Error("document_too_large"), { retryable: false });
  return { bytes, mimeType: response.headers.get("Content-Type")?.split(";")[0] ?? "" };
}

function scanSyntheticDocument(bytes: Uint8Array, adapter: string): boolean {
  if (adapter !== "synthetic-eicar-v1") return false;
  const text = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.byteLength, 4096)));
  return !text.includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE") && !text.includes("X5O!P%@AP");
}

export function validateSyntheticDocumentBytes(document: Pick<ThreadDocument, "mimeType" | "byteLength" | "contentSha256" | "classification">, bytes: Uint8Array, adapter = "synthetic-eicar-v1"): { contentSha256: string; byteLength: number; scanStatus: "clean" } {
  if (document.classification !== "synthetic") throw new Error("real_document_transfer_disabled");
  if (!allowedMimeTypes.has(document.mimeType) || document.byteLength < 1 || document.byteLength > maxDocumentBytes) throw new Error("document_metadata_rejected");
  if (bytes.byteLength !== document.byteLength || sha256(bytes) !== document.contentSha256) throw new Error("document_integrity_failed");
  if (document.mimeType === "application/pdf" && new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("document_mime_mismatch");
  if (!scanSyntheticDocument(bytes, adapter)) throw new Error("document_scan_rejected");
  return { contentSha256: document.contentSha256, byteLength: bytes.byteLength, scanStatus: "clean" };
}

async function getConnection(env: ThreadSyncEnv, id: string): Promise<ProductConnection | null> {
  const response = await supabaseServiceGet(env, `product_connections?id=eq.${encodeURIComponent(id)}&select=id,source_system,feed_cursor,status`);
  if (!response.ok) return null;
  return ((await response.json()) as ProductConnection[])[0] ?? null;
}

async function failInbox(env: ThreadSyncEnv, id: string, code: string, safeMessage: string, retryable: boolean): Promise<void> {
  await serviceRpc(env, "fail_thread_inbox", { p_inbox_id: id, p_error_code: code, p_safe_message: safeMessage, p_retryable: retryable });
}

function normalizeSyncError(error: unknown): { code: string; safeMessage: string; retryable: boolean } {
  const source = error as { message?: string; retryable?: boolean };
  const code = /^[a-z0-9_]{3,80}$/.test(source.message ?? "") ? source.message as string : "thread_sync_failed";
  const nonRetryable = new Set(["real_document_transfer_disabled", "document_metadata_rejected", "document_integrity_failed", "document_scan_rejected"]);
  return { code, safeMessage: nonRetryable.has(code) ? "The source item did not meet transfer controls." : "The source item could not be synchronised and will be retried safely.", retryable: typeof source.retryable === "boolean" ? source.retryable : !nonRetryable.has(code) };
}

async function serviceRpc<T = unknown>(env: ThreadSyncEnv, name: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, { method: "POST", headers: { ...serviceHeaders(env), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw Object.assign(new Error(`${name}_failed`), { retryable: response.status >= 500 || response.status === 429 });
  return await response.json().catch(() => undefined) as T;
}

function supabaseServiceGet(env: ThreadSyncEnv, path: string): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: serviceHeaders(env) });
}

function supabaseUserGet(env: ThreadSyncEnv, authorization: string, path: string): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization } });
}

function supabaseUserRpc(env: ThreadSyncEnv, authorization: string, name: string, body: Record<string, unknown>): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function applicationUserIsCurrent(env: ThreadSyncEnv, authorization: string): Promise<boolean> {
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization } });
  return response.ok;
}

function serviceHeaders(env: ThreadSyncEnv): Record<string, string> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return key.startsWith("sb_secret_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
}

function sha256(value: Uint8Array): string { return createHash("sha256").update(value).digest("hex"); }
function isUuid(value: string): boolean { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function safeFilename(value: string): string { return value.replace(/[\r\n\\/\0"]/g, "_").slice(0, 180) || "document"; }
function json(body: Record<string, unknown>, status: number): Response { return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } }); }
