import {
  checkBaseUrl,
  type BaseUrlCheck,
  type ChatMessage,
  type Pricing,
  type ProviderManifest,
} from "@keyrig/providers";
// Type-only: the runtime role values stay below. This avoids a vault -> super
// key -> rbac -> accounts -> vault import cycle.
import type { RoleId } from "../identity/rbac";

/**
 * A super key groups saved keys behind one route.
 *
 * The record lives in the encrypted vault. It holds no secret. Each member is
 * a saved key. The browser checks the permissions and routes the request. There
 * is no server and no external endpoint.
 */

export const POOL_PROVIDER_ID = "keyrig-pool";
export const MAX_POOL_MEMBERS = 24;
export const MAX_POOL_MODELS = 100;
export const POOL_COOLDOWN_MS = 60_000;

export type PoolStrategy = "priority" | "balanced" | "cheapest";

const SUPER_KEY_ROLE_IDS = ["owner", "admin", "member", "viewer"] as const;

function isSuperKeyRole(value: unknown): value is RoleId {
  return typeof value === "string" && (SUPER_KEY_ROLE_IDS as readonly string[]).includes(value);
}

export interface SuperKeyMember {
  keyId: string;
  providerId: string;
  /** Lower runs first. Ties keep the member order. */
  priority: number;
  /** "all" uses the requested model, or the provider default for "auto". */
  models: "all" | string[];
  /** Optional base URL for a provider that supports a custom address. */
  baseUrl?: string;
}

export interface SuperKeyPermissions {
  /** Empty means every provider in the members. */
  providerIds: string[];
  /** Empty means every model. A value must match the model that is sent. */
  modelIds: string[];
  tools: boolean;
  vision: boolean;
  /** null means no limit. */
  dailyCostUsd: number | null;
  /** null means no limit. */
  dailyRequests: number | null;
  /** ISO date. null means no expiry. */
  expiresAt: string | null;
  /** Empty means every role. */
  roles: RoleId[];
}

export interface SuperKeyConfig {
  enabled: boolean;
  strategy: PoolStrategy;
  members: SuperKeyMember[];
  permissions: SuperKeyPermissions;
}

export interface PoolCandidate {
  member: SuperKeyMember;
  key: { id: string; label: string; providerId: string };
  manifest: ProviderManifest;
  model: string;
  pricing?: Pricing;
}

export const DEFAULT_SUPER_KEY_PERMISSIONS: SuperKeyPermissions = {
  providerIds: [],
  modelIds: [],
  tools: true,
  vision: true,
  dailyCostUsd: null,
  dailyRequests: null,
  expiresAt: null,
  roles: [],
};

const STRATEGIES: readonly PoolStrategy[] = ["priority", "balanced", "cheapest"];

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function cleanList(value: unknown, limit = MAX_POOL_MODELS): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  for (const item of value) {
    const text = cleanText(item);
    if (text.length > 0) {
      seen.add(text);
      if (seen.size >= limit) {
        break;
      }
    }
  }
  return [...seen];
}

/**
 * Check a member base URL. It must be a full http(s) address. A relative
 * address is refused, because it would send the member key to the app origin.
 */
export function checkPoolBaseUrl(rawUrl: string): BaseUrlCheck {
  const text = rawUrl.trim();
  if (!/^https?:\/\//i.test(text)) {
    return {
      allowed: false,
      warning: "The base URL must start with http:// or https://.",
      reason: "invalid-url",
    };
  }
  return checkBaseUrl(text);
}

/** Keep a member base URL only when the pool rule allows it. */
function cleanBaseUrl(value: unknown): string | undefined {
  const text = cleanText(value);
  return text.length > 0 && checkPoolBaseUrl(text).allowed ? text : undefined;
}

function cleanLimit(value: unknown, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.min(Math.round(value * 100) / 100, max);
}

function cleanDate(value: unknown): string | null {
  const text = cleanText(value);
  if (text.length === 0) {
    return null;
  }
  const time = Date.parse(text);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/** Accept a stored record and return a safe shape. Unknown values become defaults. */
export function normalizeSuperKeyConfig(value: unknown): SuperKeyConfig {
  const record = value !== null && typeof value === "object" ? (value as Partial<SuperKeyConfig>) : {};
  const permissions =
    record.permissions !== null && typeof record.permissions === "object"
      ? record.permissions
      : DEFAULT_SUPER_KEY_PERMISSIONS;
  const members = Array.isArray(record.members)
    ? record.members
        .filter(
          (member): member is SuperKeyMember =>
            member !== null &&
            typeof member === "object" &&
            cleanText(member.keyId).length > 0 &&
            cleanText(member.providerId).length > 0 &&
            cleanText(member.providerId) !== POOL_PROVIDER_ID,
        )
        .slice(0, MAX_POOL_MEMBERS)
        .map((member, index) => {
          const baseUrl = cleanBaseUrl(member.baseUrl);
          return {
            keyId: cleanText(member.keyId),
            providerId: cleanText(member.providerId),
            priority:
              typeof member.priority === "number" && Number.isFinite(member.priority) && member.priority >= 0
                ? Math.round(member.priority)
                : index,
            models:
              member.models === "all"
                ? ("all" as const)
                : cleanList(member.models).length > 0
                  ? cleanList(member.models)
                  : ("all" as const),
            ...(baseUrl !== undefined ? { baseUrl } : {}),
          };
        })
    : [];

  return {
    enabled: record.enabled !== false,
    strategy: STRATEGIES.includes(record.strategy as PoolStrategy)
      ? (record.strategy as PoolStrategy)
      : "priority",
    members,
    permissions: {
      providerIds: cleanList(permissions.providerIds),
      modelIds: cleanList(permissions.modelIds),
      tools: permissions.tools !== false,
      vision: permissions.vision !== false,
      dailyCostUsd: cleanLimit(permissions.dailyCostUsd, 10_000),
      dailyRequests:
        typeof permissions.dailyRequests === "number" && Number.isFinite(permissions.dailyRequests)
          ? Math.max(0, Math.floor(permissions.dailyRequests))
          : null,
      expiresAt: cleanDate(permissions.expiresAt),
      roles: Array.isArray(permissions.roles)
        ? permissions.roles.filter((role): role is RoleId => isSuperKeyRole(role))
        : [],
    },
  };
}

/** Keep the saved model limits of an existing member when a super key is edited. */
export function preservedMemberModels(
  previous: readonly SuperKeyMember[] | undefined,
  keyId: string,
): "all" | string[] {
  const member = previous?.find((item) => item.keyId === keyId);
  if (member === undefined || member.models === "all") {
    return "all";
  }
  return [...member.models];
}

/** True when a stored value has the shape of a super key. */
export function isSuperKeyConfig(value: unknown): value is SuperKeyConfig {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { enabled?: unknown }).enabled === "boolean" &&
    Array.isArray((value as { members?: unknown }).members) &&
    (value as { permissions?: unknown }).permissions !== null &&
    typeof (value as { permissions?: unknown }).permissions === "object"
  );
}

