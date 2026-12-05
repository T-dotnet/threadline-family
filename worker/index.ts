import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { passwordPage } from "./demo-page";
import { handleCommunicationDispatch, handleCommunicationProcess, handleDeliveryContactVerification, runScheduledCommunications, type CommunicationEnv } from "./communications";
import { handleGrowthRecord, type GrowthEnv } from "./growth";
import { buildPublicRuntimeHealth } from "./health";
import { runAvailabilityCheck, type AvailabilityEnv } from "./availability";
import { handleThreadConnectionEstablish, handleThreadDocumentDownload, handleThreadInvitationPreview, handleThreadManualSync, handleThreadReceiverPartnerApi, isThreadReceiverPartnerApi, runThreadSync, type ThreadSyncEnv } from "./thread-sync";
import { handleNavigatorImport, type NavigatorImportEnv } from "./navigator-import";
export { DemoRateLimiter } from "./demo-rate-limiter";

interface Env extends CommunicationEnv, GrowthEnv, ThreadSyncEnv, AvailabilityEnv, NavigatorImportEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DEMO_RATE_LIMITER: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } };
  DEMO_ACCESS_ENABLED?: string; DEMO_PASSWORD?: string; DEMO_SESSION_SECRET?: string;
  DEMO_ACCESS_VERSION?: string; DEMO_SESSION_HOURS?: string;
  VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string;
}
const cookieName = "threadline_monitor_demo";
const cookieFlags = "Path=/; HttpOnly; Secure; SameSite=Lax";

