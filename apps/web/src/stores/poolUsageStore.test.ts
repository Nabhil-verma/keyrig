import { createMemoryStorage, type StorageLike } from "@keyrig/shared";
import { describe, expect, it } from "vitest";
import { addPoolUsage, readPoolUsage } from "./poolUsageStore";

/** A storage that refuses every write until the test repairs it. */
function failWritesUntilRepair(storage: StorageLike): { repair: () => void } {
  const setItem = storage.setItem.bind(storage);
  let broken = true;
  storage.setItem = (key, value) => {
    if (broken) {
      throw new Error("the storage is full");
    }
    setItem(key, value);
  };
  return {
    repair: () => {
      broken = false;
    },
  };
}

describe("the super key daily counters", () => {
  it("counts the cost and the requests of one day", () => {
    const storage = createMemoryStorage();
    expect(readPoolUsage(storage, "pool", "2026-12-06")).toMatchObject({
      costUsd: 0,
      requests: 0,
      pricingKnown: true,
    });

    addPoolUsage(storage, "pool", 0.5, true, "2026-12-06");
    addPoolUsage(storage, "pool", 0.25, true, "2026-12-06");

    expect(readPoolUsage(storage, "pool", "2026-12-06")).toMatchObject({
      costUsd: 0.75,
      requests: 2,
      pricingKnown: true,
    });
  });

  it("keeps the days apart and remembers an unknown price", () => {
    const storage = createMemoryStorage();
    addPoolUsage(storage, "pool", 1, true, "2026-12-05");
    addPoolUsage(storage, "pool", 0, false, "2026-12-06");

    expect(readPoolUsage(storage, "pool", "2026-12-05")).toMatchObject({
      costUsd: 1,
      requests: 1,
    });
    expect(readPoolUsage(storage, "pool", "2026-12-06")).toMatchObject({
      costUsd: 0,
      requests: 1,
      pricingKnown: false,
    });
  });

  it("B6 holds a failed count and saves it when the storage works again", () => {
    const storage = createMemoryStorage();
    const gate = failWritesUntilRepair(storage);

    addPoolUsage(storage, "pool", 0.5, true, "2026-12-06");
    addPoolUsage(storage, "pool", 0.25, true, "2026-12-06");
    expect(readPoolUsage(storage, "pool", "2026-12-06").unavailable).toBe(true);

    gate.repair();
    // The read saves the held count, so the core can check the limit again.
    const usage = readPoolUsage(storage, "pool", "2026-12-06");
    expect(usage.unavailable).toBeUndefined();
    expect(usage).toMatchObject({ costUsd: 0.75, requests: 2, pricingKnown: true });
    expect(readPoolUsage(storage, "pool", "2026-12-06")).toMatchObject({ requests: 2 });
  });
});
