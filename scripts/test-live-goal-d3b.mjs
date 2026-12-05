import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  handleThreadConnectionEstablish,
  handleThreadInvitationPreview,
  handleThreadManualSync,
} from "../worker/thread-sync.ts";
import { threadFamilyApi, buildPartnerSignature } from "../../../threadline-snap5-d3/worker/thread-api.ts";

const required = [
  "MONITOR_SUPABASE_URL", "MONITOR_SUPABASE_ANON_KEY", "MONITOR_SUPABASE_SERVICE_ROLE_KEY",
  "SNAP_SUPABASE_URL", "SNAP_SUPABASE_SECRET_KEY", "MONITOR_SOURCE_CONFIG_JSON",
  "SNAP_PARTNER_CONFIG_JSON", "SNAP_RECEIVER_CONFIG_JSON", "MONITOR_SYNTHETIC_PASSWORD",
];
for (const name of required) if (!process.env[name]) throw new Error(`${name} is required`);

const monitorUrl = process.env.MONITOR_SUPABASE_URL;
const monitorAnon = process.env.MONITOR_SUPABASE_ANON_KEY;
const monitorService = process.env.MONITOR_SUPABASE_SERVICE_ROLE_KEY;
const snapUrl = process.env.SNAP_SUPABASE_URL;
const snapSecret = process.env.SNAP_SUPABASE_SECRET_KEY;
const monitorSourceConfig = process.env.MONITOR_SOURCE_CONFIG_JSON;
const snapPartnerConfig = process.env.SNAP_PARTNER_CONFIG_JSON;
const snapReceiverConfig = process.env.SNAP_RECEIVER_CONFIG_JSON;
const syntheticPassword = process.env.MONITOR_SYNTHETIC_PASSWORD;
const snapWorkerUrl = "https://snap5-m2-browser.oliver-136.workers.dev";
const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
const root = fileURLToPath(new URL("../", import.meta.url));
const results = [];

// The Supabase CLI redacts the isolated project's opaque server key. Keep the
// application on its production opaque-key path while substituting the valid
// legacy server key only at this acceptance process's database network edge.
const networkFetch = globalThis.fetch.bind(globalThis);
const snapOrigin = new URL(snapUrl).origin;
globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? new Request(input, init) : new Request(input, init);
  if (new URL(request.url).origin !== snapOrigin) {
    const response = await networkFetch(request);
    if (!response.ok && new URL(request.url).pathname.startsWith("/rest/v1/")) {
      const problem = await response.clone().json().catch(() => ({ code: "unreadable_error" }));
      console.error(JSON.stringify({ databasePath: new URL(request.url).pathname, status: response.status, code: problem.code, message: problem.message }));
    }
    return response;
  }
  const headers = new Headers(request.headers);
  let response;
  if (headers.has("Authorization")) response = await networkFetch(request);
  else {
    headers.set("apikey", snapSecret);
    headers.set("Authorization", `Bearer ${snapSecret}`);
    response = await networkFetch(new Request(request, { headers }));
  }
  if (!response.ok && new URL(request.url).pathname.startsWith("/rest/v1/rpc/")) {
    const problem = await response.clone().json().catch(() => ({ code: "unreadable_error" }));
    console.error(JSON.stringify({ databaseRpc: new URL(request.url).pathname.split("/").at(-1), status: response.status, code: problem.code, message: problem.message }));
  }
  return response;
};

function record(name, ok, evidence = {}) {
  results.push({ name, ok: Boolean(ok), evidence });
  if (!ok) console.error(JSON.stringify({ failedCheck: name, evidence }));
  assert.equal(Boolean(ok), true, name);
}
function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
function serviceHeaders(key, extra = {}) { return { apikey: key, Authorization: `Bearer ${key}`, "X-Snap5-Registry-Review": "private-v1", ...extra }; }
function userHeaders(token, extra = {}) { return { apikey: monitorAnon, Authorization: `Bearer ${token}`, ...extra }; }

