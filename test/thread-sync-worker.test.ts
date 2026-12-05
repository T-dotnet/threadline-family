import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { buildPartnerSignature, handleThreadDocumentDownload, handleThreadManualSync, handleThreadReceiverPartnerApi, isThreadReceiverPartnerApi, runThreadSync, validateSyntheticDocumentBytes, verifyPartnerSignature } from "../worker/thread-sync";

const secret = Buffer.alloc(32, 7).toString("base64url");

describe("Thread sync worker controls", () => {
  it("identifies only the versioned receiver partner route", () => {
    expect(isThreadReceiverPartnerApi("/api/partner/v1/connection-requests/preview")).toBe(true);
    expect(isThreadReceiverPartnerApi("/api/partner/v2/connection-requests/preview")).toBe(false);
  });

  it("validates actual synthetic PDF bytes, hashes, MIME and EICAR boundaries", () => {
    const bytes = new TextEncoder().encode("%PDF-1.7\nSynthetic Threadline document\n%%EOF");
    const metadata = { mimeType: "application/pdf", byteLength: bytes.byteLength, contentSha256: createHash("sha256").update(bytes).digest("hex"), classification: "synthetic" };
    expect(validateSyntheticDocumentBytes(metadata, bytes)).toEqual({ contentSha256: metadata.contentSha256, byteLength: bytes.byteLength, scanStatus: "clean" });
    expect(() => validateSyntheticDocumentBytes({ ...metadata, contentSha256: "0".repeat(64) }, bytes)).toThrow("document_integrity_failed");
    expect(() => validateSyntheticDocumentBytes({ ...metadata, mimeType: "text/plain" }, bytes)).not.toThrow();
    const disguised = new TextEncoder().encode("plain text");
    expect(() => validateSyntheticDocumentBytes({ ...metadata, byteLength: disguised.byteLength, contentSha256: createHash("sha256").update(disguised).digest("hex") }, disguised)).toThrow("document_mime_mismatch");
    const eicar = new TextEncoder().encode("%PDF-X5O!P%@AP EICAR-STANDARD-ANTIVIRUS-TEST-FILE");
    expect(() => validateSyntheticDocumentBytes({ ...metadata, byteLength: eicar.byteLength, contentSha256: createHash("sha256").update(eicar).digest("hex") }, eicar)).toThrow("document_scan_rejected");
  });

  it("downloads only an RLS-authorised private object whose bytes match recorded provenance", async () => {
    const documentId = "55555555-5555-4555-8555-555555555555";
    const bytes = new TextEncoder().encode("%PDF-1.7\nSynthetic approved artifact\n%%EOF");
    const sha = createHash("sha256").update(bytes).digest("hex");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/rpc/get_received_thread_document")) {
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer synthetic-user");
        return Response.json([{ original_filename: "Synthetic report.pdf", mime_type: "application/pdf", byte_length: bytes.byteLength, content_sha256: sha, storage_bucket: "threadline-received-documents", storage_path: "connection/document/hash", status: "available" }]);
      }
      if (url.pathname.includes("/storage/v1/object/threadline-received-documents/")) {
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer service");
        return new Response(bytes);
      }
      return Response.json({ code: "unexpected" }, { status: 500 });
    });
    const env = { SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
    const denied = await handleThreadDocumentDownload(new Request(`https://monitor.example/api/thread/documents/${documentId}`), env, documentId);
    expect(denied.status).toBe(401);
    const response = await handleThreadDocumentDownload(new Request(`https://monitor.example/api/thread/documents/${documentId}`, { headers: { Authorization: "Bearer synthetic-user" } }), env, documentId);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Disposition")).toContain("Synthetic%20report.pdf");
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual(Array.from(bytes));
    fetchMock.mockRestore();
  });

  it("authenticates and previews a hashed Monitor request without the private browser gate", async () => {
    const credentialId = "44444444-4444-4444-8444-444444444444"; const requestCode = "a".repeat(43); const path = "/api/partner/v1/connection-requests/preview"; const bodyText = JSON.stringify({ requestCode }); const body = new TextEncoder().encode(bodyText); const timestamp = new Date().toISOString(); const nonce = "synthetic_nonce_1234567890";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const headers = new Headers(init?.headers);
      expect(headers.get("apikey")).toBe(`sb_secret_${"x".repeat(32)}`);
      expect(headers.get("Authorization")).toBeNull();
      if (url.pathname.endsWith("/rpc/record_thread_partner_nonce")) return Response.json(true);
      if (url.pathname.endsWith("/rpc/preview_thread_connection_request")) return Response.json({ code: "ok", connectionRequestId: "11111111-1111-4111-8111-111111111111", sourceSystem: "snap5", receiverSystem: "monitor" });
      return Response.json({ code: "unexpected" }, { status: 500 });
    });
    const response = await handleThreadReceiverPartnerApi(new Request(`https://monitor.example${path}`, { method: "POST", headers: { "X-Threadline-Credential": credentialId, "X-Threadline-Timestamp": timestamp, "X-Threadline-Nonce": nonce, "X-Threadline-Signature": buildPartnerSignature("POST", path, timestamp, nonce, body, secret) }, body: bodyText }), { THREAD_SOURCE_CONFIG_JSON: JSON.stringify([{ sourceSystem: "snap5", baseUrl: "https://snap5.example", credentialId, hmacKey: secret }]), SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_SERVICE_ROLE_KEY: `sb_secret_${"x".repeat(32)}` });
    expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ code: "ok", sourceSystem: "snap5" }); fetchMock.mockRestore();
  });
  it("signs and verifies a canonical request without exposing content", () => {
    const body = new TextEncoder().encode('{"synthetic":true}');
    const timestamp = "2026-11-27T00:00:00.000Z";
    const nonce = "synthetic_nonce_1234567890";
    const signature = buildPartnerSignature("POST", "/api/partner/v1/connections/connection-id/acks", timestamp, nonce, body, secret);
    expect(verifyPartnerSignature({ method: "POST", pathAndQuery: "/api/partner/v1/connections/connection-id/acks", timestamp, nonce, bodyBytes: body, supplied: signature, secret, now: new Date(timestamp) })).toBe(true);
    expect(verifyPartnerSignature({ method: "POST", pathAndQuery: "/api/partner/v1/connections/connection-id/acks", timestamp, nonce, bodyBytes: new TextEncoder().encode("changed"), supplied: signature, secret, now: new Date(timestamp) })).toBe(false);
  });

  it("rejects stale signatures", () => {
    const timestamp = "2026-11-27T00:00:00.000Z";
    const nonce = "synthetic_nonce_1234567890";
    const body = new Uint8Array();
    const supplied = buildPartnerSignature("GET", "/api/partner/v1/connections/id/changes", timestamp, nonce, body, secret);
    expect(verifyPartnerSignature({ method: "GET", pathAndQuery: "/api/partner/v1/connections/id/changes", timestamp, nonce, bodyBytes: body, supplied, secret, now: new Date("2026-11-27T00:06:00.000Z") })).toBe(false);
  });

  it("keeps synchronisation disabled until independent credentials are configured", async () => {
    expect(await runThreadSync({ THREAD_SYNC_ENABLED: "false" })).toEqual({ connections: 0, events: 0, committed: 0, failed: 0, disabled: true });
    const response = await handleThreadManualSync(new Request("https://monitor.example/api/thread/sync", { method: "POST" }), { THREAD_SYNC_ENABLED: "false" });
    expect(response.status).toBe(503);
  });

  it("requires application authentication for manual sync", async () => {
    const response = await handleThreadManualSync(new Request("https://monitor.example/api/thread/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ connectionId: "11111111-1111-4111-8111-111111111111" }) }), {
      THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: "[]", SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
    });
    expect(response.status).toBe(401);
  });

  it("applies RLS before invoking service-role processing", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json([]));
    const response = await handleThreadManualSync(new Request("https://monitor.example/api/thread/sync", { method: "POST", headers: { Authorization: "Bearer synthetic-user", "Content-Type": "application/json" }, body: JSON.stringify({ connectionId: "11111111-1111-4111-8111-111111111111" }) }), {
      THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: "[]", SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
    });
    expect(response.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockRestore();
  });

  it("reconciles a stale cursor from the source manifest", async () => {
    const connectionId = "11111111-1111-4111-8111-111111111111";
    const eventId = "22222222-2222-4222-8222-222222222222";
    const calls: string[] = [];
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input)); calls.push(url.pathname + url.search);
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.active") return Response.json([{ id: connectionId, source_system: "snap5", feed_cursor: 3, status: "active", last_successful_sync_at: "2026-10-01T00:00:00.000Z" }]);
      if (url.pathname.endsWith("/changes")) return Response.json({ events: [] });
      if (url.pathname.endsWith("/manifest")) return Response.json({ items: [{ seq: 4, eventId, itemKey: "screening:synthetic:parent", currentVersion: 1, contract: "measurement-exchange/1.1", contentSha256: "a".repeat(64) }] });
      if (url.pathname.endsWith("/rpc/enqueue_thread_event")) { const body = JSON.parse(String(init?.body)); expect(body.p_event.eventId).toBe(eventId); return Response.json("33333333-3333-4333-8333-333333333333"); }
      if (url.pathname.endsWith("/rpc/lease_thread_inbox")) return Response.json([]);
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.disconnected") return Response.json([]);
      if (url.pathname.endsWith("/rpc/mark_thread_connection_stale")) return Response.json(0);
      return Response.json({ code: "unexpected" }, { status: 500 });
    });
    const result = await runThreadSync({ THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: JSON.stringify([{ sourceSystem: "snap5", baseUrl: "https://snap5.example", credentialId: "44444444-4444-4444-8444-444444444444", hmacKey: secret }]), SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" });
    expect(result.events).toBe(1);
    expect(calls.some((value) => value.endsWith("/manifest"))).toBe(true);
    fetchMock.mockRestore();
  });

  it("dispatches source authority suspension as a control event", async () => {
    const connectionId = "11111111-1111-4111-8111-111111111111";
    const eventId = "22222222-2222-4222-8222-222222222222";
    let committedControl = false;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.active") return Response.json([{ id: connectionId, source_system: "snap5", feed_cursor: 0, status: "active", last_successful_sync_at: null }]);
      if (url.pathname.endsWith("/changes")) return Response.json({ events: [{ seq: 1, eventId, connectionId, type: "connection.suspended", control: { reason: "Synthetic authority withdrawal" } }] });
      if (url.pathname.endsWith("/rpc/enqueue_thread_event")) return Response.json("33333333-3333-4333-8333-333333333333");
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.disconnected") return Response.json([]);
      if (url.pathname.endsWith("/rpc/lease_thread_inbox")) return Response.json([{ id: "33333333-3333-4333-8333-333333333333", connection_id: connectionId, event_id: eventId, seq: 1, event_type: "connection.suspended", item_key: null, item_version: null }]);
      if (url.pathname.endsWith("/rpc/commit_thread_control_event")) { committedControl = JSON.parse(String(init?.body)).p_inbox_id === "33333333-3333-4333-8333-333333333333"; return Response.json(null); }
      if (url.pathname.endsWith(`/connections/${connectionId}/acks`)) return Response.json({ code: "ok" });
      if (url.pathname.endsWith("/rpc/mark_thread_connection_stale")) return Response.json(0);
      return Response.json({ code: "unexpected" }, { status: 500 });
    });
    const result = await runThreadSync({ THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: JSON.stringify([{ sourceSystem: "snap5", baseUrl: "https://snap5.example", credentialId: "44444444-4444-4444-8444-444444444444", hmacKey: secret }]), SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" });
    expect(result).toMatchObject({ events: 1, committed: 1, failed: 0 });
    expect(committedControl).toBe(true);
    fetchMock.mockRestore();
  });

  it("delivers pending local disconnection to the source", async () => {
    const connectionId = "11111111-1111-4111-8111-111111111111";
    let recorded = false;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.active") return Response.json([]);
      if (url.pathname.endsWith("/rpc/lease_thread_inbox")) return Response.json([]);
      if (url.pathname.endsWith("/product_connections") && url.searchParams.get("status") === "eq.disconnected") return Response.json([{ id: connectionId, source_system: "snap5", feed_cursor: 0, status: "disconnected", remote_revoke_status: "pending" }]);
      if (url.pathname.endsWith(`/connections/${connectionId}/revoke`)) return Response.json({ code: "ok" });
      if (url.pathname.endsWith("/rpc/record_thread_remote_revoke")) { recorded = JSON.parse(String(init?.body)).p_accepted; return Response.json(null); }
      if (url.pathname.endsWith("/rpc/mark_thread_connection_stale")) return Response.json(0);
      return Response.json({ code: "unexpected" }, { status: 500 });
    });
    await runThreadSync({ THREAD_SYNC_ENABLED: "true", THREAD_SOURCE_CONFIG_JSON: JSON.stringify([{ sourceSystem: "snap5", baseUrl: "https://snap5.example", credentialId: "44444444-4444-4444-8444-444444444444", hmacKey: secret }]), SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" });
    expect(recorded).toBe(true);
    fetchMock.mockRestore();
  });
});
