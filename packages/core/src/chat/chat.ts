import { KeyrigError, createId } from "@keyrig/shared";
import {
  BUILTIN_MANIFESTS,
  baseUrlForAccount,
  estimateCost,
  runChat,
  type ChatMessage,
  type ChatResult,
  type CostEstimate,
  type Pricing,
  type ProviderManifest,
  type StopReason,
  type StreamHandlers,
  type ToolSpec,
  type Usage,
} from "@keyrig/providers";
import { withSystemPrompt } from "../agent/prompts";
import type { RoleId } from "../identity/rbac";
import {
  POOL_PROVIDER_ID,
  isPoolFailover,
  isSuperKeyConfig,
  markPoolCooldown,
  normalizeSuperKeyConfig,
  messagesHaveImage,
  poolCooldownKey,
  poolCooldownRemaining,
  poolMemberModel,
  poolRoleAllowed,
  sortPoolCandidates,
  type PoolCandidate,
} from "../keys/superKey";
import type { KeyView, KeyVault } from "../keys/vault";
import type { UsageBus, UsageEvent } from "./usage";

/**
 * One chat turn through the core.
 * - PV-09: retry an empty reply one time, and never after a tool ran.
 * - CO-01 and CO-04: attach the estimated cost and emit one usage event.
 * - PR-02: return the key label with the result.
 */
export interface SendChatOptions {
  vault: KeyVault;
  /** Absent for a provider that needs no key, such as the hosted model. */
  keyId?: string;
  manifest: ProviderManifest;
  model: string;
  messages: readonly ChatMessage[];
  /** AS-06: the guard prompt. The core puts it first in the message list. */
  systemPrompt?: string;
  /** AS-01: the tools that the model can ask for. */
  tools?: readonly ToolSpec[];
  pricing?: Pricing;
  bus?: UsageBus;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  signal?: AbortSignal;
  handlers?: StreamHandlers;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  now?: () => number;
  /** PV-08: a turn that already ran a tool is not safe to retry. */
  toolRan?: boolean;
  /** The provider manifests that a super key can route to. */
  manifests?: readonly ProviderManifest[];
  /** The role of the person who sends the turn. */
  role?: RoleId;
  /** The daily counts of this super key. */
  poolUsage?: { costUsd: number; requests: number; pricingKnown?: boolean; unavailable?: boolean };
  /** The catalog price of a member model. */
  pricingFor?: (providerId: string, model: string) => Pricing | undefined;
  /** The catalog model ids of a member provider. Empty means unknown. */
  modelIdsForProvider?: (providerId: string) => readonly string[];
  /** Internal: the super key that started this member call. */
  poolId?: string;
  poolLabel?: string;
}

export interface ChatOutcome {
  result: ChatResult;
  cost: CostEstimate;
  /** null when the provider needs no key. */
  key: KeyView | null;
  usageEvent: UsageEvent;
  cacheState: "hit" | "none";
  /** The provider that answered. A super key reports the member. */
  providerId: string;
  poolId?: string;
  poolLabel?: string;
}

function isEmptyReply(result: ChatResult): boolean {
  // BUG-02: a reply that asks for a tool is a complete reply, not an empty one.
  // A retry would run the tool again.
  return (
    result.text.trim().length === 0 &&
    (result.toolCalls?.length ?? 0) === 0 &&
    !result.aborted &&
    result.stopReason === "complete"
  );
}

