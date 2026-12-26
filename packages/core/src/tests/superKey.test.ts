import { createMemoryStorage } from "@keyrig/shared";
import { BUILTIN_MANIFESTS, type ProviderManifest } from "@keyrig/providers";
import { beforeEach, describe, expect, it } from "vitest";
import { sendChat } from "../chat/chat";
import { createUsageBus } from "../chat/usage";
import {
  DEFAULT_SUPER_KEY_PERMISSIONS,
  POOL_PROVIDER_ID,
  normalizeSuperKeyConfig,
  poolMemberModel,
  preservedMemberModels,
  resetPoolCooldowns,
  sortPoolCandidates,
  type PoolCandidate,
  type SuperKeyConfig,
  type SuperKeyPermissions,
} from "../keys/superKey";
import { KeyVault } from "../keys/vault";

const PASSPHRASE = "correct horse battery staple";
const OPENAI_KEY = "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
const ANTHROPIC_KEY = "sk-ant-api03-abcdefghijklmnopqrstu";
const openai = BUILTIN_MANIFESTS.find((manifest) => manifest.id === "openai") as ProviderManifest;
const anthropic = BUILTIN_MANIFESTS.find(
  (manifest) => manifest.id === "anthropic",
) as ProviderManifest;
const poolManifest = BUILTIN_MANIFESTS.find(
  (manifest) => manifest.id === POOL_PROVIDER_ID,
) as ProviderManifest;
const ANTHROPIC_SSE = [
  `event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","usage":{"input_tokens":100,"cache_read_input_tokens":0,"cache_creation_input_tokens":0}}}\n\n`,
  `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}\n\n`,
  `event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":42}}\n\n`,
  `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
].join("");
const CUSTOM_SSE = [
  'data: {"id":"chatcmpl-pool-1","choices":[{"delta":{"content":"Hello from the custom endpoint."},"finish_reason":null}]}\n\n',
  'data: {"id":"chatcmpl-pool-1","choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10}}\n\n',
  "data: [DONE]\n\n",
].join("");

function config(
  members: SuperKeyConfig["members"],
  permissions: Partial<SuperKeyPermissions> = {},
): SuperKeyConfig {
  return {
    enabled: true,
    strategy: "priority",
    members,
    permissions: { ...DEFAULT_SUPER_KEY_PERMISSIONS, ...permissions },
  };
}

async function context(permissions: Partial<SuperKeyPermissions> = {}) {
  const vault = new KeyVault({ storage: createMemoryStorage(), iterations: 1000 });
  await vault.create(PASSPHRASE);
  const openaiKey = await vault.addKey({
    label: "openai key",
    providerId: "openai",
    secret: OPENAI_KEY,
  });
  const anthropicKey = await vault.addKey({
    label: "anthropic key",
    providerId: "anthropic",
    secret: ANTHROPIC_KEY,
  });
  const pool = await vault.addSuperKey({
    label: "my super key",
    config: config(
      [
        { keyId: openaiKey.id, providerId: "openai", priority: 0, models: "all" },
        { keyId: anthropicKey.id, providerId: "anthropic", priority: 1, models: "all" },
      ],
      permissions,
    ),
  });
  return { vault, openaiKey, anthropicKey, pool };
}

function failoverFetch() {
  const calls: string[] = [];
  const fetchImpl = (async (input: unknown) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("api.openai.com")) {
      return new Response(JSON.stringify({ error: { message: "Rate limit" } }), {
        status: 429,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(ANTHROPIC_SSE, { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const pricingFor = (providerId: string) =>
  providerId === "anthropic" ? { input: 3, output: 15 } : undefined;

beforeEach(() => {
  resetPoolCooldowns();
});

describe("a native super key", () => {
  it("stores the member list in the encrypted vault and holds no secret", async () => {
    const { vault, pool, openaiKey } = await context();
    const view = vault.getKeyView(pool.id);
    expect(view?.providerId).toBe(POOL_PROVIDER_ID);
    expect(view?.pool?.members[0]?.keyId).toBe(openaiKey.id);
    expect(view?.last4).toBe("pool");
    expect(vault.getSecret(pool.id)).toBe("");
    expect(JSON.stringify(view)).not.toContain(OPENAI_KEY);
    expect(JSON.stringify(view)).not.toContain("sk-ant");
  });

  it("updates the label and permissions without a change to the id", async () => {
    const { vault, pool } = await context();
    const next = await vault.updateSuperKey(pool.id, {
      label: "new name",
      config: config([{ keyId: pool.id, providerId: "openai", priority: 0, models: "all" }]),
    });
    expect(next.id).toBe(pool.id);
    expect(next.label).toBe("new name");
    expect(vault.getKeyView(pool.id)?.pool?.members.length).toBe(1);
  });

  it("refuses a normal key for the pool provider and a secret replacement for a pool", async () => {
    const { vault, pool } = await context();
    await expect(
      vault.addKey({ label: "bad", providerId: POOL_PROVIDER_ID, secret: OPENAI_KEY }),
    ).rejects.toMatchObject({ code: "pool_provider_reserved" });
    await expect(vault.replaceSecret(pool.id, OPENAI_KEY)).rejects.toMatchObject({
      code: "pool_has_no_secret",
    });
  });

  it("fails over to the next member after a rate limit", async () => {
    const { vault, pool, openaiKey, anthropicKey } = await context();
    const bus = createUsageBus();
    const { calls, fetchImpl } = failoverFetch();

    const outcome = await sendChat({
      vault,
      keyId: pool.id,
      manifest: poolManifest,
      model: "auto",
      messages: [{ role: "user", content: "Hello" }],
      manifests: BUILTIN_MANIFESTS,
      role: "member",
      pricingFor,
      bus,
      fetchImpl,
    });

    expect(outcome.result.text).toBe("Hi");
    expect(outcome.providerId).toBe("anthropic");
    expect(outcome.poolId).toBe(pool.id);
    expect(outcome.key?.label).toBe("anthropic key");
    expect(calls[0]).toContain("api.openai.com");
    expect(calls[1]).toContain("api.anthropic.com");
    expect(outcome.usageEvent.poolId).toBe(pool.id);
    expect(outcome.usageEvent.providerId).toBe("anthropic");
    expect(outcome.cost.pricingKnown).toBe(true);
    expect(vault.getKeyView(openaiKey.id)?.lastUsedAt).toBeUndefined();
    expect(vault.getKeyView(anthropicKey.id)?.lastUsedAt).toBeDefined();
    expect(vault.getKeyView(pool.id)?.lastUsedAt).toBeDefined();
    expect(bus.history()).toHaveLength(1);
  });

  it("sends a member request to the base URL of that member", async () => {
    const vault = new KeyVault({ storage: createMemoryStorage(), iterations: 1000 });
    await vault.create(PASSPHRASE);
    const key = await vault.addKey({
      label: "local endpoint",
      providerId: "openai-compatible",
      secret: OPENAI_KEY,
    });
    const pool = await vault.addSuperKey({
      label: "custom route",
      config: config([
        {
          keyId: key.id,
          providerId: "openai-compatible",
          priority: 0,
          models: ["local-model"],
          baseUrl: "http://127.0.0.1:8787/v1",
        },
      ]),
    });
    const calls: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      calls.push(String(input));
      return new Response(CUSTOM_SSE, { status: 200 });
    }) as unknown as typeof fetch;

    const outcome = await sendChat({
      vault,
      keyId: pool.id,
      manifest: poolManifest,
      model: "auto",
      messages: [{ role: "user", content: "Hello" }],
      manifests: BUILTIN_MANIFESTS,
      role: "member",
      fetchImpl,
    });

    expect(outcome.result.text).toBe("Hello from the custom endpoint.");
    expect(outcome.providerId).toBe("openai-compatible");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBe("http://127.0.0.1:8787/v1/chat/completions");
  });

  it("keeps a failed member out of the next request for a short time", async () => {
    const { vault, pool } = await context();
    const { calls, fetchImpl } = failoverFetch();
    const send = () =>
      sendChat({
        vault,
        keyId: pool.id,
        manifest: poolManifest,
        model: "auto",
        messages: [{ role: "user", content: "Hello" }],
        manifests: BUILTIN_MANIFESTS,
        role: "member",
        pricingFor,
        fetchImpl,
      });

    await send();
    await send();
    expect(calls).toHaveLength(3);
    expect(calls[2]).toContain("api.anthropic.com");
  });

  it("sends an explicit model only to a provider whose catalog lists it", async () => {
    const { vault, pool } = await context();
    const calls: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      calls.push(String(input));
      return new Response(ANTHROPIC_SSE, { status: 200 });
    }) as unknown as typeof fetch;

    const outcome = await sendChat({
      vault,
      keyId: pool.id,
      manifest: poolManifest,
      model: "claude-sonnet-4-5",
      messages: [{ role: "user", content: "Hello" }],
      manifests: BUILTIN_MANIFESTS,
      role: "member",
      pricingFor,
      modelIdsForProvider: (providerId) =>
        providerId === "anthropic" ? ["claude-sonnet-4-5"] : ["gpt-5.4"],
      fetchImpl,
    });

    expect(outcome.providerId).toBe("anthropic");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("api.anthropic.com");
  });

  it("blocks a request that the model permission does not allow", async () => {
    const { vault, pool } = await context({ modelIds: ["claude-sonnet-4-5"] });
    await expect(
      sendChat({
        vault,
        keyId: pool.id,
        manifest: poolManifest,
        model: "gpt-5.4",
        messages: [{ role: "user", content: "Hello" }],
        manifests: BUILTIN_MANIFESTS,
        role: "member",
        fetchImpl: failoverFetch().fetchImpl,
      }),
    ).rejects.toMatchObject({ code: "pool_no_candidates" });
  });

  it("blocks tools, images, roles, expiry, a disabled key and the daily limits", async () => {
    const cases: Array<{ permissions: Partial<SuperKeyPermissions>; code: string; options?: object }> = [
      { permissions: { tools: false }, code: "pool_tools_forbidden", options: { tools: [{ name: "read_file", description: "", parameters: { type: "object", properties: {} } }] } },
      { permissions: { vision: false }, code: "pool_vision_forbidden", options: { messages: [{ role: "user", content: [{ type: "image", mediaType: "image/png", data: "AA==" }] }] } },
      { permissions: { roles: ["owner"] }, code: "pool_role_forbidden" },
      { permissions: { expiresAt: "2020-01-01T00:00:00.000Z" }, code: "pool_expired" },
      { permissions: { dailyCostUsd: 1 }, code: "pool_cost_limit", options: { poolUsage: { costUsd: 2, requests: 1, pricingKnown: true } } },
      { permissions: { dailyRequests: 1 }, code: "pool_request_limit", options: { poolUsage: { costUsd: 0, requests: 2, pricingKnown: true } } },
      { permissions: { dailyRequests: 1 }, code: "pool_usage_missing" },
    ];

    for (const item of cases) {
      const { vault, pool } = await context(item.permissions);
      await expect(
        sendChat({
          vault,
          keyId: pool.id,
          manifest: poolManifest,
          model: "auto",
          messages: [{ role: "user", content: "Hello" }],
          manifests: BUILTIN_MANIFESTS,
          role: "member",
          ...item.options,
          fetchImpl: failoverFetch().fetchImpl,
        }),
      ).rejects.toMatchObject({ code: item.code });
    }
  });

  it("blocks a disabled super key", async () => {
    const { vault, pool } = await context();
    const record = vault.getKeyView(pool.id);
    if (record?.pool === undefined) {
      throw new Error("missing pool");
    }
    await vault.updateSuperKey(pool.id, {
      config: { ...record.pool, enabled: false },
    });
    await expect(
      sendChat({
        vault,
        keyId: pool.id,
        manifest: poolManifest,
        model: "auto",
        messages: [{ role: "user", content: "Hello" }],
        manifests: BUILTIN_MANIFESTS,
        role: "member",
      }),
    ).rejects.toMatchObject({ code: "pool_disabled" });
  });
});

describe("super key helpers", () => {
  it("normalizes an empty record to the safe defaults", () => {
    const value = normalizeSuperKeyConfig({});
    expect(value.enabled).toBe(true);
    expect(value.strategy).toBe("priority");
    expect(value.members).toEqual([]);
    expect(value.permissions.tools).toBe(true);
    expect(value.permissions.dailyCostUsd).toBeNull();
  });

  it("uses the member model list before the provider default for auto", () => {
    expect(poolMemberModel({ keyId: "k", providerId: "openai", priority: 0, models: "all" }, openai, "auto")).toBe(
      openai.defaultModel,
    );
    expect(
      poolMemberModel(
        { keyId: "k", providerId: "openai", priority: 0, models: ["one", "two"] },
        openai,
        "auto",
      ),
    ).toBe("one");
    expect(
      poolMemberModel(
        { keyId: "k", providerId: "openai", priority: 0, models: ["one"] },
        openai,
        "two",
      ),
    ).toBeNull();
  });

  it("keeps an allowed member base URL and drops a blocked one", () => {
    const allowed = normalizeSuperKeyConfig({
      members: [
        {
          keyId: "k",
          providerId: "openai-compatible",
          priority: 0,
          models: "all",
          baseUrl: " http://127.0.0.1:8787/v1 ",
        },
      ],
    });
    expect(allowed.members[0]?.baseUrl).toBe("http://127.0.0.1:8787/v1");
    const blocked = normalizeSuperKeyConfig({
      members: [
        {
          keyId: "k",
          providerId: "openai-compatible",
          priority: 0,
          models: "all",
          baseUrl: "http://169.254.169.254/latest",
        },
      ],
    });
    expect(blocked.members[0]?.baseUrl).toBeUndefined();
    const relative = normalizeSuperKeyConfig({
      members: [
        {
          keyId: "k",
          providerId: "openai-compatible",
          priority: 0,
          models: "all",
          baseUrl: "/v1",
        },
      ],
    });
    expect(relative.members[0]?.baseUrl).toBeUndefined();
  });

  it("orders the candidates by priority, provider turns and price", () => {
    const make = (label: string, providerId: string, priority: number, input: number): PoolCandidate => ({
      member: { keyId: label, providerId, priority, models: "all" },
      key: { id: label, label, providerId },
      manifest: providerId === "openai" ? openai : anthropic,
      model: "m",
      pricing: { input, output: input },
    });
    const list = [make("a", "openai", 0, 5), make("b", "openai", 1, 4), make("c", "anthropic", 2, 1)];
    expect(sortPoolCandidates(list, "priority").map((item) => item.key.label)).toEqual(["a", "b", "c"]);
    expect(sortPoolCandidates(list, "balanced").map((item) => item.key.label)).toEqual(["a", "c", "b"]);
    expect(sortPoolCandidates(list, "cheapest").map((item) => item.key.label)).toEqual(["c", "b", "a"]);
  });
});

describe("super key edits keep member model limits (note 7)", () => {
  it("keeps the saved model list for an existing member", () => {
    const previous = [
      { keyId: "k1", providerId: "openai", priority: 0, models: ["gpt-5.4"] as string[] },
      { keyId: "k2", providerId: "anthropic", priority: 1, models: "all" as const },
    ];
    expect(preservedMemberModels(previous, "k1")).toEqual(["gpt-5.4"]);
    expect(preservedMemberModels(previous, "k2")).toBe("all");
    expect(preservedMemberModels(previous, "new-key")).toBe("all");
    expect(preservedMemberModels(undefined, "k1")).toBe("all");
  });
});
