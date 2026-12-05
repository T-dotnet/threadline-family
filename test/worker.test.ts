import { describe, expect, it } from "vitest";
import worker from "../worker/index";
import { DemoRateLimiter } from "../worker/demo-rate-limiter";

const env = {
  ASSETS: { fetch: async () => new Response("asset") },
  DEMO_RATE_LIMITER: {
    idFromName: (name: string) => name,
    get: () => ({ fetch: async () => new Response(null, { status: 200 }) }),
  },
  DEMO_ACCESS_ENABLED: "true",
  DEMO_PASSWORD: "unit-test-password",
  DEMO_SESSION_SECRET: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  DEMO_ACCESS_VERSION: "test",
  DEMO_SESSION_HOURS: "1",
};

describe("private demonstration gate", () => {
  it("serves only shared public brand assets before the private gate", async () => {
    const brand = await worker.fetch(new Request("https://monitor.example/logo/threadline-logo.svg"), env as never);
    const application = await worker.fetch(new Request("https://monitor.example/assets/application.js"), env as never);
    expect(await brand.text()).toBe("asset");
    expect(application.status).toBe(401);
  });

  it("accepts a browser form submission with a signed gate token when Origin is omitted", async () => {
    const gate = await worker.fetch(new Request("https://monitor.example/", {
      headers: { Accept: "text/html" },
    }), env as never);
    const csrf = (await gate.text()).match(/name="csrf" value="([^"]+)"/)?.[1];
    expect(csrf).toBeTruthy();
    const response = await worker.fetch(new Request("https://monitor.example/__demo/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "CF-Connecting-IP": "203.0.113.10",
      },
      body: new URLSearchParams({ password: env.DEMO_PASSWORD, next: "/", csrf: csrf ?? "" }),
    }), env as never);

    expect(response.status).toBe(303);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("accepts the privacy-preserving null Origin used with the strict referrer policy", async () => {
    const gate = await worker.fetch(new Request("https://monitor.example/", {
      headers: { Accept: "text/html" },
    }), env as never);
    const csrf = (await gate.text()).match(/name="csrf" value="([^"]+)"/)?.[1] ?? "";
    const response = await worker.fetch(new Request("https://monitor.example/__demo/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "null",
        "CF-Connecting-IP": "203.0.113.12",
      },
      body: new URLSearchParams({ password: env.DEMO_PASSWORD, next: "/", csrf }),
    }), env as never);

    expect(response.status).toBe(303);
  });

  it("rejects a form submission without a valid signed gate token", async () => {
    const response = await worker.fetch(new Request("https://monitor.example/__demo/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "CF-Connecting-IP": "203.0.113.11",
      },
      body: new URLSearchParams({ password: env.DEMO_PASSWORD, next: "/", csrf: "invalid" }),
    }), env as never);

    expect(response.status).toBe(403);
  });
});

describe("private gate rate limiter", () => {
  it("persists a block across object instances and does not permit a valid attempt during the block", async () => {
    let value: { failures: number; windowStartedAt: number; blockedUntil: number } | undefined;
    const storage = { get: async () => value, put: async (_key: string, next: typeof value) => { value = next; } };
    const limiter = new DemoRateLimiter({ storage });
    expect((await limiter.fetch(new Request("https://limiter.internal/attempt"))).status).toBe(405);
    for (let attempt = 0; attempt < 6; attempt += 1) expect((await limiter.fetch(new Request("https://limiter.internal/attempt", { method: "POST", body: "failed" }))).status).toBe(204);
    const limited = await limiter.fetch(new Request("https://limiter.internal/attempt", { method: "POST", body: "failed" }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    const replacementInstance = new DemoRateLimiter({ storage });
    expect((await replacementInstance.fetch(new Request("https://limiter.internal/attempt", { method: "POST", body: "valid" }))).status).toBe(429);
    expect(value?.failures).toBe(7);
  });

  it("rejects unknown outcomes without changing the durable counter", async () => {
    let value: { failures: number; windowStartedAt: number; blockedUntil: number } | undefined;
    const limiter = new DemoRateLimiter({ storage: { get: async () => value, put: async (_key: string, next: typeof value) => { value = next; } } });
    expect((await limiter.fetch(new Request("https://limiter.internal/attempt", { method: "POST", body: "unknown" }))).status).toBe(400);
    expect(value).toBeUndefined();
  });
});
