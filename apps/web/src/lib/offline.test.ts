import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sw = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");

describe("PV-01 the offline shell caches only the shell and static assets", () => {
  it("never caches an API response", () => {
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    // The API guard returns before any cache read or write.
    const guard = sw.indexOf('url.pathname.startsWith("/api/")');
    const put = sw.indexOf("cache.put");
    expect(guard).toBeGreaterThan(-1);
    expect(put).toBeGreaterThan(guard);
  });

  it("caches only a GET from the same origin", () => {
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain("url.origin !== self.location.origin");
  });

  it("drops an old shell when a new build id deploys (P5-08)", () => {
    expect(sw).toContain("keyrig-shell-__KEYRIG_BUILD_ID__");
    expect(sw).toContain("names.filter((name) => name !== CACHE)");
    expect(sw).toContain("self.skipWaiting()");
    expect(sw).toContain("self.clients.claim()");
  });

  it("does not intercept or cache another same-origin path (P5-08)", () => {
    expect(sw).toContain("CACHEABLE_PREFIXES");
    const guard = sw.indexOf("if (!isCacheable(url.pathname))");
    const put = sw.indexOf("caches.match(request)");
    expect(guard).toBeGreaterThan(-1);
    expect(put).toBeGreaterThan(guard);
  });

  it("serves the shell when a navigation request is offline", () => {
    expect(sw).toContain('caches.match("/index.html")');
  });
});
