import { canonicalJson, sha256Hex } from "./evidence-package";

export interface PartnerCredential {
  credentialId: string;
  partnerId: string;
  secret: string;
  scopes: string[];
  status: "active" | "revoked";
  validFrom: string;
  expiresAt: string;
  requestsPerMinute: number;
}

export interface PartnerRequestDescriptor {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  idempotencyKey: string;
  requiredScope: string;
  body: unknown;
}

export interface SignedPartnerRequest extends PartnerRequestDescriptor {
  credentialId: string;
  signature: string;
}

export class PartnerRequestError extends Error {
  constructor(public readonly code: "unknown_credential" | "revoked_credential" | "expired_credential" | "invalid_timestamp" | "insufficient_scope" | "invalid_signature" | "replay_detected" | "rate_limited", message: string) {
    super(message);
  }
}

export async function signPartnerRequest(credential: PartnerCredential, request: PartnerRequestDescriptor): Promise<SignedPartnerRequest> {
  return { ...request, credentialId: credential.credentialId, signature: await hmacHex(credential.secret, await canonicalPartnerRequest(request)) };
}

export class PartnerRequestGuard {
  private readonly usedNonces = new Map<string, number>();
  private readonly recentRequests = new Map<string, number[]>();

  constructor(private readonly credentials: Map<string, PartnerCredential>, private readonly maximumClockSkewMs = 5 * 60 * 1000) {}

  revoke(credentialId: string) {
    const credential = this.credentials.get(credentialId);
    if (credential) this.credentials.set(credentialId, { ...credential, status: "revoked" });
  }

  async verify(request: SignedPartnerRequest, now = new Date()): Promise<{ partnerId: string; credentialId: string; idempotencyKey: string; bodyHash: string }> {
    const credential = this.credentials.get(request.credentialId);
    if (!credential) throw new PartnerRequestError("unknown_credential", "Partner credential is not recognised.");
    if (credential.status !== "active") throw new PartnerRequestError("revoked_credential", "Partner credential has been revoked.");
    const nowMs = now.getTime();
    if (nowMs < new Date(credential.validFrom).getTime() || nowMs >= new Date(credential.expiresAt).getTime()) {
      throw new PartnerRequestError("expired_credential", "Partner credential is outside its valid lifecycle.");
    }
    const requestTime = new Date(request.timestamp).getTime();
    if (!Number.isFinite(requestTime) || Math.abs(nowMs - requestTime) > this.maximumClockSkewMs) {
      throw new PartnerRequestError("invalid_timestamp", "Partner request timestamp is outside the accepted window.");
    }
    if (!credential.scopes.includes(request.requiredScope)) throw new PartnerRequestError("insufficient_scope", "Partner credential does not include the required contract scope.");
    const expected = await hmacHex(credential.secret, await canonicalPartnerRequest(request));
    if (!constantTimeEqual(expected, request.signature)) throw new PartnerRequestError("invalid_signature", "Partner request signature is invalid.");
    this.prune(nowMs);
    const nonceKey = `${credential.credentialId}:${request.nonce}`;
    if (this.usedNonces.has(nonceKey)) throw new PartnerRequestError("replay_detected", "Partner request nonce has already been used.");
    const requests = this.recentRequests.get(credential.credentialId) ?? [];
    if (requests.length >= credential.requestsPerMinute) throw new PartnerRequestError("rate_limited", "Partner request rate limit has been reached.");
    this.usedNonces.set(nonceKey, nowMs);
    this.recentRequests.set(credential.credentialId, [...requests, nowMs]);
    return { partnerId: credential.partnerId, credentialId: credential.credentialId, idempotencyKey: request.idempotencyKey, bodyHash: await sha256Hex(request.body) };
  }

  private prune(nowMs: number) {
    const cutoff = nowMs - 60_000;
    for (const [key, usedAt] of this.usedNonces) if (usedAt < nowMs - this.maximumClockSkewMs) this.usedNonces.delete(key);
    for (const [key, requests] of this.recentRequests) this.recentRequests.set(key, requests.filter((value) => value >= cutoff));
  }
}

async function canonicalPartnerRequest(request: PartnerRequestDescriptor) {
  const bodyHash = await sha256Hex(request.body);
  return [request.method.toUpperCase(), request.path, request.timestamp, request.nonce, request.idempotencyKey, request.requiredScope, bodyHash].join("\n");
}

async function hmacHex(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export function stablePartnerBody(value: unknown) {
  return canonicalJson(value);
}
