import { useCallback, useEffect, useMemo, useState } from "react";
import type { KeyView, RoleId, SignedInAccount } from "@keyrig/core";
import { POOL_PROVIDER_ID, can, loadProviderModels } from "@keyrig/core";
import {
  baseUrlForAccount,
  checkBaseUrl,
  findModel,
  getManifest,
  loadCatalog,
  modelsForProvider,
  type Catalog,
  type CatalogSource,
  type ProviderManifest,
} from "@keyrig/providers";
import type { StorageLike } from "@keyrig/shared";
import { readRoute, writeRoute } from "../../stores/routeStore";
import { safeError } from "../../lib/chatTurnHelpers";
import { devProxyBaseUrl } from "../../lib/devProxy";

interface UseChatRouteOptions {
  storage: StorageLike;
  username: string | null;
  session: SignedInAccount | null;
  keys: KeyView[];
  role: RoleId | null;
  manifests: readonly ProviderManifest[];
  rememberRoute: boolean;
}

/** A stable empty list keeps the model fetch still when there is no key pool (PV-11). */
const EMPTY_POOL_MODELS: string[] = [];

/** The provider route of the workspace: provider, model, key and base URL. */
export function useChatRoute(options: UseChatRouteOptions) {
  const { storage, username, session, keys, role, manifests, rememberRoute } = options;

  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogSource, setCatalogSource] = useState<CatalogSource | null>(null);
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [providerId, setProviderId] = useState("openai");
  const [modelId, setModelId] = useState("gpt-5.4");
  const [keyId, setKeyId] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [providerModels, setProviderModels] = useState<string[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelsNonce, setModelsNonce] = useState(0);

  const manifest = (getManifest(manifests, providerId) ?? manifests[0]) as ProviderManifest;
  const needsKey = manifest.authType !== "none";
  const models = useMemo(() => (catalog ? modelsForProvider(catalog, providerId) : []), [catalog, providerId]);
  const catalogModel = useMemo(
    () => (catalog ? findModel(catalog, providerId, modelId) : undefined),
    [catalog, providerId, modelId],
  );
  const pricing = catalogModel?.pricing;
  const providerKeys = keys.filter((key) => key.providerId === providerId);
  const selectedKey = keys.find((key) => key.id === keyId && key.providerId === providerId);
  const isSuperKey = providerId === POOL_PROVIDER_ID;
  const accountBaseUrl = baseUrlForAccount(manifest, selectedKey?.projectId);

  /** The super key lists its members' catalog models and the "auto" route. */
  const poolModels = useMemo(() => {
    if (!isSuperKey) {
      return EMPTY_POOL_MODELS;
    }
    const ids = new Set<string>(["auto"]);
    const allowedModels = selectedKey?.pool?.permissions.modelIds ?? [];
    const allowedProviders = selectedKey?.pool?.permissions.providerIds ?? [];
    const add = (model: string): void => {
      if (allowedModels.length === 0 || allowedModels.includes(model)) {
        ids.add(model);
      }
    };
    for (const member of selectedKey?.pool?.members ?? []) {
      if (allowedProviders.length > 0 && !allowedProviders.includes(member.providerId)) {
        continue;
      }
      const memberManifest = manifests.find((item) => item.id === member.providerId);
      if (memberManifest === undefined) {
        continue;
      }
      if (member.models !== "all") {
        for (const model of member.models) {
          add(model);
        }
        continue;
      }
      if (memberManifest.defaultModel.trim().length > 0) {
        add(memberManifest.defaultModel);
      }
      if (catalog !== null) {
        for (const model of modelsForProvider(catalog, member.providerId)) {
          add(model.id);
        }
      }
    }
    return [...ids].sort((left, right) =>
      left === "auto" ? -1 : right === "auto" ? 1 : left.localeCompare(right),
    );
  }, [catalog, isSuperKey, manifests, selectedKey?.pool]);

  const rawBaseUrl =
    manifest.supportsCustomBaseUrl && baseUrl.trim().length > 0 ? baseUrl.trim() : accountBaseUrl;
  const effectiveBaseUrl = devProxyBaseUrl(providerId, rawBaseUrl, import.meta.env.DEV);
  const baseUrlCheck =
    manifest.supportsCustomBaseUrl && baseUrl.trim().length > 0 && effectiveBaseUrl !== undefined
      ? checkBaseUrl(effectiveBaseUrl)
      : null;
  const customBaseBlocked = baseUrlCheck !== null && !baseUrlCheck.allowed;

  const applyManifest = useCallback((next: ProviderManifest | undefined): void => {
    setModelId(next?.defaultModel ?? "");
    setBaseUrl(next?.supportsCustomBaseUrl ? next.baseUrl : "");
    setProviderModels([]);
    setModelsError(null);
  }, []);

  useEffect(() => {
    let active = true;
    void loadCatalog({ storage }).then((result) => {
      if (!active) {
        return;
      }
      setCatalog(result.catalog);
      setCatalogSource(result.source);
      setCatalogWarning(result.warning ?? null);
    });
    return () => {
      active = false;
    };
  }, [storage]);

  /** The selected key follows the provider. */
  useEffect(() => {
    const available = keys.filter((key) => key.providerId === providerId);
    if (!available.some((key) => key.id === keyId)) {
      setKeyId(available[0]?.id ?? "");
    }
  }, [keys, providerId, keyId]);

  /** A disabled plugin moves the route to the first enabled pack. */
  useEffect(() => {
    if (manifests.some((item) => item.id === providerId)) {
      return;
    }
    const first = manifests[0];
    if (first === undefined) {
      return;
    }
    setProviderId(first.id);
    applyManifest(first);
  }, [manifests, providerId, applyManifest]);

  /** PV-11: ask the provider for its model names after a short pause. */
  useEffect(() => {
    if (isSuperKey) {
      setProviderModels(poolModels);
      setModelsBusy(false);
      setModelsError(poolModels.length <= 1 ? "Add a member key to list its models." : null);
      return;
    }
    const canList = session !== null && can(role, "route.manage") && manifest.abilities.modelList;
    const hasAccountId = (selectedKey?.projectId?.trim().length ?? 0) > 0;
    const hasKey =
      manifest.authType !== "api-key" ||
      (providerKeys.length > 0 && (manifest.accountIdBaseUrl === undefined || hasAccountId));
    if (!canList || !hasKey) {
      setProviderModels([]);
      setModelsBusy(false);
      setModelsError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setProviderModels([]);
    setModelsBusy(true);
    setModelsError(null);

    const timer = setTimeout(() => {
      if (session === null) {
        return;
      }
      void loadProviderModels({
        vault: session.vault,
        manifest,
        ...(keyId.length > 0 ? { keyId } : {}),
        ...(effectiveBaseUrl !== undefined ? { baseUrl: effectiveBaseUrl } : {}),
        signal: controller.signal,
      })
        .then((result) => {
          if (!active) {
            return;
          }
          setProviderModels(result.models);
          setModelsError(
            result.models.length === 0 ? "The provider sent no model names. Type the model name." : null,
          );
        })
        .catch((caught: unknown) => {
          if (!active) {
            return;
          }
          setProviderModels([]);
          setModelsError(safeError(caught).message);
        })
        .finally(() => {
          if (active) {
            setModelsBusy(false);
          }
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [session, manifest, keyId, selectedKey?.projectId, effectiveBaseUrl, providerKeys.length, role, modelsNonce, isSuperKey, poolModels]);

  /** Keep the route for this account. The write is best effort. */
  useEffect(() => {
    if (username === null || !rememberRoute) {
      return;
    }
    writeRoute(storage, username, { providerId, modelId, keyId, baseUrl });
  }, [storage, username, providerId, modelId, keyId, baseUrl, rememberRoute]);

  /** Open an account on its saved route, or on the first provider. */
  const restoreRoute = (name: string, deviceKeys: KeyView[]): void => {
    const saved = readRoute(storage, name);
    const savedManifest = saved ? getManifest(manifests, saved.providerId) : undefined;
    const savedKey =
      saved !== null && savedManifest !== undefined
        ? deviceKeys.find((key) => key.id === saved.keyId && key.providerId === savedManifest.id)
        : undefined;
    const first = manifests[0];

    setProviderModels([]);
    setModelsError(null);
    if (saved !== null && savedManifest !== undefined && savedKey !== undefined) {
      setProviderId(savedManifest.id);
      setModelId(saved.modelId);
      setKeyId(savedKey.id);
      setBaseUrl(savedManifest.supportsCustomBaseUrl ? saved.baseUrl : "");
      return;
    }

    setProviderId(first?.id ?? "openai");
    setModelId(first?.defaultModel ?? "");
    setKeyId(deviceKeys.find((key) => key.providerId === first?.id)?.id ?? "");
    setBaseUrl(first?.supportsCustomBaseUrl ? first.baseUrl : "");
  };

  const changeProvider = (next: string): void => {
    setProviderId(next);
    setKeyId(keys.find((key) => key.providerId === next)?.id ?? "");
    applyManifest(getManifest(manifests, next));
  };

  /** PV-11: read the model list again with the selected key. */
  const reloadModels = (): void => {
    setModelsNonce((value) => value + 1);
  };

  return {
    catalog,
    catalogSource,
    catalogWarning,
    providerId,
    modelId,
    setModelId,
    keyId,
    setKeyId,
    baseUrl,
    setBaseUrl,
    manifest,
    needsKey,
    models,
    catalogModel,
    pricing,
    providerKeys,
    selectedKey,
    isSuperKey,
    poolModels,
    providerModels,
    modelsBusy,
    modelsError,
    baseUrlCheck,
    customBaseBlocked,
    effectiveBaseUrl,
    restoreRoute,
    changeProvider,
    reloadModels,
  };
}
