import { describe, expect, it } from "vitest";
import { FALLBACK_SCENE_COLOURS, normaliseColour, observeSceneTheme, readSceneColours } from "./sceneTheme";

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

  it("BR-01 turns a color(srgb) value into a colour that three.js reads", () => {
    expect(normaliseColour("color(srgb 0.82 0.723529 0.247608)")).toBe("rgb(209, 184, 63)");
    expect(normaliseColour("color(srgb 1 1 1 / 0.5)")).toBe("rgba(255, 255, 255, 0.5)");
    expect(normaliseColour("color(srgb 1.2 -0.2 0.5)")).toBe("rgb(255, 0, 128)");
    expect(normaliseColour("#7cf5c4")).toBe("#7cf5c4");
    expect(normaliseColour("rgb(10, 20, 30)")).toBe("rgb(10, 20, 30)");
  });
});
