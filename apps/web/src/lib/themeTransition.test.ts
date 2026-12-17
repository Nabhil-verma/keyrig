import { describe, expect, it } from "vitest";
import { startThemeTransition, themeRevealRadius } from "./themeTransition";

describe("UX-06 the theme change reveal", () => {
  it("UX-06 the reveal radius reaches the farthest corner", () => {
    expect(themeRevealRadius(0, 0, 100, 100)).toBeCloseTo(Math.hypot(100, 100), 6);
    expect(themeRevealRadius(50, 50, 100, 100)).toBeCloseTo(Math.hypot(50, 50), 6);
    expect(themeRevealRadius(100, 20, 100, 100)).toBeCloseTo(Math.hypot(100, 80), 6);
  });

  it("UX-06 reduced motion applies the theme change at once", () => {
    let applied = false;
    startThemeTransition(
      () => {
        applied = true;
      },
      true,
      { x: 10, y: 20 },
    );
    expect(applied).toBe(true);
  });
});
