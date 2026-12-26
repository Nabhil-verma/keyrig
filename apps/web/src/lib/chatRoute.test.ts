import { BUILTIN_MANIFESTS, requiresApiKey, type ProviderManifest } from "@keyrig/providers";
import type { KeyView } from "@keyrig/core";
import { describe, expect, it } from "vitest";
import { resolveRestoredRoute } from "./chatRoute";

function manifest(id: string): ProviderManifest {
  const found = BUILTIN_MANIFESTS.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`missing manifest ${id}`);
  }
  return found;
}

function key(providerId: string, id = "key-1"): KeyView {
  return {
    id,
    label: "saved key",
    providerId,
    last4: "1234",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("N-02 only an api-key provider needs a key", () => {
  it("treats optional and keyless providers as keyless", () => {
    expect(requiresApiKey(manifest("openai"))).toBe(true);
    for (const id of ["keyrig-hosted", "ollama", "lmstudio", "openai-compatible"]) {
      expect(requiresApiKey(manifest(id)), id).toBe(false);
    }
  });
});

describe("N-03 restore a saved route without a saved key when the provider allows it", () => {
  it("restores a keyless provider with an empty key id", () => {
    const target = resolveRestoredRoute(
      { providerId: "keyrig-hosted", modelId: "@cf/meta/llama-3.1-8b-instruct-fp8", keyId: "", baseUrl: "" },
      BUILTIN_MANIFESTS,
      [],
    );
    expect(target.providerId).toBe("keyrig-hosted");
    expect(target.modelId).toBe("@cf/meta/llama-3.1-8b-instruct-fp8");
    expect(target.keyId).toBe("");
  });

  it("restores an optional provider even when its old key is gone", () => {
    const target = resolveRestoredRoute(
      { providerId: "lmstudio", modelId: "local-model", keyId: "deleted-key", baseUrl: "" },
      BUILTIN_MANIFESTS,
      [],
    );
    expect(target.providerId).toBe("lmstudio");
    expect(target.modelId).toBe("local-model");
    expect(target.keyId).toBe("");
    expect(target.baseUrl).toBe("");
  });

  it("still needs the saved key for an api-key provider", () => {
    const target = resolveRestoredRoute(
      { providerId: "anthropic", modelId: "claude-sonnet-4-5", keyId: "missing", baseUrl: "" },
      BUILTIN_MANIFESTS,
      [],
    );
    const first = manifest("openai");
    expect(target.providerId).toBe(first.id);
    expect(target.modelId).toBe(first.defaultModel);
  });

  it("keeps the saved key and base URL when they are valid", () => {
    const target = resolveRestoredRoute(
      {
        providerId: "openai-compatible",
        modelId: "local-model",
        keyId: "key-1",
        baseUrl: "http://127.0.0.1:8000/v1",
      },
      BUILTIN_MANIFESTS,
      [key("openai-compatible")],
    );
    expect(target.providerId).toBe("openai-compatible");
    expect(target.keyId).toBe("key-1");
    expect(target.baseUrl).toBe("http://127.0.0.1:8000/v1");
  });
});
