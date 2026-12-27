import { createMemoryStorage, createFullStorage, KeyrigError } from "@keyrig/shared";
import { describe, expect, it } from "vitest";
import { KeyVault, VAULT_GENERATION_KEY, VAULT_STORAGE_KEY } from "../keys/vault";

const PASSPHRASE = "correct horse battery staple";
const SECRET = "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";

function makeVault(overrides: { now?: () => number; storage?: ReturnType<typeof createMemoryStorage> } = {}) {
  const storage = overrides.storage ?? createMemoryStorage();
  const vault = new KeyVault({
    storage,
    iterations: 1000,
    now: overrides.now ?? (() => Date.parse("2026-10-17T12:00:00.000Z")),
    randomId: () => `id-${Math.random().toString(36).slice(2, 9)}`,
  });
  return { vault, storage };
}

async function unlockedVault() {
  const context = makeVault();
  await context.vault.create(PASSPHRASE);
  return context;
}

describe("KS-02 the vault encrypts keys before it saves them", () => {
  it("starts empty and creates the vault", async () => {
    const { vault } = makeVault();
    expect(vault.state).toBe("empty");
    await vault.create(PASSPHRASE);
    expect(vault.state).toBe("unlocked");
  });

  it("does not write the secret, the label or the last four characters to storage", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "personal openai", providerId: "openai", secret: SECRET });

    const raw = storage.getItem(VAULT_STORAGE_KEY) ?? "";
    expect(raw.length).toBeGreaterThan(0);
    expect(raw).not.toContain(SECRET);
    expect(raw).not.toContain(SECRET.slice(-4));
    expect(raw).not.toContain("personal openai");
    expect(raw).not.toContain("openai");
    expect(raw).toContain('"schemaVersion":1');
  });

  it("unlocks with the passphrase and returns the key record", async () => {
    const { vault, storage } = await unlockedVault();
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    vault.lock();
    expect(vault.state).toBe("locked");

    const second = new KeyVault({ storage, iterations: 1000 });
    await second.unlock(PASSPHRASE);
    expect(second.listKeys()).toEqual([view]);
    expect(second.getSecret(view.id)).toBe(SECRET);
  });

  it("rejects a wrong passphrase with a clear error", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    vault.lock();

    const second = new KeyVault({ storage, iterations: 1000 });
    const error = (await second.unlock("the wrong passphrase").catch((caught: unknown) => caught)) as KeyrigError;
    expect(error.category).toBe("auth");
    expect(error.code).toBe("vault_wrong_passphrase");
    expect(error.remediation.action).toBe("retry");
    expect(JSON.stringify(error.toJSON())).not.toContain(SECRET);
  });

  it("does not unlock after the ciphertext changes", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    vault.lock();
    const raw = storage.getItem(VAULT_STORAGE_KEY) ?? "";
    storage.setItem(VAULT_STORAGE_KEY, raw.replace(/"ciphertext":"[A-Za-z0-9+/=]{8}/, '"ciphertext":"AAAAAAA'));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toBeInstanceOf(KeyrigError);
  });

  it("refuses a short passphrase", async () => {
    const { vault } = makeVault();
    await expect(vault.create("short")).rejects.toMatchObject({ code: "passphrase_too_short" });
  });

  it("refuses to create a second vault", async () => {
    const { vault } = await unlockedVault();
    await expect(vault.create(PASSPHRASE)).rejects.toMatchObject({ code: "vault_exists" });
  });

  it("refuses to replace a vault record that it cannot read", async () => {
    const { storage } = makeVault();
    const corrupt = JSON.stringify({ schemaVersion: 1, appliedMigrations: [], data: { not: "a blob" } });
    storage.setItem(VAULT_STORAGE_KEY, corrupt);

    const fresh = new KeyVault({ storage, iterations: 1000 });
    expect(fresh.hasStoredVault()).toBe(true);
    await expect(fresh.create(PASSPHRASE)).rejects.toMatchObject({ code: "vault_corrupt" });
    expect(storage.getItem(VAULT_STORAGE_KEY)).toBe(corrupt);
  });

  it("keeps every operation locked until unlock", async () => {
    const { vault } = await unlockedVault();
    vault.lock();
    expect(() => vault.listKeys()).toThrowError(/Unlock the key vault/);
    expect(() => vault.getSecret("x")).toThrowError(/Unlock the key vault/);
  });

  it("reports a full storage instead of losing the key in silence", async () => {
    const vault = new KeyVault({ storage: createFullStorage(), iterations: 1000 });
    await expect(vault.create(PASSPHRASE)).rejects.toMatchObject({ code: "storage_write_failed" });
  });

  it("changes the passphrase and keeps the keys", async () => {
    const { vault, storage } = await unlockedVault();
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    await vault.changePassphrase(PASSPHRASE, "a new long passphrase");

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_wrong_passphrase" });
    await second.unlock("a new long passphrase");
    expect(second.getSecret(view.id)).toBe(SECRET);
  });

  it("refuses a stored salt that is not 16 bytes", async () => {
    const { vault, storage } = await unlockedVault();
    vault.lock();
    const raw = JSON.parse(storage.getItem(VAULT_STORAGE_KEY) ?? "{}");
    raw.data.salt = btoa("short-salt");
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(raw));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_corrupt" });
  });

  it("refuses a stored IV that is not 12 bytes", async () => {
    const { vault, storage } = await unlockedVault();
    vault.lock();
    const raw = JSON.parse(storage.getItem(VAULT_STORAGE_KEY) ?? "{}");
    raw.data.iv = btoa("short-iv");
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(raw));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_corrupt" });
  });

  it("refuses a stored kdf that keyrig does not know", async () => {
    const { vault, storage } = await unlockedVault();
    vault.lock();
    const raw = JSON.parse(storage.getItem(VAULT_STORAGE_KEY) ?? "{}");
    raw.data.kdf = "scrypt";
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(raw));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_corrupt" });
  });

  it("refuses a stored version that keyrig does not know", async () => {
    const { vault, storage } = await unlockedVault();
    vault.lock();
    const raw = JSON.parse(storage.getItem(VAULT_STORAGE_KEY) ?? "{}");
    raw.data.version = 2;
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(raw));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_corrupt" });
  });
});

