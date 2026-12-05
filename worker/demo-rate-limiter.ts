export class DemoRateLimiter {
  constructor(private readonly state: any) {}
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const now = Date.now();
    const record = (await this.state.storage.get("attempts")) as { failures: number; windowStartedAt: number; blockedUntil: number } | undefined;
    const current = !record || now - record.windowStartedAt >= 15 * 60 * 1000
      ? { failures: 0, windowStartedAt: now, blockedUntil: 0 }
      : record;
    if (current.blockedUntil > now) return limited(current.blockedUntil, now);

    const outcome = await request.text();
    if (outcome === "valid") {
      await this.state.storage.put("attempts", { failures: 0, windowStartedAt: now, blockedUntil: 0 });
      return new Response(null, { status: 204 });
    }
    if (outcome !== "failed") return new Response(null, { status: 400 });

    current.failures += 1;
    if (current.failures >= 7) current.blockedUntil = now + 15 * 60 * 1000;
    await this.state.storage.put("attempts", current);
    if (current.blockedUntil > now) return limited(current.blockedUntil, now);
    return new Response(null, { status: 204 });
  }
}

function limited(blockedUntil: number, now: number) {
  return new Response(null, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((blockedUntil - now) / 1000))) } });
}