/** CO-04: sum the usage of every attempt that the provider charged. */
function addUsage(left: Usage, right: Usage): Usage {
  const cachedTokens = (left.cachedTokens ?? 0) + (right.cachedTokens ?? 0);
  const cacheWriteTokens = (left.cacheWriteTokens ?? 0) + (right.cacheWriteTokens ?? 0);
  const reasoningTokens = (left.reasoningTokens ?? 0) + (right.reasoningTokens ?? 0);
  return {
    inputTokens: left.inputTokens + right.inputTokens,
    outputTokens: left.outputTokens + right.outputTokens,
    ...(cachedTokens > 0 ? { cachedTokens } : {}),
    ...(cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
    ...(reasoningTokens > 0 ? { reasoningTokens } : {}),
  };
}

export async function sendChat(options: SendChatOptions): Promise<ChatOutcome> {
  const { vault, manifest, model } = options;
  const keyId = options.keyId ?? "";

  // A super key has no secret and no provider address. The pool router reads
  // its members from the same vault and calls this function for each member.
  if (manifest.id === POOL_PROVIDER_ID) {
    return sendPoolChat(options);
  }

  const keyNotFound = (): KeyrigError =>
    KeyrigError.fromCategory("auth", {
      code: "key_not_found",
      message: "keyrig cannot find this key. Add the key again.",
    });

  const readKey = (): { key: KeyView | null; secret: string } => {
    if (keyId.length === 0) {
      if (manifest.authType === "api-key") {
        throw KeyrigError.fromCategory("auth", {
          code: "key_required",
          message: "This provider needs a key. Add one first.",
          action: "check_key",
        });
      }
      return { key: null, secret: "" };
    }
    const key = vault.getKeyView(keyId) ?? null;
    const secret = key ? (vault.getSecret(keyId) ?? "") : "";
    if (!key || secret.length === 0) {
      throw keyNotFound();
    }
    if (key.providerId !== manifest.id) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "key_provider_mismatch",
        message: "The key belongs to another provider. Choose a key for this provider.",
        action: "check_key",
      });
    }
    return { key, secret };
  };

  const { key, secret } = readKey();
  const accountBaseUrl = key === null ? undefined : baseUrlForAccount(manifest, key.projectId);
  if (
    manifest.accountIdBaseUrl !== undefined &&
    options.baseUrl === undefined &&
    accountBaseUrl === undefined
  ) {
    throw KeyrigError.fromCategory("invalid_request", {
      code: "account_id_required",
      message: `Add the ${manifest.accountIdLabel ?? "account id"} to this key.`,
      action: "check_key",
    });
  }
  const requestBaseUrl = options.baseUrl ?? accountBaseUrl;

  // AS-06: the guard prompt goes first, so text inside the turn cannot replace it.
  const messages =
    options.systemPrompt === undefined
      ? options.messages
      : withSystemPrompt(options.messages, options.systemPrompt);

  let totalUsage: Usage | null = null;
  let attemptUsage: Usage | null = null;
  let attemptAccounted = false;
  const startAttempt = (): void => {
    attemptUsage = null;
    attemptAccounted = false;
  };
  const accountAttempt = (): void => {
    if (!attemptAccounted && attemptUsage !== null) {
      totalUsage = totalUsage === null ? { ...attemptUsage } : addUsage(totalUsage, attemptUsage);
      attemptAccounted = true;
    }
  };
  const currentUsage = (): Usage | null => totalUsage;

  const buildUsageEvent = (
    usage: Usage,
    stopReason: StopReason,
    modelName: string,
    requestId: string | undefined,
    at: string,
  ): UsageEvent => {
    const cost = estimateCost(usage, options.pricing);
    return {
      id: createId("usage_"),
      at,
      providerId: manifest.id,
      model: modelName,
      keyId,
      keyLabel: key?.label ?? "No key",
      ...(options.poolId !== undefined ? { poolId: options.poolId } : {}),
      ...(options.poolLabel !== undefined ? { poolLabel: options.poolLabel } : {}),
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      ...(usage.cachedTokens !== undefined ? { cachedTokens: usage.cachedTokens } : {}),
      ...(usage.cacheWriteTokens !== undefined ? { cacheWriteTokens: usage.cacheWriteTokens } : {}),
      costUsd: cost.usd,
      pricingKnown: cost.pricingKnown,
      stopReason,
      ...(requestId !== undefined ? { requestId } : {}),
    };
  };

  const runOnce = async (): Promise<ChatResult> => {
    startAttempt();
    const result = await runChat({
      manifest,
      config: {
        apiKey: secret,
        ...(requestBaseUrl !== undefined ? { baseUrl: requestBaseUrl } : {}),
        ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}),
        ...(options.signal !== undefined ? { signal: options.signal } : {}),
        ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      },
      request: {
        model,
        messages,
        ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.tools !== undefined ? { tools: options.tools } : {}),
      },
      handlers: {
        ...options.handlers,
        onUsage: (usage) => {
          attemptUsage = usage;
          options.handlers?.onUsage?.(usage);
        },
      },
    });
    attemptUsage = result.usage;
    accountAttempt();
    if (result.stopReason === "filtered") {
      throw KeyrigError.fromCategory("content_filter");
    }
    return result;
  };

  let result: ChatResult;
  try {
    result = await runOnce();
    if (isEmptyReply(result) && options.toolRan !== true) {
      result = await runOnce();
      if (isEmptyReply(result)) {
        throw KeyrigError.fromCategory("empty_reply", {
          code: "empty_reply_twice",
          message: "The model sent an empty answer twice. Try another model.",
          retryable: false,
          action: "switch_model",
        });
      }
    }
  } catch (error) {
    // CO-04: a failed call that reported usage still moves the spend counters.
    accountAttempt();
    const usage = currentUsage();
    if (usage !== null) {
      const usedAt = options.now?.() ?? Date.now();
      const at = new Date(usedAt).toISOString();
      const category = error instanceof KeyrigError ? error.category : "server";
      const stopReason: StopReason =
        category === "content_filter" ? "filtered" : category === "cancelled" ? "aborted" : "partial";
      options.bus?.emit(buildUsageEvent(usage, stopReason, model, undefined, at));
    }
    throw error;
  }

  const usage = currentUsage();
  if (usage !== null) {
    result = { ...result, usage };
  }
  const cost = estimateCost(result.usage, options.pricing);
  const usedAt = options.now?.() ?? Date.now();
  const at = new Date(usedAt).toISOString();
  if (keyId.length > 0) {
    try {
      await vault.markUsed(keyId, usedAt);
    } catch {
      // A storage failure must not discard a paid answer or its cost event.
    }
  }

  const usageEvent = buildUsageEvent(
    result.usage,
    result.stopReason,
    result.model,
    result.requestId,
    at,
  );
  options.bus?.emit(usageEvent);

  return {
    result,
    cost,
    key,
    usageEvent,
    cacheState: (result.usage.cachedTokens ?? 0) > 0 ? "hit" : "none",
    providerId: manifest.id,
    ...(options.poolId !== undefined ? { poolId: options.poolId } : {}),
    ...(options.poolLabel !== undefined ? { poolLabel: options.poolLabel } : {}),
  };
}