function storedIterations(storage: ReturnType<typeof createMemoryStorage>): number {
  const raw = storage.getItem(VAULT_STORAGE_KEY) ?? "{}";
  return (JSON.parse(raw) as { data: { iterations: number } }).data.iterations;
}

describe("KS-02 the vault keeps the work factor that opened it", () => {
  it("opens a vault made with count A in a build with count B and keeps every key operation", async () => {
    const storage = createMemoryStorage();
    const older = new KeyVault({ storage, iterations: 1000 });
    await older.create(PASSPHRASE);
    const first = await older.addKey({ label: "one", providerId: "openai", secret: SECRET });
    older.lock();

    const newer = new KeyVault({ storage, iterations: 2000 });
    await newer.unlock(PASSPHRASE);
    // The unlock moves an old vault to the current default before the next write.
    expect(storedIterations(storage)).toBe(2000);

    const replaced = "sk-proj-NEWKEY0123456789abcdefghijklmn";
    const second = await newer.addKey({
      label: "two",
      providerId: "anthropic",
      secret: "sk-ant-api03-abcdefghijklmnopqrstu",
    });
    await newer.markUsed(first.id);
    await newer.replaceSecret(first.id, replaced);
    await newer.deleteKey(second.id);
    newer.lock();

    const again = new KeyVault({ storage, iterations: 2000 });
    await again.unlock(PASSPHRASE);
    expect(again.listKeys().map((key) => key.label)).toEqual(["one"]);
    expect(again.getSecret(first.id)).toBe(replaced);
    expect(again.getKeyView(first.id)?.lastUsedAt).toBeDefined();
  });

  it("changePassphrase writes the build default count", async () => {
    const storage = createMemoryStorage();
    const older = new KeyVault({ storage, iterations: 1000 });
    await older.create(PASSPHRASE);
    await older.addKey({ label: "work", providerId: "openai", secret: SECRET });
    older.lock();

    const newer = new KeyVault({ storage, iterations: 2000 });
    await newer.unlock(PASSPHRASE);
    await newer.changePassphrase(PASSPHRASE, "a new long passphrase");
    expect(storedIterations(storage)).toBe(2000);

    const again = new KeyVault({ storage, iterations: 2000 });
    await again.unlock("a new long passphrase");
    expect(again.listKeys().map((key) => key.label)).toEqual(["work"]);
  });

  it.each([999, 2_000_001])("refuses a stored work factor of %i instead of falling back", async (iterations) => {
    const { vault, storage } = await unlockedVault();
    void vault;
    const raw = JSON.parse(storage.getItem(VAULT_STORAGE_KEY) ?? "{}");
    raw.data.iterations = iterations;
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(raw));

    const second = new KeyVault({ storage, iterations: 1000 });
    await expect(second.unlock(PASSPHRASE)).rejects.toMatchObject({ code: "vault_work_factor_unsupported" });
  });

  it("still opens an old vault that uses the default count", async () => {
    const storage = createMemoryStorage();
    const vault = new KeyVault({ storage });
    await vault.create(PASSPHRASE);
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    vault.lock();

    const second = new KeyVault({ storage });
    await second.unlock(PASSPHRASE);
    expect(second.listKeys().map((key) => key.id)).toEqual([view.id]);
    expect(storedIterations(storage)).toBe(600_000);
  });
});

