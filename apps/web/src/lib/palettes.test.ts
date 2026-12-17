import { describe, expect, it } from "vitest";
import {
  DEFAULT_PALETTE,
  PALETTES,
  getPalette,
  isDarkOnlyPalette,
  isPaletteId,
  normalizeToggle,
  paletteForKey,
} from "./palettes";

describe("BR-01 the palette list defines nine themes", () => {
  it("lists nine themes with unique ids and Obsidian as the default", () => {
    expect(PALETTES).toHaveLength(9);
    expect(new Set(PALETTES.map((palette) => palette.id)).size).toBe(9);
    expect(DEFAULT_PALETTE).toBe("obsidian");
    expect(getPalette("obsidian").name).toBe("Obsidian");
  });

  it("gives Obsidian and Legacy a light mode and the other themes dark only", () => {
    const light = PALETTES.filter((palette) => palette.modes.includes("light")).map((palette) => palette.id);
    expect(light).toEqual(["obsidian", "legacy"]);
    expect(isDarkOnlyPalette("aurum")).toBe(true);
    expect(isDarkOnlyPalette("obsidian")).toBe(false);
    expect(isPaletteId("tide")).toBe(true);
    expect(isPaletteId("neon")).toBe(false);
  });

  it("keeps only known effect values", () => {
    expect(normalizeToggle("off")).toBe("off");
    expect(normalizeToggle("on")).toBe("on");
    expect(normalizeToggle("maybe")).toBe("on");
  });
});

describe("UX-06 arrow keys move the theme selection", () => {
  it("UX-06 ArrowRight and ArrowDown select the next theme", () => {
    expect(paletteForKey("obsidian", "ArrowRight")).toBe("legacy");
    expect(paletteForKey("aurum", "ArrowDown")).toBe("tide");
  });

  it("UX-06 ArrowLeft and ArrowUp select the previous theme", () => {
    expect(paletteForKey("legacy", "ArrowLeft")).toBe("obsidian");
    expect(paletteForKey("tide", "ArrowUp")).toBe("aurum");
  });

  it("UX-06 the arrow keys wrap at both ends", () => {
    expect(paletteForKey("aurora", "ArrowRight")).toBe("obsidian");
    expect(paletteForKey("obsidian", "ArrowLeft")).toBe("aurora");
    expect(paletteForKey("aurora", "ArrowDown")).toBe("obsidian");
    expect(paletteForKey("obsidian", "ArrowUp")).toBe("aurora");
  });

  it("UX-06 Home and End select the first and last theme", () => {
    expect(paletteForKey("midnight", "Home")).toBe("obsidian");
    expect(paletteForKey("midnight", "End")).toBe("aurora");
  });

  it("UX-06 other keys do not change the theme", () => {
    expect(paletteForKey("obsidian", "Enter")).toBeNull();
    expect(paletteForKey("obsidian", "Tab")).toBeNull();
    expect(paletteForKey("obsidian", "a")).toBeNull();
  });
});