function text(body: string, status: number) { return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } }); }
function cookieValue(request: Request, name: string): string | undefined {
  return (request.headers.get("Cookie") ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}
function gateToken(secret: Buffer): string {
  const payload = `${Math.floor(Date.now() / 1000) + 600}.${randomBytes(18).toString("base64url")}`;
  return `${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`;
}
function validGateToken(value: string, secret: Buffer): boolean {
  const match = value.match(/^(\d{10})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;
  const [, expiry, nonce, signature] = match;
  const expiryNumber = Number(expiry); const now = Math.floor(Date.now() / 1000);
  if (expiryNumber <= now || expiryNumber > now + 600) return false;
  const expected = createHmac("sha256", secret).update(`${expiry}.${nonce}`).digest();
  const supplied = Buffer.from(signature, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
function gatePage(next: string, secret: Buffer, status = 200, message = ""): Response {
  return passwordPage(next, gateToken(secret), status, message);
}
function keyFrom(value?: string): Buffer | null {
  if (!value || !/^[A-Za-z0-9_-]{43,}$/.test(value)) return null;
  const result = Buffer.from(value, "base64url"); return result.length >= 32 ? result : null;
}
function safeNext(value: string, origin: string): string {
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x1f]/.test(value)) return "/";
  const parsed = new URL(value, origin); return parsed.origin === origin && !parsed.pathname.startsWith("/__demo") ? parsed.pathname + parsed.search : "/";
}
function hasSession(request: Request, secret: Buffer, version: string): boolean {
  const value = cookieValue(request, cookieName);
  const match = value?.match(/^(\d+)\.([\w-]+)\.([a-f0-9]{64})$/); if (!match) return false;
  const [, expiry, sessionVersion, signature] = match; if (sessionVersion !== version || Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  const expected = createHmac("sha256", secret).update(`${expiry}.${sessionVersion}`).digest(); return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}
async function route(request: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/robots.txt") return text("User-agent: *\nDisallow: /\n", 200);
  if (url.pathname.startsWith("/logo/") || url.pathname.startsWith("/icons/")) return env.ASSETS.fetch(request);
  if (isThreadReceiverPartnerApi(url.pathname)) return handleThreadReceiverPartnerApi(request, env);
  if (url.pathname === "/api/health" && request.method === "GET") {
    const health = await buildPublicRuntimeHealth({ demoAccessEnabled: env.DEMO_ACCESS_ENABLED, demoPassword: env.DEMO_PASSWORD, demoSessionSecret: env.DEMO_SESSION_SECRET, demoAccessVersion: env.DEMO_ACCESS_VERSION, demoSessionHours: env.DEMO_SESSION_HOURS, supabaseUrl: env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY });
    return Response.json(health, { status: health.status === "ok" ? 200 : 503 });
  }
  if (env.DEMO_ACCESS_ENABLED !== "true") return text("This private demonstrator is closed", 503);
  const secret = keyFrom(env.DEMO_SESSION_SECRET); const version = env.DEMO_ACCESS_VERSION ?? ""; const hours = Number(env.DEMO_SESSION_HOURS);
  if (!secret || !env.DEMO_PASSWORD || !/^[\w-]+$/.test(version) || !Number.isInteger(hours) || hours < 1 || hours > 168) return text("Private demonstrator unavailable", 503);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) { url.protocol = "https:"; return Response.redirect(url, 308); }
  if (url.pathname === "/__demo/logout") return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${cookieName}=; ${cookieFlags}; Max-Age=0` } });
  if (url.pathname === "/__demo/login") {
    const origin = request.headers.get("Origin");
    if (request.method !== "POST" || (origin !== null && origin !== "null" && origin !== url.origin)) return text("Forbidden", 403);
    const form = await request.formData(); const next = safeNext(String(form.get("next") ?? "/"), url.origin);
    if (!validGateToken(String(form.get("csrf") ?? ""), secret)) return text("Forbidden", 403);
    const supplied = createHash("sha256").update(String(form.get("password") ?? "")).digest(); const expected = createHash("sha256").update(env.DEMO_PASSWORD).digest();
    const valid = timingSafeEqual(supplied, expected); const ip = request.headers.get("CF-Connecting-IP") ?? "";
    if (!["localhost", "127.0.0.1"].includes(url.hostname) && !isIP(ip)) return text("Private demonstrator unavailable", 503);
    const bucket = createHash("sha256").update(ip || "local").digest("hex"); const limiter = env.DEMO_RATE_LIMITER.get(env.DEMO_RATE_LIMITER.idFromName(bucket));
    const limited = await limiter.fetch(new Request("https://limiter.internal/attempt", { method: "POST", body: valid ? "valid" : "failed" }));
    if (limited.status === 429) return gatePage(next, secret, 429, "Too many attempts. Please wait before trying again.");
    if (!valid) return gatePage(next, secret, 401, "That password did not match.");
    const maxAge = hours * 3600; const payload = `${Math.floor(Date.now() / 1000) + maxAge}.${version}`; const signature = createHmac("sha256", secret).update(payload).digest("hex");
    return new Response(null, { status: 303, headers: { Location: next, "Set-Cookie": `${cookieName}=${payload}.${signature}; ${cookieFlags}; Max-Age=${maxAge}` } });
  }
  if (!hasSession(request, secret, version)) {
    const navigate = request.method === "GET" && ((request.headers.get("Accept") ?? "").includes("text/html") || request.headers.get("Sec-Fetch-Mode") === "navigate");
    return navigate ? gatePage(safeNext(url.pathname + url.search, url.origin), secret) : text("Unauthorized", 401);
  }
  if (url.pathname === "/api/communications/process") return handleCommunicationProcess(request, env);
  if (url.pathname === "/api/communications/dispatch") return handleCommunicationDispatch(request, env);
  if (url.pathname === "/api/communications/contacts/verify") return handleDeliveryContactVerification(request, env);
  if (url.pathname === "/api/clinical/growth") return handleGrowthRecord(request, env);
  if (url.pathname === "/api/thread/sync") return handleThreadManualSync(request, env);
  if (url.pathname === "/api/thread/invitations/preview") return handleThreadInvitationPreview(request, env);
  if (url.pathname === "/api/thread/connections") return handleThreadConnectionEstablish(request, env);
  if (url.pathname.startsWith("/api/navigator-import/")) return handleNavigatorImport(request, env, url.pathname);
  const threadDocument = url.pathname.match(/^\/api\/thread\/documents\/([0-9a-f-]{36})$/i);
  if (threadDocument) return handleThreadDocumentDownload(request, env, threadDocument[1]);
  if (url.pathname.startsWith("/api/")) return Response.json({ code: "not_found" }, { status: 404 });
  if (url.pathname.startsWith("/__demo")) return text("Not found", 404);
  return env.ASSETS.fetch(request);
}
export default { async fetch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url); let response: Response;
  try { response = await route(request, env, new URL(url)); } catch { response = text("Private demonstrator unavailable", 503); }
  const headers = new Headers(response.headers); headers.set("Cache-Control", "private, no-store"); headers.set("X-Robots-Tag", "noindex, nofollow"); headers.set("X-Frame-Options", "DENY"); headers.set("X-Content-Type-Options", "nosniff"); headers.set("Referrer-Policy", "no-referrer"); headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()"); headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"); if (url.protocol === "https:") headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, statusText: response.statusText, headers });
}, async scheduled(_controller: unknown, env: Env, context: { waitUntil(promise: Promise<unknown>): void }): Promise<void> {
  context.waitUntil(Promise.allSettled([runAvailabilityCheck(env), runThreadSync(env), runScheduledCommunications(env)]).then(() => undefined));
} };
