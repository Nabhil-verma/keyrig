import { createDocument, createMemoryStorage, type StorageLike } from "@keyrig/shared";
import { describe, expect, it } from "vitest";
import {
  addSpend,
  readSpend,
  readSpendHistory,
  readSpendKnown,
  retrySpendWrite,
  spendWriteFailed,
  utcDay,
} from "./spendStore";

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

describe("the daily spend record (CO-02)", () => {
  it("adds the costs of the day", () => {
    const storage = createMemoryStorage();
    expect(readSpend(storage)).toBe(0);
    expect(addSpend(storage, 0.25)).toBeCloseTo(0.25, 8);
    expect(addSpend(storage, 0.5)).toBeCloseTo(0.75, 8);
    expect(readSpend(storage)).toBeCloseTo(0.75, 8);
  });

  it("starts at zero on a new day", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 2, "2026-10-31");
    expect(readSpend(storage, "2026-10-31")).toBe(2);
    expect(readSpend(storage, "2026-11-01")).toBe(0);
  });

  it("ignores a cost that is not a real amount", () => {
    const storage = createMemoryStorage();
    addSpend(storage, -5);
    addSpend(storage, Number.NaN);
    expect(readSpend(storage)).toBe(0);
  });

  it("reads zero from a broken record and keeps the day in UTC", () => {
    expect(readSpend(createMemoryStorage({ "keyrig.spend.v1": "not json" }))).toBe(0);
    expect(utcDay(new Date("2026-11-01T23:30:00Z"))).toBe("2026-11-01");
  });

  it("keeps the older days for the history", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 1.5, "2026-10-30");
    addSpend(storage, 0.5, "2026-10-31");
    addSpend(storage, 2, "2026-11-01");

    const history = readSpendHistory(storage, 3, "2026-11-01");
    expect(history.map((entry) => entry.usd)).toEqual([1.5, 0.5, 2]);
    expect(history.at(-1)?.day).toBe("2026-11-01");
  });

  it("fills a day with no spend with zero", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 3, "2026-11-01");
    expect(readSpendHistory(storage, 7, "2026-11-01")).toHaveLength(7);
    expect(readSpendHistory(storage, 7, "2026-11-01").at(-2)?.usd).toBe(0);
  });

  it("PR-03 marks a day that holds an unknown price", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 0.5, "2026-11-01", false);
    expect(readSpend(storage, "2026-11-01")).toBe(0.5);
    expect(readSpendKnown(storage, "2026-11-01")).toBe(false);
  });

  it("PR-03 keeps the unknown mark after a known cost", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 0.5, "2026-11-01", false);
    addSpend(storage, 1, "2026-11-01", true);
    expect(readSpend(storage, "2026-11-01")).toBe(1.5);
    expect(readSpendKnown(storage, "2026-11-01")).toBe(false);
  });

  it("PR-03 reads a v2 day as known", () => {
    const storage = createMemoryStorage({
      "keyrig.spend.v1": JSON.stringify(
        createDocument(2, { days: [{ day: "2026-11-01", usd: 2 }] }),
      ),
    });
    expect(readSpendKnown(storage, "2026-11-01")).toBe(true);
    expect(addSpend(storage, 1, "2026-11-01")).toBe(3);
  });

  it("PR-03 keeps the price state in the history", () => {
    const storage = createMemoryStorage();
    addSpend(storage, 1, "2026-11-01", false);
    expect(readSpendHistory(storage, 1, "2026-11-01")[0]?.pricingKnown).toBe(false);
  });

  it("B6 keeps the cost of a failed write and saves it on the retry", () => {
    const storage = createMemoryStorage();
    const gate = failWritesUntilRepair(storage);

    addSpend(storage, 0.4, "2026-11-01");
    addSpend(storage, 0.2, "2026-11-01");
    expect(spendWriteFailed()).toBe(true);
    expect(readSpend(storage, "2026-11-01")).toBe(0);

    gate.repair();
    expect(retrySpendWrite(storage)).toBe(true);
    expect(spendWriteFailed()).toBe(false);
    expect(readSpend(storage, "2026-11-01")).toBeCloseTo(0.6, 8);
  });

  it("B6 keeps at most 31 days after a failed write", () => {
    const storage = createMemoryStorage();
    const gate = failWritesUntilRepair(storage);
    const start = Date.parse("2026-12-01T00:00:00.000Z");
    for (let offset = 0; offset < 40; offset += 1) {
      const day = utcDay(new Date(start + offset * 86_400_000));
      addSpend(storage, 1, day);
    }

    gate.repair();
    expect(retrySpendWrite(storage)).toBe(true);
    const raw = JSON.parse(storage.getItem("keyrig.spend.v1") ?? "{}") as {
      data?: { days?: unknown[] };
    };
    expect(raw.data?.days).toHaveLength(31);
  });

  it("reads a v1 one-day record", () => {
    const storage = createMemoryStorage({
      "keyrig.spend.v1": JSON.stringify(createDocument(1, { day: "2026-11-01", usd: 4 })),
    });
    expect(readSpend(storage, "2026-11-01")).toBe(4);
    expect(addSpend(storage, 1, "2026-11-01")).toBe(5);
  });
});
