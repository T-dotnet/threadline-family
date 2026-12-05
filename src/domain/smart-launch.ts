import { z } from "zod";

export const smartConfigurationSchema = z.object({
  authorization_endpoint: z.string().url(),
  token_endpoint: z.string().url(),
  revocation_endpoint: z.string().url().optional(),
  capabilities: z.array(z.string()),
  code_challenge_methods_supported: z.array(z.string()),
  grant_types_supported: z.array(z.string()).optional(),
  scopes_supported: z.array(z.string()).optional(),
});

export interface SmartLaunchSession {
  id: string;
  issuer: string;
  launch: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
  requestedScopes: string[];
  expectedPatientId: string | null;
  status: "pending" | "authorised" | "revoked" | "failed";
  createdAt: string;
  expiresAt: string;
}

const allowedScopes = new Set([
  "launch", "launch/patient", "openid", "fhirUser", "online_access",
  "patient/Patient.rs", "patient/Questionnaire.rs", "patient/QuestionnaireResponse.crs",
  "patient/Observation.crs", "patient/MedicationStatement.rs", "patient/Condition.rs",
  "patient/CarePlan.crs", "patient/DiagnosticReport.rs", "patient/DocumentReference.crs",
  "patient/Provenance.crs", "patient/Consent.rs",
]);

export function parseSmartConfiguration(input: unknown) {
  const parsed = smartConfigurationSchema.parse(input);
  for (const endpoint of [parsed.authorization_endpoint, parsed.token_endpoint, parsed.revocation_endpoint].filter(Boolean) as string[]) {
    if (new URL(endpoint).protocol !== "https:") throw new Error("SMART endpoints must use HTTPS.");
  }
  if (!parsed.code_challenge_methods_supported.includes("S256")) throw new Error("SMART server does not advertise required S256 PKCE support.");
  if (parsed.grant_types_supported && !parsed.grant_types_supported.includes("authorization_code")) throw new Error("SMART server does not advertise the authorization code grant.");
  return parsed;
}

export async function createSmartLaunchSession(input: {
  issuer: string;
  launch: string;
  requestedScopes: string[];
  expectedPatientId?: string | null;
  now?: Date;
}) {
  const issuer = new URL(input.issuer);
  if (issuer.protocol !== "https:") throw new Error("SMART issuer must use HTTPS.");
  if (!input.launch.trim()) throw new Error("SMART launch context is required.");
  if (!input.requestedScopes.length || input.requestedScopes.some((scope) => !allowedScopes.has(scope))) throw new Error("SMART request includes an unsupported or excessive scope.");
  const codeVerifier = randomBase64Url(64);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const now = input.now ?? new Date();
  return {
    id: crypto.randomUUID(), issuer: issuer.toString().replace(/\/$/, ""), launch: input.launch,
    state: randomBase64Url(32), nonce: randomBase64Url(32), codeVerifier, codeChallenge,
    requestedScopes: [...new Set(input.requestedScopes)], expectedPatientId: input.expectedPatientId ?? null,
    status: "pending", createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 10 * 60_000).toISOString(),
  } satisfies SmartLaunchSession;
}

export function buildSmartAuthorizationUrl(input: { session: SmartLaunchSession; configuration: z.infer<typeof smartConfigurationSchema>; clientId: string; redirectUri: string }) {
  const configuration = parseSmartConfiguration(input.configuration);
  if (input.session.status !== "pending" || new Date(input.session.expiresAt).getTime() <= Date.now()) throw new Error("SMART launch session is not active.");
  const redirect = new URL(input.redirectUri);
  if (redirect.protocol !== "https:" && redirect.hostname !== "127.0.0.1" && redirect.hostname !== "localhost") throw new Error("SMART redirect URI must use HTTPS outside local testing.");
  const url = new URL(configuration.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", redirect.toString());
  url.searchParams.set("scope", input.session.requestedScopes.join(" "));
  url.searchParams.set("state", input.session.state);
  url.searchParams.set("aud", input.session.issuer);
  url.searchParams.set("launch", input.session.launch);
  url.searchParams.set("code_challenge", input.session.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("nonce", input.session.nonce);
  return url;
}

export function validateSmartCallback(input: { session: SmartLaunchSession; state?: string | null; code?: string | null; error?: string | null; now?: Date }) {
  if (input.session.status !== "pending") throw new Error("SMART launch session is no longer pending.");
  if ((input.now ?? new Date()).getTime() >= new Date(input.session.expiresAt).getTime()) throw new Error("SMART launch session has expired.");
  if (input.error) throw new Error(`SMART authorization failed: ${input.error}`);
  if (!input.state || input.state !== input.session.state) throw new Error("SMART callback state does not match the launch session.");
  if (!input.code) throw new Error("SMART callback does not contain an authorization code.");
  return { code: input.code, codeVerifier: input.session.codeVerifier };
}

export function validateSmartTokenContext(input: { session: SmartLaunchSession; token: unknown }) {
  const token = z.object({ token_type: z.string(), expires_in: z.number().int().positive(), scope: z.string(), patient: z.string().min(1).optional(), access_token: z.string().min(1) }).parse(input.token);
  if (token.token_type.toLowerCase() !== "bearer") throw new Error("SMART token type is not Bearer.");
  const granted = new Set(token.scope.split(/\s+/).filter(Boolean));
  for (const scope of granted) if (!input.session.requestedScopes.includes(scope)) throw new Error("SMART token granted a scope that was not requested.");
  if (input.session.expectedPatientId && token.patient !== input.session.expectedPatientId) throw new Error("SMART patient context does not match the selected Monitor patient.");
  return { patientId: token.patient ?? null, grantedScopes: [...granted], expiresIn: token.expires_in };
}

export function closeSmartLaunchSession(session: SmartLaunchSession, status: "authorised" | "revoked" | "failed"): SmartLaunchSession {
  if (session.status === "revoked") return session;
  return { ...session, status };
}

async function sha256Base64Url(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64Url(new Uint8Array(digest));
}

function randomBase64Url(length: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return bytesToBase64Url(bytes);
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const value of bytes) binary += String.fromCharCode(value);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
