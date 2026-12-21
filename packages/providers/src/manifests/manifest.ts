/**
 * PV-02: one manifest for each provider. Provider quirks live here or in one
 * named rule. They do not live in the UI and they do not live in the agent loop.
 */

export type AuthType = "api-key" | "none" | "api-key-optional";

export type WireFormat = "openai-chat" | "anthropic-messages" | "ollama-chat";

export type ReasoningFormat = "openai-reasoning" | "anthropic-thinking" | "ollama-think" | "none";

export interface ProviderAbilities {
  streaming: boolean;
  tools: boolean;
  images: boolean;
  reasoning: boolean;
  promptCache: boolean;
  modelList: boolean;
}

export interface ProviderManifest {
  id: string;
  displayName: string;
  authType: AuthType;
  baseUrl: string;
  defaultModel: string;
  envVars: readonly string[];
  /**
   * KS-03: the key prefixes that this provider issues, from the one table in
   * `@keyrig/shared`. An empty list is the explicit "no known prefix" entry.
   */
  keyPrefixes: readonly string[];
  abilities: ProviderAbilities;
  wireFormat: WireFormat;
  reasoningFormat: ReasoningFormat;
  docsUrl: string;
  /** True for a provider that a user can point at a custom URL (PV-05). */
  supportsCustomBaseUrl: boolean;
  /**
   * A provider whose base URL includes a per-key account id. The key record
   * holds the id in `projectId`. Cloudflare uses this.
   */
  accountIdLabel?: string;
  /** The URL template for an account id. The text `{accountId}` is replaced. */
  accountIdBaseUrl?: string;
  /** The key of the pricing source. "models.dev" means the model catalog. */
  priceSource: string;
  /** PV-02: the wire field for the output limit. The value is a provider quirk. */
  maxTokensField: "max_tokens" | "max_completion_tokens";
  /**
   * An optional message for a network failure that never got an HTTP response.
   * Example: a hosted API that does not allow the browser origin (CORS).
   */
  networkHint?: string;
}

export function getManifest(
  manifests: readonly ProviderManifest[],
  id: string,
): ProviderManifest | undefined {
  return manifests.find((manifest) => manifest.id === id);
}

/** KS-08: the standard environment variable for a provider. */
export function envVarFor(manifest: ProviderManifest): string | undefined {
  return manifest.envVars[0];
}

/** Build the base URL for a provider that needs a per-key account id. */
export function baseUrlForAccount(
  manifest: Pick<ProviderManifest, "accountIdBaseUrl">,
  accountId: string | undefined,
): string | undefined {
  if (manifest.accountIdBaseUrl === undefined) {
    return undefined;
  }
  const id = accountId?.trim() ?? "";
  if (id.length === 0) {
    return undefined;
  }
  return manifest.accountIdBaseUrl.replace("{accountId}", encodeURIComponent(id));
}

/**
 * KS-07: check a custom base URL before the app uses it.
 *
 * The check blocks cloud metadata addresses. It warns about a local or private
 * address, but it allows the address, because Ollama and LM Studio need it.
 */
export interface BaseUrlCheck {
  allowed: boolean;
  warning: string | null;
  reason: "ok" | "blocked-metadata" | "invalid-url" | "insecure-remote";
}

const METADATA_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.goog",
  "100.100.100.200",
  "fd00:ec2::254",
]);

function parseIpv4(host: string): [number, number, number, number] | null {
  const parts = host.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const value = Number(part);
    if (value > 255) {
      return null;
    }
    octets.push(value);
  }
  const [a = 0, b = 0] = octets;
  return [a, b, octets[2] ?? 0, octets[3] ?? 0];
}

function isPrivateHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (name === "localhost" || name.endsWith(".localhost") || name === "::1") {
    return true;
  }
  if (name.includes(":")) {
    // IPv6 unique-local (fc00::/7) and link-local (fe80::/10).
    return /^f[cd][0-9a-f]{2}:/.test(name) || name.startsWith("fe80:");
  }
  const address = parseIpv4(name);
  if (address === null) {
    return false;
  }
  const [a, b] = address;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function checkBaseUrl(rawUrl: string, options: { requireHttps?: boolean } = {}): BaseUrlCheck {
  // A path with one leading slash is same-origin, so it cannot name a host.
  // The hosted model uses this form on every address the app runs on.
  if (rawUrl.startsWith("/") && !rawUrl.startsWith("//") && !rawUrl.includes("\\")) {
    return { allowed: true, warning: null, reason: "ok" };
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { allowed: false, warning: "The base URL is not a valid URL.", reason: "invalid-url" };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {
      allowed: false,
      warning: "The base URL must start with http:// or https://.",
      reason: "invalid-url",
    };
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (METADATA_HOSTS.has(host)) {
    return {
      allowed: false,
      warning: "The base URL points to a cloud metadata address. keyrig blocks this address.",
      reason: "blocked-metadata",
    };
  }

  if (url.protocol === "http:" && !isPrivateHost(host)) {
    return {
      allowed: false,
      warning: "The base URL uses http on a public host. Use https, or use a local address.",
      reason: "insecure-remote",
    };
  }

  if (isPrivateHost(host)) {
    return {
      allowed: true,
      warning: "The base URL points to a local or private address. Make sure you trust this server.",
      reason: "ok",
    };
  }

  if (options.requireHttps === true && url.protocol !== "https:") {
    return { allowed: false, warning: "The base URL must use https.", reason: "insecure-remote" };
  }

  return { allowed: true, warning: null, reason: "ok" };
}

/** Join a base URL and a path without a double slash. */
export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}
