import { describe, expect, it } from "vitest";
import { startThemeTransition, themeOriginFromEvent, themeRevealRadius } from "./themeTransition";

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

  it("UX-06 without View Transitions applies the theme change at once", () => {
    let applied = false;
    startThemeTransition(
      () => {
        applied = true;
      },
      false,
      { x: 10, y: 20 },
    );
    expect(applied).toBe(true);
  });

  it("UX-06 the reveal origin is the pointer point or the control centre", () => {
    const control = {
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 80, height: 40 }),
    } as unknown as Element;
    expect(
      themeOriginFromEvent({ clientX: 12, clientY: 34, detail: 1, currentTarget: control }),
    ).toEqual({ x: 12, y: 34 });
    expect(
      themeOriginFromEvent({ clientX: 0, clientY: 0, detail: 0, currentTarget: control }),
    ).toEqual({ x: 140, y: 70 });
  });
});