describe("B8 two tabs cannot overwrite each other", () => {
  it("refuses a stale write after another tab saved the vault", async () => {
    const storage = createMemoryStorage();
    const tabA = new KeyVault({ storage, iterations: 1000 });
    await tabA.create(PASSPHRASE);
    const tabB = new KeyVault({ storage, iterations: 1000 });
    await tabB.unlock(PASSPHRASE);

    await tabA.addKey({ label: "from tab A", providerId: "openai", secret: SECRET });
    await expect(
      tabB.addKey({ label: "from tab B", providerId: "openai", secret: "sk-proj-other0123456789abcdefghij" }),
    ).rejects.toMatchObject({ code: "vault_conflict" });

    tabA.lock();
    const check = new KeyVault({ storage, iterations: 1000 });
    await check.unlock(PASSPHRASE);
    expect(check.listKeys().map((key) => key.label)).toEqual(["from tab A"]);
  });

  it("refuses a write that races another tab during encryption (N-05)", async () => {
    const storage = createMemoryStorage();
    const realCrypto = globalThis.crypto;
    let releaseEncrypt!: () => void;
    const encryptGate = new Promise<void>((resolve) => {
      releaseEncrypt = resolve;
    });
    let encryptStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      encryptStarted = resolve;
    });
    let delayNextEncrypt = false;
    const delayedCrypto = {
      getRandomValues: (array: Uint8Array) =>
        realCrypto.getRandomValues(array as Uint8Array<ArrayBuffer>),
      randomUUID: () => realCrypto.randomUUID(),
      subtle: new Proxy(realCrypto.subtle, {
        get(target, property) {
          if (property === "encrypt") {
            return async (...args: unknown[]) => {
              if (delayNextEncrypt) {
                delayNextEncrypt = false;
                encryptStarted();
                await encryptGate;
              }
              return (target.encrypt as (...items: unknown[]) => Promise<ArrayBuffer>)(...args);
            };
          }
          const value = Reflect.get(target, property, target) as unknown;
          return typeof value === "function"
            ? (value as (...items: unknown[]) => unknown).bind(target)
            : value;
        },
      }),
    } as unknown as Crypto;

    const tabA = new KeyVault({ storage, iterations: 1000 });
    await tabA.create(PASSPHRASE);
    const tabB = new KeyVault({ storage, iterations: 1000, crypto: delayedCrypto });
    await tabB.unlock(PASSPHRASE);
    delayNextEncrypt = true;
    const pendingB = tabB.addKey({
      label: "from tab B",
      providerId: "openai",
      secret: "sk-proj-delayed0123456789abcdefghij",
    });
    await started;
    await tabA.addKey({
      label: "from tab A",
      providerId: "openai",
      secret: "sk-ant-api03-otheraddress0123456789abcdef",
    });
    const rejected = expect(pendingB).rejects.toMatchObject({ code: "vault_conflict" });
    releaseEncrypt();
    await rejected;

    const check = new KeyVault({ storage, iterations: 1000 });
    await check.unlock(PASSPHRASE);
    expect(check.listKeys().map((key) => key.label)).toEqual(["from tab A"]);
  });
});

