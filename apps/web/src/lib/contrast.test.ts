import { describe, expect, it } from "vitest";
import { contrastRatio, hasAccentContrast, onAccentColour, shadeHex } from "./contrast";

describe("UX-06 a custom accent must reach 3:1 on the surface", () => {
  it("UX-06 measures black on white as 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1);
  });

  it("UX-06 rejects a colour that is not a six digit hex value", () => {
    expect(contrastRatio("red", "#ffffff")).toBeNull();
    expect(contrastRatio("#fff", "#000000")).toBeNull();
    expect(hasAccentContrast("not-a-colour", "#ffffff")).toBe(false);
  });

  it("UX-06 finds an accent with less than 3:1 on the surface", () => {
    expect(hasAccentContrast("#2a2a2e", "#0c0c0f")).toBe(false);
    expect(hasAccentContrast("#cccccc", "#ffffff")).toBe(false);
  });

  it("UX-06 accepts an accent with 3:1 or more on the surface", () => {
    expect(hasAccentContrast("#f5b83d", "#0c0c0f")).toBe(true);
    expect(hasAccentContrast("#000000", "#ffffff")).toBe(true);
    expect(hasAccentContrast("#3dd6c6", "#131820")).toBe(true);
  });

  it("UX-06 a custom accent sets its own text colour", () => {
    expect(onAccentColour("#ffe14d")).toBe("#050506");
    expect(contrastRatio(onAccentColour("#ffe14d"), "#ffe14d")).toBeGreaterThanOrEqual(4.5);
    expect(onAccentColour("#0a2a6b")).toBe("#FFFFFF");
    expect(contrastRatio(onAccentColour("#0a2a6b"), "#0a2a6b")).toBeGreaterThanOrEqual(4.5);
  });

  it("UX-06 a custom accent strong colour is a hex value", () => {
    expect(shadeHex("#ffe14d", 0.82)).toBe("#d1b93f");
    expect(shadeHex("#ffffff", 0.5)).toBe("#808080");
  });
});
