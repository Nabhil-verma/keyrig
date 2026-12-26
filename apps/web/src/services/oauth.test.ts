import { afterEach, describe, expect, it, vi } from "vitest";

interface FakeScript {
  src: string;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  removed: boolean;
  remove(): void;
}

function installDom(plans: Array<"fail" | "missing" | "ok">) {
  const scripts: FakeScript[] = [];
  const win: Record<string, unknown> = {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  };
  const api = {
    initialize(config: { callback: (response: { credential?: string }) => void }) {
      config.callback({ credential: "google-id-token" });
    },
    prompt() {},
  };
  const document = {
    createElement(): FakeScript {
      const script: FakeScript = {
        src: "",
        onload: null,
        onerror: null,
        removed: false,
        remove() {
          script.removed = true;
          const index = scripts.indexOf(script);
          if (index >= 0) {
            scripts.splice(index, 1);
          }
        },
      };
      return script;
    },
    head: {
      appendChild(script: FakeScript) {
        scripts.push(script);
        queueMicrotask(() => {
          const plan = plans.shift() ?? "ok";
          if (plan === "fail") {
            script.onerror?.();
            return;
          }
          if (plan === "ok") {
            win.google = { accounts: { id: api } };
          }
          script.onload?.();
        });
      },
    },
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", document);
  return { scripts };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("N-08 a failed Google script load can retry", () => {
  it("removes a failed script and retries on the next call", async () => {
    vi.resetModules();
    const { scripts } = installDom(["fail", "ok"]);
    const { requestGoogleIdToken } = await import("./oauth");

    const first = await requestGoogleIdToken("client-id").catch((error: unknown) => error);
    expect((first as Error).message).toMatch(/cannot load the Google script/);
    expect(scripts).toHaveLength(0);

    expect(await requestGoogleIdToken("client-id")).toBe("google-id-token");
    expect(scripts).toHaveLength(1);
  });

  it("retries when a loaded script has no Google API", async () => {
    vi.resetModules();
    const { scripts } = installDom(["missing", "ok"]);
    const { requestGoogleIdToken } = await import("./oauth");

    const first = await requestGoogleIdToken("client-id").catch((error: unknown) => error);
    expect((first as Error).message).toMatch(/did not start/);
    expect(scripts).toHaveLength(0);

    expect(await requestGoogleIdToken("client-id")).toBe("google-id-token");
    expect(scripts).toHaveLength(1);
  });

  it("reuses the loaded API without another script", async () => {
    vi.resetModules();
    const { scripts } = installDom(["ok"]);
    const { requestGoogleIdToken } = await import("./oauth");

    expect(await requestGoogleIdToken("client-id")).toBe("google-id-token");
    expect(await requestGoogleIdToken("client-id")).toBe("google-id-token");
    expect(scripts).toHaveLength(1);
  });
});