async function checked(response, label) {
  const text = await response.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch { body = text.slice(0, 500); } }
  if (!response.ok) throw new Error(`${label} failed with ${response.status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
  return body;
}
async function auth(email) {
  const response = await fetch(`${monitorUrl}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: monitorAnon, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: syntheticPassword }),
  });
  const body = await checked(response, `authentication for ${email}`);
  return body.access_token;
}
async function monitorRpc(token, name, body) {
  return checked(await fetch(`${monitorUrl}/rest/v1/rpc/${name}`, {
    method: "POST", headers: userHeaders(token, { "Content-Type": "application/json" }), body: JSON.stringify(body),
  }), `Monitor RPC ${name}`);
}
async function monitorRows(token, path) {
  return checked(await fetch(`${monitorUrl}/rest/v1/${path}`, { headers: userHeaders(token) }), `Monitor query ${path.split("?")[0]}`);
}
async function snapRows(path) {
  return checked(await fetch(`${snapUrl}/rest/v1/${path}`, { headers: serviceHeaders(snapSecret) }), `SNAP-5 query ${path.split("?")[0]}`);
}
async function snapWrite(method, path, body) {
  return checked(await fetch(`${snapUrl}/rest/v1/${path}`, {
    method, headers: serviceHeaders(snapSecret, { "Content-Type": "application/json", Prefer: "return=representation" }),
    body: JSON.stringify(body),
  }), `SNAP-5 ${method} ${path.split("?")[0]}`);
}
async function snapRpc(name, body) {
  return checked(await fetch(`${snapUrl}/rest/v1/rpc/${name}`, {
    method: "POST", headers: serviceHeaders(snapSecret, { "Content-Type": "application/json" }), body: JSON.stringify(body),
  }), `SNAP-5 RPC ${name}`);
}

const clinicianToken = await auth("clinician.monitor@threadline.com.au");
const familyToken = await auth("family.monitor@threadline.com.au");
const familyUserId = JSON.parse(Buffer.from(familyToken.split(".")[1], "base64url").toString("utf8")).sub;

