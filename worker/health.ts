export interface RuntimeHealthInput {
  demoAccessEnabled?: string;
  demoPassword?: string;
  demoSessionSecret?: string;
  demoAccessVersion?: string;
  demoSessionHours?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export function buildRuntimeHealth(input: RuntimeHealthInput) {
  const sessionHours = Number(input.demoSessionHours);
  const checks = {
    privateGate: input.demoAccessEnabled === "true" && Boolean(input.demoPassword) && Boolean(input.demoSessionSecret) && Boolean(input.demoAccessVersion),
    sessionPolicy: Number.isInteger(sessionHours) && sessionHours >= 1 && sessionHours <= 168,
    databaseConfiguration: Boolean(input.supabaseUrl?.startsWith("https://") && input.supabaseAnonKey),
    externalDelivery: false,
    dataMode: "synthetic-only" as const,
  };
  const status = checks.privateGate && checks.sessionPolicy && checks.databaseConfiguration ? "ok" : "degraded";
  return { status, service: "threadline-monitor", checks };
}

export async function buildPublicRuntimeHealth(input: RuntimeHealthInput, fetcher: typeof fetch = fetch) {
  const runtime = buildRuntimeHealth(input);
  let databaseReachable = false;
  if (runtime.status === "ok" && input.supabaseUrl && input.supabaseAnonKey) {
    try {
      const response = await fetcher(`${input.supabaseUrl}/rest/v1/rpc/application_health_check`, {
        method: "POST",
        headers: { apikey: input.supabaseAnonKey, Authorization: `Bearer ${input.supabaseAnonKey}`, "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(8000),
      });
      databaseReachable = response.ok && await response.json() === true;
    } catch {
      databaseReachable = false;
    }
  }
  const status = runtime.status === "ok" && databaseReachable ? "ok" : "unavailable";
  return {
    status,
    service: "threadline-monitor",
    checks: { runtimeConfiguration: runtime.status === "ok", databaseReachable, dataMode: "synthetic-only" as const },
  };
}
