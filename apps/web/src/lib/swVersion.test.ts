import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SW_BUILD_PLACEHOLDER, stampServiceWorker } from "./swVersion";

describe("P5-08 a new build gets a new service worker cache name", () => {
  const source = 'const CACHE = "keyrig-shell-__KEYRIG_BUILD_ID__";';

  it("stamps the same placeholder with each build id", () => {
    const first = stampServiceWorker(source, "build-a");
    const second = stampServiceWorker(source, "build-b");
    expect(first).toBe('const CACHE = "keyrig-shell-build-a";');
    expect(second).toBe('const CACHE = "keyrig-shell-build-b";');
    expect(first).not.toContain(SW_BUILD_PLACEHOLDER);
    expect(first).not.toBe(second);
  });

  it("uses a fallback id for an empty build id", () => {
    expect(stampServiceWorker(source, "  ")).toBe('const CACHE = "keyrig-shell-dev";');
  });

  it("keeps the placeholder in the source service worker", () => {
    const sw = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    expect(sw).toContain(`keyrig-shell-${SW_BUILD_PLACEHOLDER}`);
  });
});
