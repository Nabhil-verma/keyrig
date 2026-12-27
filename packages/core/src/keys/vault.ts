import { KeyrigError, createDocument, createId, isVersionedDocument, type StorageLike } from "@keyrig/shared";
import {
  POOL_PROVIDER_ID,
  isSuperKeyConfig,
  normalizeSuperKeyConfig,
  type SuperKeyConfig,
} from "./superKey";

/**
 * KS-02: in a browser, encrypt every key with WebCrypto and the user passphrase
 * before keyrig saves it. The vault never writes a plain key to storage.
 *
 * The vault holds one encrypted blob. The blob holds all key records. The app
 * unlocks the blob once for a session. The lock button drops the passphrase key.
 */

export const VAULT_STORAGE_KEY = "keyrig.vault.v1";
/**
 * B8: a small counter beside the vault. A tab checks it before every write, so
 * a stale in-memory blob cannot replace a newer one from another tab. It is a
 * separate key, so the vault format and VAULT_SCHEMA_VERSION do not change.
 */
export const VAULT_GENERATION_KEY = "keyrig.vault.generation.v1";
/**
 * A record for a secret that is not a provider key. keyrig uses it for the
 * GitHub token. It lives in the same encrypted blob and it never appears in
 * the key list.
 */
export const AUX_PROVIDER_ID = "keyrig.internal";
export const VAULT_SCHEMA_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
/** A work factor outside this range is refused. There is no silent fallback. */
export const MIN_PBKDF2_ITERATIONS = 1_000;
export const MAX_PBKDF2_ITERATIONS = 2_000_000;

export function isSupportedWorkFactor(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_PBKDF2_ITERATIONS &&
    value <= MAX_PBKDF2_ITERATIONS
  );
}

export interface KeyInput {
  label: string;
  providerId: string;
  secret: string;
  projectId?: string;
}

export interface KeyView {
  id: string;
  label: string;
  providerId: string;
  last4: string;
  createdAt: string;
  lastUsedAt?: string;
  projectId?: string;
  /** A super key record. It holds no secret. */
  pool?: SuperKeyConfig;
}

interface KeyRecord extends KeyView {
  secret: string;
}

export interface SuperKeyInput {
  label: string;
  config: SuperKeyConfig;
}

export interface SuperKeyUpdate {
  label?: string;
  config?: SuperKeyConfig;
}

interface EncryptedBlob {
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface VaultOptions {
  storage: StorageLike;
  iterations?: number;
  now?: () => number;
  crypto?: Crypto;
  randomId?: () => string;
}

export type VaultState = "empty" | "locked" | "unlocked";

function vaultCorrupt(): KeyrigError {
  return KeyrigError.fromCategory("invalid_request", {
    code: "vault_corrupt",
    message: "keyrig cannot read the key vault. The data is damaged.",
    action: "check_settings",
  });
}

function vaultWriteFailed(): KeyrigError {
  return KeyrigError.fromCategory("invalid_request", {
    code: "storage_write_failed",
    message: "keyrig cannot save the key vault. The browser storage is full or blocked.",
    action: "check_settings",
  });
}

function vaultConflict(): KeyrigError {
  return KeyrigError.fromCategory("invalid_request", {
    code: "vault_conflict",
    message: "Another tab changed the key vault. Sign in again to read the newest keys.",
    action: "retry",
  });
}

/** Only a record with every field is safe to load. A bad record is corruption. */
function readKeyRecord(value: unknown): KeyRecord | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const item = value as Partial<KeyRecord>;
  if (
    typeof item.id !== "string" ||
    typeof item.label !== "string" ||
    typeof item.providerId !== "string" ||
    typeof item.secret !== "string" ||
    typeof item.last4 !== "string" ||
    typeof item.createdAt !== "string"
  ) {
    return null;
  }
  if (item.lastUsedAt !== undefined && typeof item.lastUsedAt !== "string") {
    return null;
  }
  if (item.projectId !== undefined && typeof item.projectId !== "string") {
    return null;
  }
  if (item.pool !== undefined && (item.pool === null || typeof item.pool !== "object")) {
    return null;
  }
  return item as KeyRecord;
}

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text);
}

