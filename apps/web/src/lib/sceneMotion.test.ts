import { afterEach, describe, expect, it, vi } from "vitest";
import { isSceneMotionReduced, observeSceneMotion, readSceneMotionReduced } from "./sceneMotion";

const stubMotion = (motion: string | undefined, systemReduced: boolean): void => {
  vi.stubGlobal("document", { documentElement: { dataset: motion === undefined ? {} : { motion } } });
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: systemReduced }),
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BR-01 the 3D scenes follow the app and system motion settings", () => {
  it("BR-01 stops scene motion when the app or system reduces motion", () => {
    expect(isSceneMotionReduced("full", false)).toBe(false);
    expect(isSceneMotionReduced("reduced", false)).toBe(true);
    expect(isSceneMotionReduced("full", true)).toBe(true);
    expect(isSceneMotionReduced("reduced", true)).toBe(true);
    expect(isSceneMotionReduced(undefined, false)).toBe(false);
  });

  it("BR-01 reads the app Motion setting and the system preference", () => {
    stubMotion("full", false);
    expect(readSceneMotionReduced()).toBe(false);
    stubMotion("reduced", false);
    expect(readSceneMotionReduced()).toBe(true);
    stubMotion("full", true);
    expect(readSceneMotionReduced()).toBe(true);
    stubMotion(undefined, false);
    expect(readSceneMotionReduced()).toBe(false);
  });

  it("BR-01 reads no reduced motion without a document or matchMedia", () => {
    expect(readSceneMotionReduced()).toBe(false);
    vi.stubGlobal("document", { documentElement: { dataset: {} } });
    vi.stubGlobal("window", {});
    expect(readSceneMotionReduced()).toBe(false);
    const stop = observeSceneMotion(() => {});
    expect(typeof stop).toBe("function");
    stop();
  });

  it("BR-01 observes the app Motion attribute and the system preference", () => {
    const callbacks: { mutation: (() => void) | null; media: (() => void) | null } = {
      mutation: null,
      media: null,
    };
    class FakeObserver {
      constructor(callback: () => void) {
        callbacks.mutation = callback;
      }
      observe(): void {}
      disconnect(): void {
        callbacks.mutation = null;
      }
    }
    const query = {
      matches: false,
      addEventListener: (_event: string, callback: () => void) => {
        callbacks.media = callback;
      },
      removeEventListener: () => {
        callbacks.media = null;
      },
    };
    vi.stubGlobal("MutationObserver", FakeObserver);
    vi.stubGlobal("document", { documentElement: { dataset: { motion: "full" } } });
    vi.stubGlobal("window", { matchMedia: () => query });

    const onChange = vi.fn();
    const stop = observeSceneMotion(onChange);
    expect(callbacks.mutation).not.toBeNull();
    expect(callbacks.media).not.toBeNull();
    callbacks.mutation?.();
    expect(onChange).toHaveBeenCalledTimes(1);
    callbacks.media?.();
    expect(onChange).toHaveBeenCalledTimes(2);
    stop();
    expect(callbacks.mutation).toBeNull();
    expect(callbacks.media).toBeNull();
  });
});
