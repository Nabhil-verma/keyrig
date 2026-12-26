import type { KeyView } from "@keyrig/core";
import { getManifest, requiresApiKey, type ProviderManifest } from "@keyrig/providers";
import type { SavedRoute } from "../stores/routeStore";

export interface RestoredRoute {
  providerId: string;
  modelId: string;
  keyId: string;
  baseUrl: string;
}

/**
 * N-03: restore a saved route without a key when the provider does not need
 * one. A provider with authType "none" or "api-key-optional" keeps its saved
 * route. A provider with authType "api-key" still needs its saved key.
 */
export function resolveRestoredRoute(
  saved: SavedRoute | null,
  manifests: readonly ProviderManifest[],
  deviceKeys: readonly KeyView[],
): RestoredRoute {
  const savedManifest = saved !== null ? getManifest(manifests, saved.providerId) : undefined;
  const savedKey =
    saved !== null && savedManifest !== undefined
      ? deviceKeys.find((key) => key.id === saved.keyId && key.providerId === savedManifest.id)
      : undefined;

  if (
    saved !== null &&
    savedManifest !== undefined &&
    (savedManifest.authType !== "api-key" || savedKey !== undefined)
  ) {
    return {
      providerId: savedManifest.id,
      modelId: saved.modelId,
      keyId: savedKey?.id ?? "",
      baseUrl: savedManifest.supportsCustomBaseUrl ? saved.baseUrl : "",
    };
  }

  const first = manifests[0];
  return {
    providerId: first?.id ?? "openai",
    modelId: first?.defaultModel ?? "",
    keyId:
      first === undefined
        ? ""
        : (deviceKeys.find((key) => key.providerId === first.id)?.id ?? ""),
    baseUrl: first?.supportsCustomBaseUrl ? first.baseUrl : "",
  };
}

export { requiresApiKey };