function fromBase64(value: string): Uint8Array {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

function hasBase64Length(value: string, bytes: number): boolean {
  try {
    return fromBase64(value).length === bytes;
  } catch {
    return false;
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export class KeyVault {
  readonly #storage: StorageLike;
  readonly #iterations: number;
  readonly #now: () => number;
  readonly #crypto: Crypto;
  readonly #randomId: () => string;

  #state: VaultState;
  #items: KeyRecord[] | null = null;
  #key: CryptoKey | null = null;
  #salt: Uint8Array | null = null;
  /**
   * KS-02: the work factor of the key in memory. persist() writes this value,
   * so an unlock at another count can never make the next write unreadable.
   */
  #activeIterations: number | null = null;
  /** B8: the generation that this tab read. A later write must match it. */
  #generation: number | null = null;

  constructor(options: VaultOptions) {
    this.#storage = options.storage;
    this.#iterations = options.iterations ?? PBKDF2_ITERATIONS;
    this.#now = options.now ?? (() => Date.now());
    this.#crypto = options.crypto ?? crypto;
    this.#randomId = options.randomId ?? (() => createId("key_"));
    this.#state = this.#readBlob() ? "locked" : "empty";
  }

  get state(): VaultState {
    return this.#state;
  }

  isUnlocked(): boolean {
    return this.#state === "unlocked";
  }

  /**
   * The encrypted record as stored. It holds the ciphertext, the salt and the
   * IV, never a plain key. The export uses this to move a vault to a new address.
   */
  exportRecord(): string | null {
    try {
      return this.#storage.getItem(VAULT_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  /**
   * True when a vault record is present, even if this build cannot read it.
   * The account layer uses this to refuse a second account for the name.
   */
  hasStoredVault(): boolean {
    try {
      return this.#storage.getItem(VAULT_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  }

  /** Create the vault. The passphrase is not stored. */
  async create(passphrase: string): Promise<void> {
    this.#checkPassphrase(passphrase, "create");
    if (this.#state !== "empty") {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_exists",
        message: "The key vault already exists. Unlock it with the passphrase.",
      });
    }
    // A record that this build cannot read is not an empty slot. Never overwrite it.
    if (this.hasStoredVault()) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_corrupt",
        message: "keyrig found a key vault that it cannot read. It will not replace the vault. Keep a copy of this browser profile and ask for help.",
        action: "check_settings",
      });
    }
    this.#salt = this.#crypto.getRandomValues(new Uint8Array(16));
    this.#key = await this.#deriveKey(passphrase, this.#salt);
    this.#activeIterations = this.#iterations;
    this.#generation = this.#readGeneration();
    this.#items = [];
    this.#state = "unlocked";
    await this.persist();
  }

  async unlock(passphrase: string): Promise<void> {
    const blob = this.#readBlob();
    if (!blob) {
      if (this.hasStoredVault()) {
        throw vaultCorrupt();
      }
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_missing",
        message: "keyrig has no key vault. Create one with a passphrase.",
      });
    }
    let salt: Uint8Array;
    let iv: Uint8Array;
    let ciphertext: Uint8Array;
    try {
      salt = fromBase64(blob.salt);
      iv = fromBase64(blob.iv);
      ciphertext = fromBase64(blob.ciphertext);
    } catch {
      throw vaultCorrupt();
    }
    // KS-02: read the work factor from the record, so an imported vault still
    // opens. A count outside the range is an error, never a fallback.
    if (!isSupportedWorkFactor(blob.iterations)) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_work_factor_unsupported",
        message: `The key vault uses a work factor that keyrig does not accept (${String(blob.iterations)}). The accepted range is ${MIN_PBKDF2_ITERATIONS} to ${MAX_PBKDF2_ITERATIONS}.`,
        action: "check_settings",
      });
    }
    const iterations = blob.iterations;
    const key = await this.#deriveKey(passphrase, salt, iterations);
    let plaintext: ArrayBuffer;
    try {
      plaintext = await this.#crypto.subtle.decrypt(
        { name: "AES-GCM", iv: toArrayBuffer(iv) },
        key,
        toArrayBuffer(ciphertext),
      );
    } catch {
      throw KeyrigError.fromCategory("auth", {
        code: "vault_wrong_passphrase",
        message: "The passphrase is not correct. Try again.",
        action: "retry",
      });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(plaintext));
    } catch {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_corrupt",
        message: "keyrig cannot read the key vault. The data is damaged.",
        action: "check_settings",
      });
    }
    if (!Array.isArray(parsed)) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "vault_corrupt",
        message: "keyrig cannot read the key vault. The data is damaged.",
        action: "check_settings",
      });
    }

    const records = parsed.map(readKeyRecord);
    if (records.some((item) => item === null)) {
      throw vaultCorrupt();
    }
    this.#items = records as KeyRecord[];
    this.#key = key;
    this.#salt = salt;
    this.#activeIterations = iterations;
    this.#generation = this.#readGeneration();
    this.#state = "unlocked";

    // KS-02: move an old vault to the current default at unlock time, before
    // the first later write. The same salt keeps the same passphrase check.
    if (iterations < this.#iterations) {
      this.#key = await this.#deriveKey(passphrase, salt, this.#iterations);
      this.#activeIterations = this.#iterations;
      await this.persist();
    }
  }

  lock(): void {
    this.#items = null;
    this.#key = null;
    this.#activeIterations = null;
    this.#generation = null;
    this.#state = this.#readBlob() ? "locked" : "empty";
  }

  /** KS-04: list the key labels and the last four characters. Never list a secret. */
  listKeys(filter: { providerId?: string; projectId?: string } = {}): KeyView[] {
    return this.#requireItems()
      .filter((item) => item.providerId !== AUX_PROVIDER_ID)
      .filter((item) => filter.providerId === undefined || item.providerId === filter.providerId)
      .filter((item) => filter.projectId === undefined || item.projectId === filter.projectId)
      .map((item) => this.#view(item));
  }

  getKeyView(id: string): KeyView | undefined {
    const item = this.#requireItems().find(
      (candidate) => candidate.id === id && candidate.providerId !== AUX_PROVIDER_ID,
    );
    return item ? this.#view(item) : undefined;
  }

  /** The caller uses the secret for one request. It never writes the secret. */
  getSecret(id: string): string | undefined {
    return this.#requireItems().find((item) => item.id === id)?.secret;
  }

  /**
   * Keep a secret that is not a provider key inside the encrypted blob. The
   * GitHub token uses this path, so the token is never plain text in storage.
   */
  async saveInternalSecret(name: string, secret: string): Promise<void> {
    const items = this.#requireItems();
    const id = `aux:${name}`;
    const value = secret.trim();
    const existing = items.find((item) => item.id === id);
    await this.#commit(() => {
      if (existing) {
        existing.secret = value;
        existing.last4 = value.slice(-4);
      } else {
        items.push({
          id,
          label: `secret:${name}`,
          providerId: AUX_PROVIDER_ID,
          secret: value,
          last4: value.slice(-4),
          createdAt: new Date(this.#now()).toISOString(),
        });
      }
    });
  }

  /** null when the vault is locked or the secret is absent. */
  readInternalSecret(name: string): string | null {
    if (this.#state !== "unlocked" || this.#items === null) {
      return null;
    }
    return this.#items.find((item) => item.id === `aux:${name}`)?.secret ?? null;
  }

  hasInternalSecret(name: string): boolean {
    return this.readInternalSecret(name) !== null;
  }

  async clearInternalSecret(name: string): Promise<void> {
    const items = this.#requireItems();
    const index = items.findIndex((item) => item.id === `aux:${name}`);
    if (index === -1) {
      return;
    }
    await this.#commit(() => {
      items.splice(index, 1);
    });
  }

  async addKey(input: KeyInput): Promise<KeyView> {
    const items = this.#requireItems();
    this.#validateInput(input);
    if (items.some((item) => item.label.trim().toLowerCase() === input.label.trim().toLowerCase())) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "duplicate_key_label",
        message: "Another key has this label. Use a different label.",
        action: "check_settings",
      });
    }
    const secret = input.secret.trim();
    const record: KeyRecord = {
      id: this.#randomId(),
      label: input.label.trim(),
      providerId: input.providerId,
      secret,
      last4: secret.slice(-4),
      createdAt: new Date(this.#now()).toISOString(),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
    };
    return this.#commit(() => {
      items.push(record);
      return this.#view(record);
    });
  }

  /**
   * Add a super key. The record holds the member ids and the permissions, not a
   * secret. The encrypted vault stores it beside the normal keys.
   */
  async addSuperKey(input: SuperKeyInput): Promise<KeyView> {
    const items = this.#requireItems();
    this.#validateSuperKeyInput(input);
    const record: KeyRecord = {
      id: this.#randomId(),
      label: input.label.trim(),
      providerId: POOL_PROVIDER_ID,
      secret: "",
      last4: "pool",
      createdAt: new Date(this.#now()).toISOString(),
      pool: normalizeSuperKeyConfig(input.config),
    };
    return this.#commit(() => {
      items.push(record);
      return this.#view(record);
    });
  }

  /** Change the label or the permissions of a super key. Its id does not change. */
  async updateSuperKey(id: string, input: SuperKeyUpdate): Promise<KeyView> {
    const items = this.#requireItems();
    const item = items.find((candidate) => candidate.id === id);
    if (!item || item.providerId !== POOL_PROVIDER_ID) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "pool_not_found",
        message: "keyrig cannot find this super key.",
        action: "check_key",
      });
    }
    return this.#commit(() => {
      if (input.label !== undefined) {
        this.#validateLabel(input.label);
        const duplicate = items.some(
          (candidate) =>
            candidate.id !== id && candidate.label.trim().toLowerCase() === input.label?.trim().toLowerCase(),
        );
        if (duplicate) {
          throw KeyrigError.fromCategory("invalid_request", {
            code: "duplicate_key_label",
            message: "Another key has this label. Use a different label.",
            action: "check_settings",
          });
        }
        item.label = input.label.trim();
      }
      if (input.config !== undefined) {
        this.#validateSuperKeyConfig(input.config);
        item.pool = normalizeSuperKeyConfig(input.config);
      }
      return this.#view(item);
    });
  }

  /** KS-05: replace a key without a change to open chats. The id does not change. */
  async replaceSecret(id: string, secret: string): Promise<KeyView> {
    const items = this.#requireItems();
    const item = items.find((candidate) => candidate.id === id);
    if (!item) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "key_not_found",
        message: "keyrig cannot find this key.",
        action: "check_key",
      });
    }
    if (item.providerId === POOL_PROVIDER_ID) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "pool_has_no_secret",
        message: "A super key has no secret to replace. Edit its members instead.",
        action: "check_key",
      });
    }
    if (typeof secret !== "string" || secret.trim().length < 8) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "key_too_short",
        message: "The key is too short. Paste the full key from the provider.",
        action: "check_key",
      });
    }
    return this.#commit(() => {
      item.secret = secret.trim();
      item.last4 = item.secret.slice(-4);
      return this.#view(item);
    });
  }

  async markUsed(id: string, at: number = this.#now()): Promise<void> {
    const items = this.#requireItems();
    const item = items.find((candidate) => candidate.id === id);
    if (!item) {
      return;
    }
    await this.#commit(() => {
      item.lastUsedAt = new Date(at).toISOString();
    });
  }

  async deleteKey(id: string): Promise<void> {
    const items = this.#requireItems();
    const index = items.findIndex((candidate) => candidate.id === id);
    if (index === -1) {
      return;
    }
    await this.#commit(() => {
      items.splice(index, 1);
    });
  }

  async changePassphrase(current: string, next: string): Promise<void> {
    this.#checkPassphrase(next, "change");
    const blob = this.#readBlob();
    if (!blob) {
      this.#state = "empty";
      await this.create(next);
      return;
    }
    await this.unlock(current);
    this.#salt = this.#crypto.getRandomValues(new Uint8Array(16));
    // KS-02: a new passphrase always uses the build default work factor.
    this.#key = await this.#deriveKey(next, this.#salt, this.#iterations);
    this.#activeIterations = this.#iterations;
    await this.persist();
  }

  /** B8: restore the records when a write fails, so memory and storage agree. */
  async #commit<T>(change: () => T): Promise<T> {
    const items = this.#requireItems();
    const snapshot = items.map((item) => ({ ...item }));
    try {
      const result = change();
      await this.persist();
      return result;
    } catch (error) {
      items.length = 0;
      items.push(...snapshot);
      throw error;
    }
  }

  /** Encrypt the key records and write the blob. The plain data never reaches storage. */
  async persist(): Promise<void> {
    const items = this.#requireItems();
    const key = this.#key;
    const salt = this.#salt;
    if (!key || !salt) {
      throw KeyrigError.fromCategory("auth", {
        code: "vault_locked",
        message: "Unlock the key vault first.",
      });
    }
    // B8: refuse a stale write. Another tab moves the counter with its write.
    const storedGeneration = this.#readGeneration();
    if (this.#generation !== null && storedGeneration !== this.#generation) {
      throw vaultConflict();
    }
    const iv = this.#crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await this.#crypto.subtle.encrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      new TextEncoder().encode(JSON.stringify(items)),
    );
    const blob: EncryptedBlob = {
      version: 1,
      kdf: "PBKDF2-SHA256",
      iterations: this.#activeIterations ?? this.#iterations,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(ciphertext)),
    };
    // B8: another tab can write while this tab encrypts. Read the counter again
    // just before the write. No await runs between this check and the write.
    if (this.#readGeneration() !== storedGeneration) {
      throw vaultConflict();
    }
    // B8: move the counter first. A stale tab then sees the new value and stops
    // before it can replace this blob. If the blob write fails, put the counter
    // back, so storage and memory stay in step and another tab is not blocked.
    const nextGeneration = storedGeneration + 1;
    try {
      this.#storage.setItem(VAULT_GENERATION_KEY, String(nextGeneration));
    } catch {
      throw vaultWriteFailed();
    }
    try {
      this.#storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(createDocument(VAULT_SCHEMA_VERSION, blob)));
    } catch {
      // Only this write may put the counter back. When another tab moved it,
      // keep our value and let the next write stop at the conflict check.
      try {
        if (this.#readGeneration() === nextGeneration) {
          this.#storage.setItem(VAULT_GENERATION_KEY, String(storedGeneration));
        } else {
          this.#generation = nextGeneration;
        }
      } catch {
        this.#generation = nextGeneration;
      }
      throw vaultWriteFailed();
    }
    this.#generation = nextGeneration;
  }

  #readGeneration(): number {
    try {
      const raw = this.#storage.getItem(VAULT_GENERATION_KEY);
      const value = raw === null ? 1 : Number(raw);
      return Number.isInteger(value) && value >= 1 ? value : 1;
    } catch {
      return 1;
    }
  }

  #view(item: KeyRecord): KeyView {
    return {
      id: item.id,
      label: item.label,
      providerId: item.providerId,
      last4: item.last4,
      createdAt: item.createdAt,
      ...(item.lastUsedAt !== undefined ? { lastUsedAt: item.lastUsedAt } : {}),
      ...(item.projectId !== undefined ? { projectId: item.projectId } : {}),
      ...(item.pool !== undefined && isSuperKeyConfig(item.pool)
        ? { pool: normalizeSuperKeyConfig(item.pool) }
        : {}),
    };
  }

  #validateLabel(label: string): void {
    if (typeof label !== "string" || label.trim().length === 0) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "missing_key_label",
        message: "Add a label for the key.",
        action: "check_settings",
      });
    }
  }

  #validateSuperKeyConfig(config: SuperKeyConfig): void {
    if (!isSuperKeyConfig(config) || normalizeSuperKeyConfig(config).members.length === 0) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "pool_needs_member",
        message: "Add at least one saved key to the super key.",
        action: "check_settings",
      });
    }
  }

  #validateSuperKeyInput(input: SuperKeyInput): void {
    this.#validateLabel(input.label);
    if (
      this.#requireItems().some(
        (item) => item.label.trim().toLowerCase() === input.label.trim().toLowerCase(),
      )
    ) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "duplicate_key_label",
        message: "Another key has this label. Use a different label.",
        action: "check_settings",
      });
    }
    this.#validateSuperKeyConfig(input.config);
  }

  #requireItems(): KeyRecord[] {
    if (this.#state !== "unlocked" || this.#items === null) {
      throw KeyrigError.fromCategory("auth", {
        code: "vault_locked",
        message: "Unlock the key vault first.",
      });
    }
    return this.#items;
  }

  #validateInput(input: KeyInput): void {
    if (input.providerId === POOL_PROVIDER_ID) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "pool_provider_reserved",
        message: "Use the Super keys tab to add a super key.",
        action: "check_settings",
      });
    }
    if (typeof input.label !== "string" || input.label.trim().length === 0) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "missing_key_label",
        message: "Add a label for the key.",
        action: "check_settings",
      });
    }
    if (typeof input.secret !== "string" || input.secret.trim().length < 8) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "key_too_short",
        message: "The key is too short. Paste the full key from the provider.",
        action: "check_key",
      });
    }
    if (typeof input.providerId !== "string" || input.providerId.length === 0) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "missing_provider",
        message: "Choose a provider for the key.",
        action: "check_settings",
      });
    }
  }

  #checkPassphrase(passphrase: string, action: "create" | "change"): void {
    if (typeof passphrase !== "string" || passphrase.length < 8) {
      throw KeyrigError.fromCategory("invalid_request", {
        code: "passphrase_too_short",
        message:
          action === "create"
            ? "Use a passphrase of 8 characters or more."
            : "Use a new passphrase of 8 characters or more.",
        action: "check_settings",
      });
    }
  }

  async #deriveKey(passphrase: string, salt: Uint8Array, iterations: number = this.#iterations): Promise<CryptoKey> {
    const material = await this.#crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(passphrase),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return this.#crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: toArrayBuffer(salt),
        iterations,
        hash: "SHA-256",
      },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }

  #readBlob(): EncryptedBlob | null {
    let raw: string | null;
    try {
      raw = this.#storage.getItem(VAULT_STORAGE_KEY);
    } catch {
      return null;
    }
    if (!raw) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isVersionedDocument(parsed) || parsed.schemaVersion !== VAULT_SCHEMA_VERSION) {
        return null;
      }
      const blob = parsed.data as EncryptedBlob;
      if (
        blob === null ||
        typeof blob !== "object" ||
        blob.version !== 1 ||
        blob.kdf !== "PBKDF2-SHA256" ||
        typeof blob.ciphertext !== "string" ||
        typeof blob.salt !== "string" ||
        typeof blob.iv !== "string" ||
        !hasBase64Length(blob.salt, 16) ||
        !hasBase64Length(blob.iv, 12)
      ) {
        return null;
      }
      return blob;
    } catch {
      return null;
    }
  }
}