/** The model that this member sends. null when the member cannot serve the request. */
export function poolMemberModel(
  member: SuperKeyMember,
  manifest: ProviderManifest,
  requested: string,
): string | null {
  const requestedModel = requested.trim();
  const allowed = member.models === "all" ? [] : member.models;
  if (requestedModel.length > 0 && requestedModel !== "auto") {
    if (allowed.length > 0 && !allowed.includes(requestedModel)) {
      return null;
    }
    return requestedModel;
  }
  if (allowed.length > 0) {
    return allowed[0] ?? null;
  }
  const fallback = manifest.defaultModel.trim();
  return fallback.length > 0 ? fallback : null;
}

/** True when the permissions let this role use the member. */
export function poolRoleAllowed(config: SuperKeyConfig, role: RoleId | null | undefined): boolean {
  return config.permissions.roles.length === 0 || (role !== null && role !== undefined && config.permissions.roles.includes(role));
}

/** True when a message list contains an image part. */
export function messagesHaveImage(messages: readonly ChatMessage[]): boolean {
  return messages.some(
    (message) =>
      Array.isArray(message.content) && message.content.some((part) => part.type === "image"),
  );
}

/** A provider failure that a different member can survive. */
export function isPoolFailover(category: string, code: string): boolean {
  return (
    category === "rate_limit" ||
    category === "quota" ||
    category === "network" ||
    category === "timeout" ||
    category === "server" ||
    category === "auth" ||
    code === "empty_reply_twice"
  );
}

/**
 * Order the members for one request.
 *
 * priority: lower priority first.
 * balanced: start with the best priority, then take turns across providers.
 * cheapest: lowest known input and output price first.
 */
export function sortPoolCandidates(
  candidates: readonly PoolCandidate[],
  strategy: PoolStrategy,
): PoolCandidate[] {
  const priority = (candidate: PoolCandidate): number => candidate.member.priority;
  const label = (candidate: PoolCandidate): string => candidate.key.label;

  if (strategy === "cheapest") {
    const price = (candidate: PoolCandidate): number => {
      const pricing = candidate.pricing;
      if (pricing === undefined) {
        return Number.POSITIVE_INFINITY;
      }
      return pricing.input + pricing.output;
    };
    return [...candidates].sort((left, right) => price(left) - price(right) || priority(left) - priority(right));
  }

  const sorted = [...candidates].sort((left, right) => priority(left) - priority(right) || label(left).localeCompare(label(right)));
  if (strategy === "priority") {
    return sorted;
  }

  // Balanced keeps the priority order inside each provider, then takes turns.
  const groups = new Map<string, PoolCandidate[]>();
  for (const candidate of sorted) {
    const group = groups.get(candidate.manifest.id) ?? [];
    group.push(candidate);
    groups.set(candidate.manifest.id, group);
  }
  const queues = [...groups.values()];
  const result: PoolCandidate[] = [];
  let index = 0;
  while (result.length < sorted.length) {
    for (const queue of queues) {
      const next = queue[index];
      if (next !== undefined) {
        result.push(next);
      }
    }
    index += 1;
  }
  return result;
}

const cooldowns = new Map<string, number>();

export function poolCooldownKey(poolId: string, candidate: PoolCandidate): string {
  return `${poolId}:${candidate.member.keyId}:${candidate.model}`;
}

export function poolCooldownRemaining(key: string, now: number = Date.now()): number {
  const until = cooldowns.get(key);
  if (until === undefined) {
    return 0;
  }
  if (until <= now) {
    cooldowns.delete(key);
    return 0;
  }
  return until - now;
}

export function markPoolCooldown(key: string, now: number = Date.now()): void {
  cooldowns.set(key, now + POOL_COOLDOWN_MS);
}

/** Tests use this. A new session can also clear the failures of the last session. */
export function resetPoolCooldowns(): void {
  cooldowns.clear();
}
