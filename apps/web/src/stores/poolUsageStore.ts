import { readStoredDocument, writeStoredDocument, type StorageLike } from "@keyrig/shared";
import { utcDay } from "./spendStore";

/**
 * The daily use of each super key.
 *
 * A super key can set a daily cost limit and a daily request limit. The record
 * holds a count for each UTC day. It holds no prompt and no key. The counters
 * use the usage event of the member call, so a fallback still counts once.
 */

const POOL_USAGE_STORAGE_KEY = "keyrig.pool-usage.v1";
const POOL_USAGE_SCHEMA_VERSION = 1;
const MAX_DAYS = 31;

export interface PoolUsageDay {
  day: string;
  costUsd: number;
  requests: number;
  /** False when one call of the day had no price. */
  pricingKnown: boolean;
}

interface PoolUsageRecord {
  pools: Record<string, PoolUsageDay[]>;
}

function readDay(value: unknown): PoolUsageDay | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const record = value as Partial<PoolUsageDay>;
  if (
    typeof record.day !== "string" ||
    typeof record.costUsd !== "number" ||
    typeof record.requests !== "number" ||
    !Number.isFinite(record.costUsd) ||
    !Number.isFinite(record.requests) ||
    record.costUsd < 0 ||
    record.requests < 0
  ) {
    return null;
  }
  return {
    day: record.day,
    costUsd: record.costUsd,
    requests: Math.floor(record.requests),
    pricingKnown: record.pricingKnown !== false,
  };
}

function parseRecord(data: unknown): PoolUsageRecord | null {
  if (data === null || typeof data !== "object") {
    return null;
  }
  const pools = (data as { pools?: unknown }).pools;
  if (pools === null || typeof pools !== "object" || Array.isArray(pools)) {
    return null;
  }
  const result: PoolUsageRecord = { pools: {} };
  for (const [id, value] of Object.entries(pools as Record<string, unknown>)) {
    if (!Array.isArray(value)) {
      continue;
    }
    result.pools[id] = value
      .map(readDay)
      .filter((entry): entry is PoolUsageDay => entry !== null)
      .sort((left, right) => (left.day < right.day ? -1 : 1))
      .slice(-MAX_DAYS);
  }
  return result;
}

function readRecord(storage: StorageLike): PoolUsageRecord {
  return (
    readStoredDocument(storage, POOL_USAGE_STORAGE_KEY, POOL_USAGE_SCHEMA_VERSION, parseRecord) ?? {
      pools: {},
    }
  );
}

function writeRecord(storage: StorageLike, record: PoolUsageRecord): void {
  try {
    writeStoredDocument(storage, POOL_USAGE_STORAGE_KEY, POOL_USAGE_SCHEMA_VERSION, record);
  } catch {
    // A full storage must not stop a chat. The core still checks the session.
  }
}

/** The counts of one super key for one day. */
export function readPoolUsage(
  storage: StorageLike,
  poolId: string,
  day: string = utcDay(),
): PoolUsageDay {
  const record = readRecord(storage);
  return (
    record.pools[poolId]?.find((entry) => entry.day === day) ?? {
      day,
      costUsd: 0,
      requests: 0,
      pricingKnown: true,
    }
  );
}

/** Add one member call to a super key. Returns the new day record. */
export function addPoolUsage(
  storage: StorageLike,
  poolId: string,
  costUsd: number,
  pricingKnown: boolean,
  day: string = utcDay(),
): PoolUsageDay {
  const record = readRecord(storage);
  const days = record.pools[poolId] ?? [];
  const current = days.find((entry) => entry.day === day);
  const next: PoolUsageDay = {
    day,
    costUsd: (current?.costUsd ?? 0) + (Number.isFinite(costUsd) && costUsd > 0 ? costUsd : 0),
    requests: (current?.requests ?? 0) + 1,
    pricingKnown: (current?.pricingKnown ?? true) && pricingKnown,
  };
  record.pools[poolId] = [...days.filter((entry) => entry.day !== day), next]
    .sort((left, right) => (left.day < right.day ? -1 : 1))
    .slice(-MAX_DAYS);
  writeRecord(storage, record);
  return next;
}
