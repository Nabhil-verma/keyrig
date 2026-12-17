import { describe, expect, it } from "vitest";
import { FALLBACK_SCENE_COLOURS, observeSceneTheme, readSceneColours } from "./sceneTheme";

describe("BR-01 scene token colours", () => {
  it("BR-01 uses the Legacy token values when the DOM is absent", () => {
    expect(readSceneColours()).toEqual(FALLBACK_SCENE_COLOURS);
    expect(FALLBACK_SCENE_COLOURS).toMatchObject({
      key: "#f5b83d",
      keyDeep: "#d9961a",
      link: "#3dd6c6",
      grid: "#272e3b",
      gridSoft: "#1d2430",
    });
  });

  it("BR-01 the theme observer is a no-op without a browser", () => {
    const stop = observeSceneTheme(() => {});
    expect(typeof stop).toBe("function");
    expect(() => stop()).not.toThrow();
  });
});
