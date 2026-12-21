import { describe, expect, it } from "vitest";
import { DEV_PROXY_BASE_URL, FREELLMAPI_DEFAULT_BASE_URL, devProxyBaseUrl } from "./devProxy";

describe("PV-02 local dev proxy for FreeLLMAPI", () => {
  it("sends the default FreeLLMAPI address through the Vite origin in dev", () => {
    expect(devProxyBaseUrl("freellmapi", FREELLMAPI_DEFAULT_BASE_URL, true)).toBe(DEV_PROXY_BASE_URL);
    expect(devProxyBaseUrl("freellmapi", undefined, true)).toBe(DEV_PROXY_BASE_URL);
    expect(devProxyBaseUrl("freellmapi", DEV_PROXY_BASE_URL, true)).toBe(DEV_PROXY_BASE_URL);
  });

  it("keeps a custom FreeLLMAPI base URL in dev", () => {
    const custom = "http://127.0.0.1:4000/v1";
    expect(devProxyBaseUrl("freellmapi", custom, true)).toBe(custom);
  });

  it("keeps the direct address outside dev", () => {
    expect(devProxyBaseUrl("freellmapi", FREELLMAPI_DEFAULT_BASE_URL, false)).toBe(
      FREELLMAPI_DEFAULT_BASE_URL,
    );
  });

  it("does not change another provider", () => {
    const openai = "https://api.openai.com/v1";
    expect(devProxyBaseUrl("openai", openai, true)).toBe(openai);
  });
});
