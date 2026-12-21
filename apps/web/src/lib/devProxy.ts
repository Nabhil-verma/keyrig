/**
 * PV-02: local dev sends FreeLLMAPI calls through the Vite dev proxy.
 *
 * The manifest uses the direct address `http://127.0.0.1:3001/v1`. In local
 * dev, the browser calls `/v1` on the Vite origin instead. Vite sends `/v1` to
 * FreeLLMAPI on port 3001, so the browser does not check FreeLLMAPI CORS.
 * A production build keeps the direct address.
 */

/** Must match the FreeLLMAPI `baseUrl` in packages/providers/src/manifests/builtins.ts. */
export const FREELLMAPI_DEFAULT_BASE_URL = "http://127.0.0.1:3001/v1";
export const DEV_PROXY_BASE_URL = "/v1";

export function devProxyBaseUrl(providerId: string, baseUrl: string | undefined, dev: boolean): string | undefined {
  if (!dev || providerId !== "freellmapi") {
    return baseUrl;
  }
  if (baseUrl === undefined || baseUrl === FREELLMAPI_DEFAULT_BASE_URL || baseUrl === DEV_PROXY_BASE_URL) {
    return DEV_PROXY_BASE_URL;
  }
  return baseUrl;
}
