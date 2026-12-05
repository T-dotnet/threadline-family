import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Cloudflare Pages advanced mode requires this JavaScript filename.
import gateway from "../infra/cloudflare-pages-gateway/dist/_worker.js";

describe("Cloudflare Pages gateway", () => {
  it("passes the original request to the existing Monitor Worker service", async () => {
    const request = new Request("https://monitor.threadline.com.au/patients?view=story", {
      headers: {
        Accept: "text/html",
        Cookie: "threadline_monitor_demo=synthetic-test-cookie",
      },
    });
    const response = new Response("Monitor", {
      status: 401,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
    const fetch = vi.fn().mockResolvedValue(response);

    const result = await gateway.fetch(request, { MONITOR_WORKER: { fetch } });

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(request);
    expect(result).toBe(response);
    expect(result.status).toBe(401);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect(result.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });
});