describe("KS-04 safe key display", () => {
  it("returns the label and the last four characters only", async () => {
    const { vault } = await unlockedVault();
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    expect(view.last4).toBe(SECRET.slice(-4));
    expect(JSON.stringify(view)).not.toContain(SECRET);
    expect(Object.keys(view)).not.toContain("secret");
  });

  it("trims a pasted secret and keeps the last four characters", async () => {
    const { vault } = await unlockedVault();
    const view = await vault.addKey({
      label: "work",
      providerId: "openai",
      secret: `  ${SECRET}\n`,
    });
    expect(view.last4).toBe(SECRET.slice(-4));
    expect(vault.getSecret(view.id)).toBe(SECRET);
  });

  it("restores the memory when a storage write fails", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "keep", providerId: "openai", secret: SECRET });
    const setItem = storage.setItem.bind(storage);
    storage.setItem = () => {
      throw new Error("full");
    };
    await expect(
      vault.addKey({ label: "new", providerId: "anthropic", secret: "sk-ant-api03-abcdefghijklmnopqrstu" }),
    ).rejects.toMatchObject({ code: "storage_write_failed" });
    storage.setItem = setItem;
    expect(vault.listKeys().map((key) => key.label)).toEqual(["keep"]);
  });

  it("puts the counter back when the blob write fails", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "keep", providerId: "openai", secret: SECRET });
    const generation = storage.getItem(VAULT_GENERATION_KEY);
    const blob = storage.getItem(VAULT_STORAGE_KEY);
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key === VAULT_STORAGE_KEY) {
        throw new Error("full");
      }
      setItem(key, value);
    };

    await expect(
      vault.addKey({ label: "new", providerId: "anthropic", secret: "sk-ant-api03-abcdefghijklmnopqrstu" }),
    ).rejects.toMatchObject({ code: "storage_write_failed" });
    storage.setItem = setItem;

    // Storage holds the old blob with its own counter. Memory holds the old keys.
    expect(storage.getItem(VAULT_GENERATION_KEY)).toBe(generation);
    expect(storage.getItem(VAULT_STORAGE_KEY)).toBe(blob);
    expect(vault.listKeys().map((key) => key.label)).toEqual(["keep"]);

    await vault.addKey({ label: "new", providerId: "anthropic", secret: "sk-ant-api03-abcdefghijklmnopqrstu" });
    const second = new KeyVault({ storage, iterations: 1000 });
    await second.unlock(PASSPHRASE);
    expect(second.listKeys().map((key) => key.label)).toEqual(["keep", "new"]);
  });

  it("refuses a stale write after another tab changed the vault", async () => {
    const { vault, storage } = await unlockedVault();
    await vault.addKey({ label: "first", providerId: "openai", secret: SECRET });

    const other = new KeyVault({ storage, iterations: 1000 });
    await other.unlock(PASSPHRASE);
    await other.addKey({
      label: "second",
      providerId: "anthropic",
      secret: "sk-ant-api03-abcdefghijklmnopqrstu",
    });

    await expect(
      vault.addKey({ label: "stale", providerId: "openai", secret: "sk-proj-stale0123456789abcdefghij" }),
    ).rejects.toMatchObject({ code: "vault_conflict" });
    expect(vault.listKeys().map((key) => key.label)).toEqual(["first"]);
  });
});

describe("KS-05 key tools", () => {
  it("records the created date and the last-used date", async () => {
    let time = Date.parse("2026-10-17T12:00:00.000Z");
    const { vault } = makeVault({ now: () => time });
    await vault.create(PASSPHRASE);
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    expect(view.createdAt).toBe("2026-10-17T12:00:00.000Z");

    time += 60_000;
    await vault.markUsed(view.id);
    expect(vault.getKeyView(view.id)?.lastUsedAt).toBe("2026-10-17T12:01:00.000Z");
  });

  it("replaces a key without a change to its id", async () => {
    const { vault } = await unlockedVault();
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    const next = await vault.replaceSecret(view.id, "sk-proj-NEWKEY0123456789abcdefghijklmn");
    expect(next.id).toBe(view.id);
    expect(next.last4).toBe("klmn");
    expect(vault.getSecret(view.id)).toBe("sk-proj-NEWKEY0123456789abcdefghijklmn");
  });

  it("binds a key to a project and filters the list", async () => {
    const { vault } = await unlockedVault();
    await vault.addKey({ label: "one", providerId: "openai", secret: SECRET, projectId: "alpha" });
    await vault.addKey({ label: "two", providerId: "anthropic", secret: "sk-ant-api03-abcdefghijklmnopqrstu" });
    expect(vault.listKeys({ projectId: "alpha" }).map((key) => key.label)).toEqual(["one"]);
    expect(vault.listKeys({ providerId: "anthropic" }).map((key) => key.label)).toEqual(["two"]);
  });

  it("rejects a duplicate label", async () => {
    const { vault } = await unlockedVault();
    await vault.addKey({ label: "Work", providerId: "openai", secret: SECRET });
    await expect(
      vault.addKey({ label: "work", providerId: "openai", secret: "sk-proj-other0123456789abcdefghij" }),
    ).rejects.toMatchObject({ code: "duplicate_key_label" });
  });

  it("rejects a short key and a missing label", async () => {
    const { vault } = await unlockedVault();
    await expect(vault.addKey({ label: "x", providerId: "openai", secret: "short" })).rejects.toMatchObject({
      code: "key_too_short",
    });
    await expect(vault.addKey({ label: " ", providerId: "openai", secret: SECRET })).rejects.toMatchObject({
      code: "missing_key_label",
    });
  });

  it("deletes a key", async () => {
    const { vault } = await unlockedVault();
    const view = await vault.addKey({ label: "work", providerId: "openai", secret: SECRET });
    await vault.deleteKey(view.id);
    expect(vault.listKeys()).toEqual([]);
  });
});
