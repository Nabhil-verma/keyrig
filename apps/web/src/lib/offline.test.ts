import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const sw = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");

interface FetchEvent {
  request: { method: string; url: string; mode: string };
  respondWith: (value: Promise<unknown>) => void;
}

type FetchHandler = (event: FetchEvent) => void;

/** Run sw.js with a small fake Cache Storage and fetch. */
function runServiceWorker(): { handlers: Map<string, FetchHandler>; puts: string[] } {
  const handlers = new Map<string, FetchHandler>();
  const puts: string[] = [];
  const cache = {
    async addAll(): Promise<void> {},
    async put(key: string): Promise<void> {
      puts.push(key);
    },
  };
  const caches = {
    async open(): Promise<typeof cache> {
      return cache;
    },
    async match(): Promise<undefined> {
      return undefined;
    },
    async keys(): Promise<string[]> {
      return [];
    },
    async delete(): Promise<boolean> {
      return true;
    },
  };
  const self = {
    location: { origin: "https://keyrig.test" },
    addEventListener(type: string, handler: FetchHandler): void {
      handlers.set(type, handler);
    },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
  };
  const response = { ok: true, type: "basic", clone: () => ({ ok: true }) };
  runInNewContext(sw, {
    self,
    caches,
    URL,
    fetch: async () => response,
  });
  return { handlers, puts };
}

async function navigate(pathname: string): Promise<string[]> {
  const { handlers, puts } = runServiceWorker();
  const handler = handlers.get("fetch");
  if (handler === undefined) {
    throw new Error("The service worker has no fetch handler.");
  }
  let pending: Promise<unknown> | undefined;
  handler({
    request: { method: "GET", url: `https://keyrig.test${pathname}`, mode: "navigate" },
    respondWith(value: Promise<unknown>): void {
      pending = value;
    },
  });
  await pending;
  await new Promise((resolve) => setTimeout(resolve, 0));
  return puts;
}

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

  it("does not cache a navigation to /hosted as the app shell (finding 7)", async () => {
    expect(await navigate("/hosted")).toEqual([]);
    expect(await navigate("/app")).toEqual(["/index.html"]);
  });
});