function poolFailure(
  code: string,
  message: string,
  action: "check_settings" | "retry" = "check_settings",
): KeyrigError {
  return KeyrigError.fromCategory("invalid_request", {
    code,
    message,
    retryable: action === "retry",
    action,
  });
}

/**
 * Route one turn through the members of a super key.
 *
 * The rules run in order: the key state, the role, the daily limits, the
 * provider and model permissions, the tool and image needs, then the member
 * order. A retryable failure moves to the next member. A stream that already
 * sent text never retries, because the user already saw part of the answer.
 */
export async function sendPoolChat(options: SendChatOptions): Promise<ChatOutcome> {
  const poolId = options.keyId ?? "";
  const poolKey = poolId.length > 0 ? options.vault.getKeyView(poolId) : undefined;
  if (
    poolKey === undefined ||
    poolKey.providerId !== POOL_PROVIDER_ID ||
    !isSuperKeyConfig(poolKey.pool)
  ) {
    throw poolFailure(
      "pool_not_found",
      "keyrig cannot read this super key. Open the Super keys tab and save it again.",
    );
  }
  const config = normalizeSuperKeyConfig(poolKey.pool);
  const now = options.now?.() ?? Date.now();
  if (!config.enabled) {
    throw poolFailure("pool_disabled", "This super key is off. Turn it on in the Super keys tab.");
  }
  if (config.permissions.expiresAt !== null) {
    const expires = Date.parse(config.permissions.expiresAt);
    if (Number.isFinite(expires) && expires <= now) {
      throw poolFailure("pool_expired", "This super key has expired. Change the expiry date or make a new key.");
    }
  }
  if (!poolRoleAllowed(config, options.role)) {
    throw poolFailure(
      "pool_role_forbidden",
      "Your role cannot use this super key. Ask an owner to change its roles.",
    );
  }

  const usage = options.poolUsage ?? null;
  const hasDailyLimit =
    config.permissions.dailyCostUsd !== null || config.permissions.dailyRequests !== null;
  if (hasDailyLimit && usage?.unavailable === true) {
    throw poolFailure(
      "pool_usage_unknown",
      "keyrig cannot save the daily use of this super key. Free some browser storage, then try again.",
      "retry",
    );
  }
  if (config.permissions.dailyCostUsd !== null) {
    if (usage === null) {
      throw poolFailure(
        "pool_usage_missing",
        "keyrig cannot read the daily use of this super key, so it cannot check the limit. Free some browser storage, then try again.",
        "retry",
      );
    }
    if (usage.pricingKnown === false) {
      throw poolFailure(
        "pool_cost_unknown",
        "The cost today is unknown, so keyrig cannot check this super key limit. Use a model with a known price.",
      );
    }
    if (usage.costUsd >= config.permissions.dailyCostUsd) {
      throw poolFailure(
        "pool_cost_limit",
        "This super key reached its daily cost limit. Change the limit or wait for the next UTC day.",
      );
    }
  }
  if (config.permissions.dailyRequests !== null) {
    if (usage === null) {
      throw poolFailure(
        "pool_usage_missing",
        "keyrig cannot read the daily use of this super key, so it cannot check the limit. Free some browser storage, then try again.",
        "retry",
      );
    }
    if (usage.requests >= config.permissions.dailyRequests) {
      throw poolFailure(
        "pool_request_limit",
        "This super key reached its daily request limit. Change the limit or wait for the next UTC day.",
      );
    }
  }

  const wantsTools = (options.tools?.length ?? 0) > 0;
  if (wantsTools && !config.permissions.tools) {
    throw poolFailure("pool_tools_forbidden", "This super key does not allow tools. Ask an owner to change it.");
  }
  const wantsImage = messagesHaveImage(options.messages);
  if (wantsImage && !config.permissions.vision) {
    throw poolFailure("pool_vision_forbidden", "This super key does not allow images. Ask an owner to change it.");
  }

  // A disabled provider pack is not in the list. The pool must not send to it.
  const manifests = options.manifests ?? BUILTIN_MANIFESTS;
  const memberManifests = new Map(manifests.map((manifest) => [manifest.id, manifest]));

  const candidates: PoolCandidate[] = [];
  for (const member of config.members) {
    if (
      config.permissions.providerIds.length > 0 &&
      !config.permissions.providerIds.includes(member.providerId)
    ) {
      continue;
    }
    const key = options.vault.getKeyView(member.keyId);
    if (
      key === undefined ||
      key.providerId !== member.providerId ||
      key.providerId === POOL_PROVIDER_ID
    ) {
      continue;
    }
    const manifest = memberManifests.get(member.providerId);
    if (manifest === undefined) {
      continue;
    }
    const memberModel = poolMemberModel(member, manifest, options.model);
    if (memberModel === null) {
      continue;
    }
    // An explicit model goes only to a provider that the catalog lists it for.
    // A provider outside the catalog stays eligible, because its list is unknown.
    if (options.model.trim() !== "auto" && member.models === "all") {
      const knownModels = options.modelIdsForProvider?.(member.providerId) ?? [];
      if (knownModels.length > 0 && !knownModels.includes(options.model.trim())) {
        continue;
      }
    }
    if (
      config.permissions.modelIds.length > 0 &&
      !config.permissions.modelIds.includes(memberModel)
    ) {
      continue;
    }
    if (wantsTools && !manifest.abilities.tools) {
      continue;
    }
    if (wantsImage && !manifest.abilities.images) {
      continue;
    }
    const memberPricing = options.pricingFor?.(manifest.id, memberModel);
    const candidate: PoolCandidate = {
      member,
      key: { id: key.id, label: key.label, providerId: key.providerId },
      manifest,
      model: memberModel,
      ...(memberPricing !== undefined ? { pricing: memberPricing } : {}),
    };
    if (poolCooldownRemaining(poolCooldownKey(poolKey.id, candidate), now) > 0) {
      continue;
    }
    candidates.push(candidate);
  }

  if (candidates.length === 0) {
    throw poolFailure(
      "pool_no_candidates",
      "No member key can serve this model with the current permissions. Check the model name and the super key rules.",
    );
  }

  // A pool request uses only the member address. It never inherits the route address.
  const { baseUrl: _routeBaseUrl, pricing: _routePricing, ...memberOptions } = options;

  let lastError: KeyrigError | null = null;
  for (const candidate of sortPoolCandidates(candidates, config.strategy)) {
    let sawDelta = false;
    const handlers: StreamHandlers | undefined =
      options.handlers === undefined
        ? undefined
        : {
            ...options.handlers,
            onDelta: (text) => {
              sawDelta = true;
              options.handlers?.onDelta?.(text);
            },
            onReasoningDelta: (text) => {
              sawDelta = true;
              options.handlers?.onReasoningDelta?.(text);
            },
          };
    try {
      const outcome = await sendChat({
        ...memberOptions,
        keyId: candidate.member.keyId,
        manifest: candidate.manifest,
        model: candidate.model,
        ...(candidate.member.baseUrl !== undefined ? { baseUrl: candidate.member.baseUrl } : {}),
        ...(candidate.pricing !== undefined ? { pricing: candidate.pricing } : {}),
        ...(handlers !== undefined ? { handlers } : {}),
        poolId: poolKey.id,
        poolLabel: poolKey.label,
      });
      try {
        await options.vault.markUsed(poolKey.id, now);
      } catch {
        // A storage failure must not discard a paid answer or its cost event.
      }
      return {
        ...outcome,
        providerId: candidate.manifest.id,
        poolId: poolKey.id,
        poolLabel: poolKey.label,
      };
    } catch (caught) {
      if (caught instanceof KeyrigError) {
        if (options.signal?.aborted) {
          throw caught;
        }
        if (!sawDelta && isPoolFailover(caught.category, caught.code)) {
          markPoolCooldown(poolCooldownKey(poolKey.id, candidate), now);
          lastError = caught;
          continue;
        }
      }
      throw caught;
    }
  }

  throw (
    lastError ??
    poolFailure(
      "pool_exhausted",
      "Every member of this super key failed. Try again, or check the member keys.",
    )
  );
}
