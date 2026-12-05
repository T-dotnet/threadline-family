import { buildRuntimeHealth } from "./health";

export interface AvailabilityEnv {
  DEMO_ACCESS_ENABLED?: string;
  DEMO_PASSWORD?: string;
  DEMO_SESSION_SECRET?: string;
  DEMO_ACCESS_VERSION?: string;
  DEMO_SESSION_HOURS?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export async function runAvailabilityCheck(env: AvailabilityEnv, fetcher: typeof fetch = fetch) {
  const databaseUrl = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const runtime = buildRuntimeHealth({
    demoAccessEnabled: env.DEMO_ACCESS_ENABLED,
    demoPassword: env.DEMO_PASSWORD,
    demoSessionSecret: env.DEMO_SESSION_SECRET,
    demoAccessVersion: env.DEMO_ACCESS_VERSION,
    demoSessionHours: env.DEMO_SESSION_HOURS,
    supabaseUrl: databaseUrl,
    supabaseAnonKey: anonKey,
  });
  if (!databaseUrl || !anonKey || !serviceKey) return { status: "not_configured" as const, recorded: false };

  let databaseHealthy = false;
  try {
    const response = await fetcher(`${databaseUrl}/rest/v1/`, { headers: { apikey: anonKey }, signal: AbortSignal.timeout(8000) });
    databaseHealthy = response.ok;
  } catch {
    databaseHealthy = false;
  }

  const results: Array<{ component: string; status: string; reason: string; recorded: boolean }> = [];
  for (const check of [
    { component: "database", healthy: databaseHealthy, reason: databaseHealthy ? "database_reachable" : "database_unreachable" },
    { component: "application", healthy: runtime.status === "ok" && databaseHealthy, reason: runtime.status === "ok" && databaseHealthy ? "runtime_healthy" : "runtime_or_database_unavailable" },
  ]) {
    try {
      const response = await fetcher(`${databaseUrl}/rest/v1/rpc/record_scheduled_availability`, {
        method: "POST",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_component: check.component, p_status: check.healthy ? "healthy" : "unavailable", p_safe_reason: check.reason }),
      });
      results.push({ component: check.component, status: check.healthy ? "healthy" : "unavailable", reason: check.reason, recorded: response.ok });
    } catch {
      results.push({ component: check.component, status: check.healthy ? "healthy" : "unavailable", reason: check.reason, recorded: false });
    }
  }
  return { status: databaseHealthy && runtime.status === "ok" ? "healthy" as const : "unavailable" as const, recorded: results.every((item) => item.recorded), results };
}
