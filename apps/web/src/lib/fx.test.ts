import { describe, expect, it } from "vitest";
import {
  CLICK_FX,
  CURSOR_FX,
  MAX_FX_PARTICLES,
  addParticles,
  createClickParticles,
  easeOut,
  followStep,
  glowOpacity,
  isParticleAlive,
  particleEndsAt,
  pruneParticles,
  toRgba,
} from "./fx";
import { PALETTES } from "./palettes";

describe("BR-02 each theme has the brief cursor and click values", () => {
  it("BR-02 Legacy has no cursor effect and no click effect", () => {
    expect(CURSOR_FX.legacy.kind).toBe("none");
    expect(CLICK_FX.legacy.kind).toBe("none");
    expect(createClickParticles("legacy", 10, 20, 1000)).toEqual([]);
  });

  it("BR-02 Obsidian uses the ring cursor and the two phase click ring", () => {
    expect(CURSOR_FX.obsidian).toMatchObject({
      kind: "ring",
      radius: 14,
      controlRadius: 20,
      lineWidth: 1,
      opacity: 0.35,
      controlOpacity: 0.55,
      stiffness: 500,
      damping: 40,
    });
    expect(CLICK_FX.obsidian).toMatchObject({
      kind: "ringTwoPhase",
      startRadius: 14,
      shrinkRadius: 10,
      shrinkMs: 90,
      endRadius: 24,
      expandMs: 280,
      opacity: 0.6,
    });
  });

  it("BR-02 every palette has a cursor and click entry", () => {
    for (const palette of PALETTES) {
      expect(CURSOR_FX[palette.id]).toBeDefined();
      expect(CLICK_FX[palette.id]).toBeDefined();
    }
  });
});

describe("BR-02 particle life ends and the maximum count holds", () => {
  it("BR-02 an Obsidian click ring ends after 370 ms", () => {
    const particles = createClickParticles("obsidian", 100, 200, 1000, 7);
    expect(particles).toHaveLength(1);
    const particle = particles[0];
    expect(particle).toBeDefined();
    if (!particle) return;
    expect(particleEndsAt(particle)).toBe(1370);
    expect(isParticleAlive(particle, 1369.9)).toBe(true);
    expect(isParticleAlive(particle, 1370)).toBe(false);
    expect(pruneParticles([particle], 1370)).toEqual([]);
  });

  it("BR-02 the second Tide ring waits 90 ms and ends at 690 ms", () => {
    const particles = createClickParticles("tide", 0, 0, 500, 3);
    expect(particles).toHaveLength(2);
    expect(particles.map((particle) => particleEndsAt(particle))).toEqual([1100, 1190]);
  });

  it("BR-02 the particle list keeps at most 60 live particles and drops the oldest first", () => {
    expect(MAX_FX_PARTICLES).toBe(60);
    let live: ReturnType<typeof createClickParticles> = [];
    for (let burst = 0; burst < 7; burst++) {
      live = addParticles(live, createClickParticles("ember", burst, 0, 1000 + burst, burst + 1));
    }
    expect(live).toHaveLength(60);
    expect(live[0]?.x).toBe(1);
    expect(live[live.length - 1]?.x).toBe(6);
    expect(new Set(live.map((particle) => particle.x)).size).toBe(6);
  });
});

describe("BR-02 the effect math stays in range", () => {
  it("BR-02 ease-out starts at 0 and ends at 1", () => {
    expect(easeOut(0)).toBeCloseTo(0, 4);
    expect(easeOut(1)).toBeCloseTo(1, 4);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });

  it("BR-02 the follow factor applies each 16 ms", () => {
    expect(followStep(0, 100, 16, 0.14)).toBeCloseTo(14, 1);
    expect(followStep(0, 100, 0, 0.14)).toBe(0);
  });

  it("BR-02 the Ember glow stays between 35 and 55 percent", () => {
    for (const time of [0, 225, 450, 675, 900, 1350, 1800]) {
      const opacity = glowOpacity(time, 0.35, 0.55, 1800);
      expect(opacity).toBeGreaterThanOrEqual(0.35 - 1e-9);
      expect(opacity).toBeLessThanOrEqual(0.55 + 1e-9);
    }
  });

  it("BR-02 a short hex token becomes a valid rgba value", () => {
    expect(toRgba("#fff", 0.35)).toBe("rgba(255, 255, 255, 0.35)");
    expect(toRgba("#7cf5c4", 0.5)).toBe("rgba(124, 245, 196, 0.5)");
  });

  it("BR-02 a custom accent in rgb() or color(srgb) becomes a valid rgba value", () => {
    expect(toRgba("rgb(255, 0, 128)", 0.4)).toBe("rgba(255, 0, 128, 0.4)");
    expect(toRgba("rgb(255 0 128 / 0.2)", 0.4)).toBe("rgba(255, 0, 128, 0.4)");
    expect(toRgba("color(srgb 0.82 0.723529 0.247608 / 0.5)", 0.5)).toBe("rgba(209, 184, 63, 0.5)");
    expect(toRgba("not-a-colour", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
  });
});