async function createMonitorPatient(label) {
  const patientId = await monitorRpc(clinicianToken, "create_synthetic_patient", { p_given_name: label, p_age: 10 });
  const invitationId = await monitorRpc(clinicianToken, "create_patient_invitation", {
    p_patient_id: patientId,
    p_email: "family.monitor@threadline.com.au",
    p_display_name: "Synthetic Family",
    p_relationship_role: "guardian",
    p_expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
  const priorConsent = await monitorRows(familyToken, `consent_events?patient_id=eq.${patientId}&subject_user_id=eq.${familyUserId}&purpose=eq.care_team_access&select=id&order=occurred_at.desc&limit=1`);
  await monitorRpc(familyToken, "record_consent_event", {
    p_patient_id: patientId,
    p_subject_user_id: familyUserId,
    p_purpose: "care_team_access",
    p_decision: "granted",
    p_authority_basis: "Synthetic Goal D3B patient-scoped invitation acceptance",
    p_scope: { synthetic_only: true, invitation_id: invitationId },
    p_policy_document_id: null,
    p_related_invitation_id: invitationId,
    p_supersedes_id: priorConsent[0]?.id ?? null,
  });
  await monitorRpc(familyToken, "accept_patient_invitation", { p_invitation_id: invitationId });
  return patientId;
}

const localTokenHashSecret = randomBytes(32).toString("hex");
function coordinatorDigest(token) {
  return createHmac("sha256", Buffer.from(localTokenHashSecret, "hex"))
    .update("snap5:registry:coordinator:v1\0").update(token).digest("hex");
}

async function instrument(formKey) {
  const rows = await snapRows("instruments?select=id,version,registry_definition&private_review_at=not.is.null");
  const matching = rows
    .map((row) => ({ ...row, registry_definition: typeof row.registry_definition === "string" ? JSON.parse(row.registry_definition) : row.registry_definition }))
    .filter((row) => row.registry_definition?.form_key === formKey);
  assert.equal(matching.length, 1, `one ${formKey} instrument`);
  return matching[0];
}
async function completeAssignment(hash, draftKey, definition) {
  const accept = await snapRpc("registry_assignment_action", { p_hash: `\\x${hash}`, p_draft: draftKey, p_action: "accept", p_assent: false, p_item: null, p_value: null, p_seq: null });
  assert.equal(accept.code, "accepted", "assignment accepted");
  for (const [index, item] of definition.items.entries()) {
    const saved = await snapRpc("registry_assignment_action", { p_hash: `\\x${hash}`, p_draft: draftKey, p_action: "save", p_assent: false, p_item: Number(item.number), p_value: 1, p_seq: index + 1 });
    assert.equal(saved.code, "saved", `item ${item.number} saved`);
  }
  const submitted = await snapRpc("registry_assignment_action", { p_hash: `\\x${hash}`, p_draft: draftKey, p_action: "submit", p_assent: false, p_item: null, p_value: null, p_seq: null });
  assert.equal(submitted.code, "submitted", "assignment submitted");
}
async function createSnapFixture(label) {
  const parentInstrument = await instrument("child-parent");
  const parentToken = randomBytes(32);
  const parentDigest = coordinatorDigest(parentToken);
  const started = await snapRpc("start_registry_assessment", { p_age: 10, p_label: label, p_hash: `\\x${parentDigest}`, p_referral: null });
  assert.equal(started.code, "ok", "registry assessment started");
  const assessments = await snapRows(`registry_assessments?subject_label=eq.${encodeURIComponent(label)}&select=id&limit=1`);
  assert.equal(assessments.length, 1, "one new registry assessment");
  const assignments = await snapRows(`registry_assignments?assessment_id=eq.${assessments[0].id}&respondent=eq.parent&select=id,draft_key&limit=1`);
  assert.equal(assignments.length, 1, "one parent assignment");
  await completeAssignment(parentDigest, assignments[0].draft_key, parentInstrument.registry_definition);
  return { assessmentId: assessments[0].id, assignmentId: assignments[0].id, draftKey: assignments[0].draft_key, parentCookie: parentToken.toString("base64url"), label };
}
async function addTeacherAssignment(fixture, slot) {
  const teacherInstrument = await instrument("child-teacher");
  const teacherHash = randomBytes(32).toString("hex");
  let assignmentId;
  if (slot === 1) {
    assignmentId = await snapRpc("make_registry_assignment", {
      p_assessment: fixture.assessmentId,
      p_respondent: "teacher",
      p_policy: "demo-teacher-v1",
      p_hash: `\\x${teacherHash}`,
      p_coordinator: true,
      p_clinician: false,
      p_authorised_by: fixture.assignmentId,
    });
  } else {
    const policies = await snapRows("registry_participation_policies?key=eq.demo-teacher-v1&enabled=eq.true&select=key,notice,assent_required,lifetime_seconds&limit=1");
    assert.equal(policies.length, 1, "one active teacher policy");
    const [assignment] = await snapWrite("POST", "registry_assignments", {
      assessment_id: fixture.assessmentId,
      instrument_id: teacherInstrument.id,
      form_key: "child-teacher",
      slot,
      respondent: "teacher",
      policy_key: policies[0].key,
      notice: policies[0].notice,
      assent_required: policies[0].assent_required,
      coordinator_access: true,
      clinician_access: false,
      token_hash: `\\x${teacherHash}`,
      draft_key: randomUUID(),
      expires_at: new Date(Date.now() + Number(policies[0].lifetime_seconds) * 1000).toISOString(),
      authorised_by_assignment: fixture.assignmentId,
    });
    assignmentId = assignment.id;
  }
  assert.match(assignmentId, /^[0-9a-f-]{36}$/i, "teacher assignment created");
  const assignments = await snapRows(`registry_assignments?id=eq.${assignmentId}&select=id,draft_key&limit=1`);
  assert.equal(assignments.length, 1, "one teacher assignment");
  await completeAssignment(teacherHash, assignments[0].draft_key, teacherInstrument.registry_definition);
  return assignmentId;
}

const snapEnv = {
  SUPABASE_URL: snapUrl,
  SUPABASE_SECRET_KEY: `sb_secret_${"x".repeat(32)}`,
  TOKEN_HASH_SECRET: localTokenHashSecret,
  DEMO_SESSION_SECRET: randomBytes(32).toString("base64url"),
  REGISTRY_REVIEW_ENABLED: "true",
  APP_BASE_URL: "https://snap5-m2-browser.oliver-136.workers.dev",
  DEMO_ACCESS_ENABLED: "true",
  APP_EMAIL_ENABLED: "false",
  PARENT_INSTRUMENT_FAMILY: "snap5",
  REGISTRY_PATHWAYS_ENABLED: "true",
  THREAD_PARTNER_CONFIG_JSON: snapPartnerConfig,
  THREAD_RECEIVER_CONFIG_JSON: snapReceiverConfig,
  THREAD_INTEGRATION_ENABLED: "true",
};
const monitorEnv = {
  THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: monitorSourceConfig,
  THREAD_DOCUMENT_MODE: "synthetic_only", THREAD_SCAN_ADAPTER: "synthetic-eicar-v1",
  SUPABASE_URL: monitorUrl, SUPABASE_ANON_KEY: monitorAnon, SUPABASE_SERVICE_ROLE_KEY: monitorService,
};

async function familyApi(fixture, path, method = "POST", body) {
  const request = new Request(`https://snap5.local${path}`, {
    method,
    headers: {
      Origin: "https://snap5.local", Cookie: `snap5_parent=${fixture.parentCookie}`,
      "X-Snap5-Draft-Key": fixture.draftKey, ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await threadFamilyApi(request, snapEnv, new URL(request.url));
  const payload = await response.json();
  return { status: response.status, body: payload };
}
async function previewInvitation(token) {
  const request = new Request("https://monitor.local/api/thread/invitations/preview", {
    method: "POST", headers: { Authorization: `Bearer ${familyToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sourceSystem: "snap5", invitationToken: token }),
  });
  const response = await handleThreadInvitationPreview(request, monitorEnv);
  return { status: response.status, body: await response.json() };
}
async function establish(patientId, invitationToken, connectionRequestId = null, identityOutcome = "consistent") {
  const request = new Request("https://monitor.local/api/thread/connections", {
    method: "POST", headers: { Authorization: `Bearer ${familyToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ patientId, sourceSystem: "snap5", invitationToken, connectionRequestId, identityOutcome }),
  });
  const response = await handleThreadConnectionEstablish(request, monitorEnv);
  return { status: response.status, body: await response.json() };
}
async function sync(connectionId, env = monitorEnv, token = familyToken) {
  const response = await handleThreadManualSync(new Request("https://monitor.local/api/thread/sync", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ connectionId }),
  }), env);
  return { status: response.status, body: await response.json() };
}
async function received(patientId) {
  return monitorRows(familyToken, `received_item_versions?patient_id=eq.${patientId}&select=id,connection_id,item_key,item_version,instrument_key,instrument_version,origin_system,origin_namespace,current_status,clinical_status,baseline_status,item_snapshot,source_status_assertion,export_permissions_applied&order=received_at.asc`);
}
async function connection(patientId, id) {
  const rows = await monitorRows(familyToken, `product_connections?patient_id=eq.${patientId}&id=eq.${id}&select=id,status,current_grant_version,feed_cursor,last_successful_sync_at`);
  return rows[0];
}

async function signedSource(path, body, { keyOverride, nonce } = {}) {
  const config = JSON.parse(monitorSourceConfig)[0];
  const bodyText = body === undefined ? "" : JSON.stringify(body);
  const bytes = new TextEncoder().encode(bodyText);
  const timestamp = new Date().toISOString();
  const requestNonce = nonce ?? randomBytes(24).toString("base64url");
  const signature = buildPartnerSignature(body === undefined ? "GET" : "POST", path, timestamp, requestNonce, bytes, keyOverride ?? config.hmacKey);
  return fetch(`${snapWorkerUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "X-Threadline-Credential": config.credentialId, "X-Threadline-Timestamp": timestamp, "X-Threadline-Nonce": requestNonce, "X-Threadline-Signature": signature },
    body: body === undefined ? undefined : bodyText,
  });
}
async function signedReceiverPreview(requestCode) {
  const config = JSON.parse(snapReceiverConfig);
  const path = "/api/partner/v1/connection-requests/preview";
  const bodyText = JSON.stringify({ requestCode });
  const body = new TextEncoder().encode(bodyText);
  const timestamp = new Date().toISOString();
  const nonce = randomBytes(24).toString("base64url");
  const response = await networkFetch(`${config.baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Threadline-Credential": config.credentialId,
      "X-Threadline-Timestamp": timestamp,
      "X-Threadline-Nonce": nonce,
      "X-Threadline-Signature": buildPartnerSignature("POST", path, timestamp, nonce, body, config.hmacKey),
    },
    body: bodyText,
  });
  return { status: response.status, body: await response.json().catch(() => ({ code: "unreadable" })) };
}

// Family-initiated connection using the actual hosted source Worker.
const patientA = await createMonitorPatient(`D3B QA Alpha ${runId}`);
const fixtureA = await createSnapFixture(`D3B QA Alpha ${runId}`.slice(0, 40));
const invitationA = await familyApi(fixtureA, "/api/thread/invitations", "POST", {
  receiverSystem: "monitor", selectionMode: "all_eligible", syncMode: "automatic", includeDocuments: false, onwardMonitor: false,
});
record("family invitation created", invitationA.status === 201 && /^[A-Za-z0-9_-]{43}$/.test(invitationA.body.invitationToken), { status: invitationA.status });

const replayNonce = randomBytes(24).toString("base64url");
const replayFirst = await signedSource("/api/partner/v1/invitations/preview", { invitationToken: invitationA.body.invitationToken }, { nonce: replayNonce });
const replaySecond = await signedSource("/api/partner/v1/invitations/preview", { invitationToken: invitationA.body.invitationToken }, { nonce: replayNonce });
record("hosted nonce replay rejected", replayFirst.status === 200 && replaySecond.status === 409, { first: replayFirst.status, second: replaySecond.status });
const wrongSignature = await signedSource("/api/partner/v1/invitations/preview", { invitationToken: invitationA.body.invitationToken }, { keyOverride: randomBytes(32).toString("base64url") });
record("hosted wrong signature rejected", wrongSignature.status === 401, { status: wrongSignature.status });

const previewA = await previewInvitation(invitationA.body.invitationToken);
record("Monitor previewed hosted SNAP-5 invitation", previewA.status === 200 && previewA.body.invitation?.sourceSystem === "snap5", { status: previewA.status, source: previewA.body.invitation?.sourceSystem });
const mismatchA = await establish(patientA, invitationA.body.invitationToken, null, "material");
record("material identity mismatch blocked", mismatchA.status === 400, { status: mismatchA.status, code: mismatchA.body.code });
const establishedA = await establish(patientA, invitationA.body.invitationToken);
record("family-initiated connection established", [201, 207].includes(establishedA.status) && establishedA.body.code === "established" && typeof establishedA.body.connectionId === "string", { status: establishedA.status, code: establishedA.body.code, connectionRef: typeof establishedA.body.connectionId === "string" ? sha256(establishedA.body.connectionId).slice(0, 16) : null });
const connectionA = establishedA.body.connectionId;
const replayEstablish = await establish(patientA, invitationA.body.invitationToken);
record("connection establishment is idempotent", [201, 207].includes(replayEstablish.status) && replayEstablish.body.connectionId === connectionA, { status: replayEstablish.status });

let itemsA = await received(patientA);
record("initial response-only measurement imported", itemsA.length === 1 && itemsA[0].origin_system === "snap5" && itemsA[0].instrument_key === "snap5-provisional", { count: itemsA.length, clinicalStatus: itemsA[0]?.clinical_status });
const firstSnapshot = itemsA[0].item_snapshot;
record("restricted content remains excluded", firstSnapshot?.payload?.scoring?.available === false && !firstSnapshot?.payload?.scores && !firstSnapshot?.itemWording && firstSnapshot?.exportPermissionsApplied?.every((item) => item.responses === true && item.scores === false && item.itemWording === false && item.originalReports === false), { scoringAvailable: firstSnapshot?.payload?.scoring?.available });
const duplicateOne = await sync(connectionA); const duplicateTwo = await sync(connectionA);
itemsA = await received(patientA);
record("repeated sync prevents duplicates", duplicateOne.body.failed === 0 && duplicateTwo.body.failed === 0 && itemsA.length === 1, { count: itemsA.length });

await addTeacherAssignment(fixtureA, 1);
const teacherSync = await sync(connectionA);
itemsA = await received(patientA);
record("automatic subsequent sync preserves informants", teacherSync.body.failed === 0 && itemsA.length === 2 && new Set(itemsA.map((item) => item.item_snapshot?.payload?.informant?.role)).size === 2, { count: itemsA.length, informants: itemsA.map((item) => item.item_snapshot?.payload?.informant?.role).sort() });

const approveEach = await familyApi(fixtureA, `/api/thread/connections/${connectionA}/grant`, "POST", { selectionMode: "all_eligible", syncMode: "approve_each" });
record("approve-each mode selected", approveEach.status === 200 && approveEach.body.grantVersion === 2, { status: approveEach.status, version: approveEach.body.grantVersion });
await addTeacherAssignment(fixtureA, 2);
await sync(connectionA);
let threadState = await familyApi(fixtureA, "/api/thread", "GET");
record("approve-each item remains pending", threadState.status === 200 && threadState.body.pendingItems.length === 1 && (await received(patientA)).length === 2, { pending: threadState.body.pendingItems.length });
const pendingId = threadState.body.pendingItems[0].id;
const approved = await familyApi(fixtureA, `/api/thread/items/${pendingId}/decision`, "POST", { approve: true });
await sync(connectionA);
record("approved transfer synchronises", approved.status === 200 && (await received(patientA)).length === 3, { sourceStatus: approved.body.status });

const narrowed = await familyApi(fixtureA, `/api/thread/connections/${connectionA}/grant`, "POST", { selectionMode: "selected", syncMode: "automatic" });
await sync(connectionA);
await addTeacherAssignment(fixtureA, 3);
await sync(connectionA);
record("grant narrowing prevents new transfer", narrowed.body.changeKind === "narrowing" && (await received(patientA)).length === 3, { version: narrowed.body.grantVersion });
const expanded = await familyApi(fixtureA, `/api/thread/connections/${connectionA}/grant`, "POST", { selectionMode: "all_eligible", syncMode: "automatic" });
await sync(connectionA);
record("grant expansion releases eligible history", expanded.body.changeKind === "expansion" && (await received(patientA)).length === 4, { version: expanded.body.grantVersion });

await addTeacherAssignment(fixtureA, 4);
const badConfigs = JSON.parse(monitorSourceConfig).map((entry, index) => index === 0 ? { ...entry, hmacKey: randomBytes(32).toString("base64url") } : entry);
const failedSync = await sync(connectionA, { ...monitorEnv, THREAD_SOURCE_CONFIG_JSON: JSON.stringify(badConfigs) });
const beforeRecovery = (await received(patientA)).length;
const recoveredSync = await sync(connectionA);
record("failed sync retries and recovers", failedSync.body.failed > 0 && beforeRecovery === 4 && recoveredSync.body.failed === 0 && (await received(patientA)).length === 5, { failed: failedSync.body.failed, recovered: recoveredSync.body.committed });

threadState = await familyApi(fixtureA, "/api/thread", "GET");
const shared = threadState.body.sharedItems.find((item) => item.itemKey.includes(":teacher"));
assert.ok(shared, "a shared teacher item is available for withdrawal");
const withdrawal = await familyApi(fixtureA, `/api/thread/connections/${connectionA}/withdraw`, "POST", { itemKey: shared.itemKey, itemVersion: shared.itemVersion, reason: "Synthetic D3B withdrawal acceptance" });
await sync(connectionA);
itemsA = await received(patientA);
record("record withdrawal propagates with provenance retained", withdrawal.status === 200 && itemsA.some((item) => item.item_key === shared.itemKey && item.current_status === "withdrawn"), { itemKeyHash: sha256(shared.itemKey).slice(0, 16) });

const scopeDenied = await signedSource(`/api/partner/v1/connections/${connectionA}/items/${encodeURIComponent(shared.itemKey)}/versions/1/content`);
record("ungranted document-content scope rejected", scopeDenied.status === 403, { status: scopeDenied.status });
const anonymousSync = await sync(connectionA, monitorEnv, "invalid");
record("unauthorised Monitor sync rejected", anonymousSync.status === 401, { status: anonymousSync.status });

const disconnected = await familyApi(fixtureA, `/api/thread/connections/${connectionA}/revoke`, "POST", { reason: "Synthetic D3B disconnection acceptance" });
await sync(connectionA);
record("source disconnection propagates", disconnected.status === 200 && (await connection(patientA, connectionA)).status === "disconnected", { receiverStatus: (await connection(patientA, connectionA)).status });

const reconnectInvitation = await familyApi(fixtureA, "/api/thread/invitations", "POST", {
  receiverSystem: "monitor", selectionMode: "all_eligible", syncMode: "automatic", includeDocuments: false, onwardMonitor: false,
});
const reconnected = await establish(patientA, reconnectInvitation.body.invitationToken);
record("disconnected family can reconnect", [201, 207].includes(reconnected.status) && reconnected.body.connectionId !== connectionA, { status: reconnected.status });
const reconnectId = reconnected.body.connectionId;

const authorityWithdrawal = await snapWrite("PATCH", `registry_assignments?id=eq.${fixtureA.assignmentId}`, { withdrawn_at: new Date().toISOString() });
record("source authority withdrawal is recorded", authorityWithdrawal.length === 1 && Boolean(authorityWithdrawal[0].withdrawn_at), { updatedRows: authorityWithdrawal.length });
const authorityFeedResponse = await signedSource(`/api/partner/v1/connections/${reconnectId}/changes?after=0&limit=100`);
const authorityFeed = await authorityFeedResponse.json();
record("source publishes authority suspension", authorityFeedResponse.status === 200 && authorityFeed.events?.some((event) => event.type === "connection.suspended"), { status: authorityFeedResponse.status, eventTypes: authorityFeed.events?.map((event) => event.type) ?? [] });
const authoritySync = await sync(reconnectId);
const suspendedConnection = await connection(patientA, reconnectId);
const reconnectItemsAfterAuthorityWithdrawal = (await received(patientA)).filter((item) => item.connection_id === reconnectId);
record("authority withdrawal suspends receiving connection", suspendedConnection.status === "suspended_authority", { receiverStatus: suspendedConnection.status, withdrawnItemCount: reconnectItemsAfterAuthorityWithdrawal.length, syncFailed: authoritySync.body.failed });

// Clinician-initiated request, redeemed concurrently by the family in SNAP-5.
const patientB = await createMonitorPatient(`D3B QA Beta ${runId}`);
const fixtureB = await createSnapFixture(`D3B QA Beta ${runId}`.slice(0, 40));
const requestCode = randomBytes(32).toString("base64url");
const requestId = await monitorRpc(clinicianToken, "create_thread_connection_request", { p_patient_id: patientB, p_source_system: "snap5", p_suggested_categories: ["historical_measurement"], p_request_code_sha256: sha256(requestCode) });
const directRequestPreview = await signedReceiverPreview(requestCode);
record("hosted Monitor exposes the clinician request to the authorised SNAP-5 receiver", directRequestPreview.status === 200 && directRequestPreview.body.code === "ok", { status: directRequestPreview.status, code: directRequestPreview.body.code });
const redemptionBody = { requestCode, syncMode: "automatic" };
const [redeemLeft, redeemRight] = await Promise.all([
  familyApi(fixtureB, "/api/thread/requests/redeem", "POST", redemptionBody),
  familyApi(fixtureB, "/api/thread/requests/redeem", "POST", redemptionBody),
]);
record("concurrent clinician-request redemption is idempotent", redeemLeft.status === 201 && redeemRight.status === 201 && redeemLeft.body.invitationToken === redeemRight.body.invitationToken, {
  left: { status: redeemLeft.status, code: redeemLeft.body.code },
  right: { status: redeemRight.status, code: redeemRight.body.code },
});
const establishedB = await establish(patientB, redeemLeft.body.invitationToken, requestId);
record("clinician request completes only after family authorisation", [201, 207].includes(establishedB.status) && (await received(patientB)).length === 1, { status: establishedB.status });
const requestRows = await monitorRows(clinicianToken, `thread_connection_requests?id=eq.${requestId}&select=status,resolved_at`);
record("Monitor request is fulfilled auditably", requestRows[0]?.status === "fulfilled" && Boolean(requestRows[0]?.resolved_at), { status: requestRows[0]?.status });

const correctionCapability = await snapRpc("thread_correction_capability", {});
record("unsupported correction boundary is explicit", correctionCapability.supported === false, { mechanism: correctionCapability.mechanism });
const transferredPermissions = (await received(patientB)).flatMap((item) => item.export_permissions_applied ?? []);
record("transferred provisional items retain narrow export permission", transferredPermissions.length > 0 && transferredPermissions.every((permission) => permission.responses === true && permission.itemWording === false && permission.scores === false && permission.scoreDetail === false && permission.originalReports === false && permission.registerVersion === "goal-d3b-private-synthetic-1"), { count: transferredPermissions.length });

const firstReceivedB = (await received(patientB))[0];
let baselineRejected = false;
try {
  await monitorRpc(clinicianToken, "confirm_imported_series_compatibility", {
    p_received_item_id: firstReceivedB.id, p_definition_hash: firstReceivedB.item_snapshot?.payload?.instrument?.definitionHash,
    p_scoring_key: "unapproved", p_scoring_version: "unapproved", p_subscale_keys: [], p_respondent: "parent",
  });
} catch { baselineRejected = true; }
record("provisional unscored evidence cannot be confirmed as compatible baseline", baselineRejected, { baselineStatus: firstReceivedB.baseline_status });

const artifact = {
  schema: "threadline.monitor.goal-d3b.live-acceptance.v1",
  generatedAt: new Date().toISOString(),
  runId,
  dataClassification: "synthetic dedicated QA records only",
  applications: { monitor: "actual local Worker code with hosted Monitor services", snap5: "actual hosted Worker and hosted SNAP-5 services" },
  records: {
    patientCount: 2,
    patientRefs: [patientA, patientB].map((id) => sha256(id).slice(0, 16)),
    connectionRefs: [connectionA, reconnectId, establishedB.body.connectionId].map((id) => sha256(id).slice(0, 16)),
  },
  summary: { total: results.length, passed: results.filter((item) => item.ok).length, failed: results.filter((item) => !item.ok).length },
  results,
  limitations: [
    "Monitor UI routes were exercised through the actual local Worker implementation because the established hosted demonstration password is not retrievable from Cloudflare.",
    "No Navigator path was activated.",
    "No item wording, score, report, real document or external communication was transferred.",
    "Compatible longitudinal score and treatment baseline confirmation remain blocked because the provisional registry definitions have no approved scoring methodology.",
  ],
};
const output = join(root, "output", "goal-d3b");
await mkdir(output, { recursive: true });
await writeFile(join(output, "live-acceptance.json"), JSON.stringify(artifact, null, 2) + "\n");
console.log(JSON.stringify(artifact, null, 2));
