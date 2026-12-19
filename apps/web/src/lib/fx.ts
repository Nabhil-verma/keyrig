/**
 * Cursor and click effect data and pure particle math (BR-02, UX-06).
 * This file has no DOM code.
 */
import type { PaletteId } from "./palettes";

export const MAX_FX_PARTICLES = 60;
const FX_EASE_OUT = [0.16, 1, 0.3, 1] as const;

export type CursorFxSpec =
  | { kind: "none" }
  | {
      kind: "ring";
      radius: number;
      controlRadius: number;
      lineWidth: number;
      opacity: number;
      controlOpacity: number;
      stiffness: number;
      damping: number;
    }
  | { kind: "light"; radius: number; opacity: number; controlOpacity: number; follow: number }
  | { kind: "dots"; dots: readonly { radius: number; opacity: number }[]; lagMs: number }
  | {
      kind: "ember";
      dotRadius: number;
      glowRadius: number;
      controlGlowRadius: number;
      glowMin: number;
      glowMax: number;
      glowCycleMs: number;
    }
  | {
      kind: "orbit";
      starRadius: number;
      orbitRadius: number;
      controlOrbitRadius: number;
      orbitMs: number;
    }
  | { kind: "disc"; radius: number; controlRadius: number; opacity: number; follow: number }
  | { kind: "splitRing"; radius: number; controlRadius: number; lineWidth: number };

export type ClickFxSpec =
  | { kind: "none" }
  | {
      kind: "ringTwoPhase";
      startRadius: number;
      shrinkRadius: number;
      shrinkMs: number;
      endRadius: number;
      expandMs: number;
      opacity: number;
    }
  | {
      kind: "rays";
      count: number;
      stepDeg: number;
      width: number;
      innerStart: number;
      innerEnd: number;
      outerStart: number;
      outerEnd: number;
      turnDeg: number;
      durationMs: number;
    }
  | {
      kind: "twoRings";
      endRadius: number;
      startWidth: number;
      endWidth: number;
      startOpacity: number;
      endOpacity: number;
      durationMs: number;
      delayMs: number;
    }
  | {
      kind: "discRing";
      discRadius: number;
      discFadeInMs: number;
      ringStart: number;
      ringEnd: number;
      ringMs: number;
    }
  | {
      kind: "sparks";
      count: number;
      minRadius: number;
      maxRadius: number;
      upAngleDeg: number;
      minSpeed: number;
      maxSpeed: number;
      accelUp: number;
      sideDrift: number;
      durationMs: number;
    }
  | {
      kind: "stars";
      count: number;
      minSize: number;
      maxSize: number;
      stepDeg: number;
      jitterDeg: number;
      minTravel: number;
      maxTravel: number;
      turnDeg: number;
      durationMs: number;
    }
  | { kind: "disc"; endRadius: number; startOpacity: number; endOpacity: number; durationMs: number }
  | {
      kind: "splitRing";
      startRadius: number;
      endRadius: number;
      startWidth: number;
      endWidth: number;
      durationMs: number;
    };

export const CURSOR_FX: Record<PaletteId, CursorFxSpec> = {
  obsidian: {
    kind: "ring",
    radius: 14,
    controlRadius: 20,
    lineWidth: 1,
    opacity: 0.35,
    controlOpacity: 0.55,
    stiffness: 500,
    damping: 40,
  },
  legacy: { kind: "none" },
  aurum: { kind: "light", radius: 70, opacity: 0.08, controlOpacity: 0.12, follow: 0.14 },
  tide: {
    kind: "dots",
    dots: [
      { radius: 3, opacity: 0.7 },
      { radius: 2, opacity: 0.5 },
      { radius: 1.5, opacity: 0.3 },
    ],
    lagMs: 45,
  },
  midnight: { kind: "light", radius: 90, opacity: 0.06, controlOpacity: 0.09, follow: 0.1 },
  ember: {
    kind: "ember",
    dotRadius: 4,
    glowRadius: 16,
    controlGlowRadius: 22,
    glowMin: 0.35,
    glowMax: 0.55,
    glowCycleMs: 1800,
  },
  nebula: { kind: "orbit", starRadius: 1.5, orbitRadius: 16, controlOrbitRadius: 22, orbitMs: 2400 },
  rosewood: { kind: "disc", radius: 18, controlRadius: 26, opacity: 0.1, follow: 0.22 },
  aurora: { kind: "splitRing", radius: 13, controlRadius: 19, lineWidth: 1.5 },
};

export const CLICK_FX: Record<PaletteId, ClickFxSpec> = {
  obsidian: {
    kind: "ringTwoPhase",
    startRadius: 14,
    shrinkRadius: 10,
    shrinkMs: 90,
    endRadius: 24,
    expandMs: 280,
    opacity: 0.6,
  },
  legacy: { kind: "none" },
  aurum: {
    kind: "rays",
    count: 8,
    stepDeg: 45,
    width: 1,
    innerStart: 6,
    innerEnd: 14,
    outerStart: 10,
    outerEnd: 22,
    turnDeg: 30,
    durationMs: 420,
  },
  tide: {
    kind: "twoRings",
    endRadius: 40,
    startWidth: 1.5,
    endWidth: 0.5,
    startOpacity: 0.5,
    endOpacity: 0,
    durationMs: 600,
    delayMs: 90,
  },
  midnight: { kind: "discRing", discRadius: 3, discFadeInMs: 120, ringStart: 4, ringEnd: 32, ringMs: 350 },
  ember: {
    kind: "sparks",
    count: 10,
    minRadius: 1,
    maxRadius: 1.5,
    upAngleDeg: 50,
    minSpeed: 60,
    maxSpeed: 140,
    accelUp: 30,
    sideDrift: 20,
    durationMs: 700,
  },
  nebula: {
    kind: "stars",
    count: 12,
    minSize: 2,
    maxSize: 4,
    stepDeg: 30,
    jitterDeg: 8,
    minTravel: 20,
    maxTravel: 56,
    turnDeg: 90,
    durationMs: 500,
  },
  rosewood: { kind: "disc", endRadius: 28, startOpacity: 0.28, endOpacity: 0, durationMs: 450 },
  aurora: {
    kind: "splitRing",
    startRadius: 4,
    endRadius: 36,
    startWidth: 2,
    endWidth: 0.5,
    durationMs: 500,
  },
};

export function getCursorFx(palette: PaletteId): CursorFxSpec {
  return CURSOR_FX[palette];
}

export function getClickFx(palette: PaletteId): ClickFxSpec {
  return CLICK_FX[palette];
}

/** One live visual element of a click burst. */
export interface FxParticle {
  x: number;
  y: number;
  bornAt: number;
  delayMs: number;
  durationMs: number;
  slot: number;
  seed: number;
}

export interface FxSample {
  x: number;
  y: number;
  t: number;
}

export interface SpringState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A small deterministic hash for the random values of one particle. */
export function fxRandom(seed: number, salt: number): number {
  let x = (seed + Math.imul(salt, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function particleSeed(seed: number, slot: number): number {
  let x = (seed + Math.imul(slot + 1, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x45d9f3b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

/** Build the particles of one click burst for a theme. */
export function createClickParticles(
  palette: PaletteId,
  x: number,
  y: number,
  bornAt: number,
  seed = 1,
): FxParticle[] {
  const spec = getClickFx(palette);
  if (spec.kind === "none") {
    return [];
  }
  const make = (slot: number, delayMs: number, durationMs: number): FxParticle => ({
    x,
    y,
    bornAt,
    delayMs,
    durationMs,
    slot,
    seed: particleSeed(seed, slot),
  });

  switch (spec.kind) {
    case "ringTwoPhase":
      return [make(0, 0, spec.shrinkMs + spec.expandMs)];
    case "rays":
      return Array.from({ length: spec.count }, (_, slot) => make(slot, 0, spec.durationMs));
    case "twoRings":
      return Array.from({ length: 2 }, (_, slot) =>
        make(slot, slot * spec.delayMs, spec.durationMs),
      );
    case "discRing":
      return [make(0, 0, spec.ringMs)];
    case "sparks":
      return Array.from({ length: spec.count }, (_, slot) => make(slot, 0, spec.durationMs));
    case "stars":
      return Array.from({ length: spec.count }, (_, slot) => make(slot, 0, spec.durationMs));
    case "disc":
      return [make(0, 0, spec.durationMs)];
    case "splitRing":
      return [make(0, 0, spec.durationMs)];
  }
}

export function particleEndsAt(particle: FxParticle): number {
  return particle.bornAt + particle.delayMs + particle.durationMs;
}

export function isParticleAlive(particle: FxParticle, now: number): boolean {
  return now < particleEndsAt(particle);
}

export function pruneParticles(particles: readonly FxParticle[], now: number): FxParticle[] {
  return particles.filter((particle) => isParticleAlive(particle, now));
}

/** Add a burst and keep at most 60 live particles. Remove the oldest first. */
export function addParticles(
  current: readonly FxParticle[],
  incoming: readonly FxParticle[],
  max = MAX_FX_PARTICLES,
): FxParticle[] {
  const next = [...current, ...incoming];
  if (next.length <= max) {
    return next;
  }
  return next.slice(next.length - max);
}

export function clampFxStep(dtMs: number): number {
  return Math.min(32, Math.max(0, dtMs));
}

function bezierValue(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

function bezierSlope(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * p1 + 6 * u * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

/** cubic-bezier(0.16, 1, 0.3, 1) on the range 0 to 1. */
export function easeOut(progress: number): number {
  const x = Math.min(1, Math.max(0, progress));
  const [x1, y1, x2, y2] = FX_EASE_OUT;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const slope = bezierSlope(t, x1, x2);
    if (Math.abs(slope) < 1e-6) {
      break;
    }
    const next = t - (bezierValue(t, x1, x2) - x) / slope;
    if (next < 0 || next > 1) {
      break;
    }
    t = next;
  }
  if (Math.abs(bezierValue(t, x1, x2) - x) > 1e-4) {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      t = (low + high) / 2;
      if (bezierValue(t, x1, x2) < x) {
        low = t;
      } else {
        high = t;
      }
    }
    t = (low + high) / 2;
  }
  return Math.min(1, Math.max(0, bezierValue(t, y1, y2)));
}

/** Move a point toward the pointer by the factor that applies each 16 ms. */
export function followStep(current: number, target: number, dtMs: number, factorPer16Ms: number): number {
  if (dtMs <= 0) {
    return current;
  }
  const factor = 1 - Math.pow(1 - factorPer16Ms, dtMs / 16);
  return current + (target - current) * factor;
}

/** A unit mass spring with the given stiffness and damping. */
export function springStep(
  state: SpringState,
  targetX: number,
  targetY: number,
  dtSeconds: number,
  stiffness: number,
  damping: number,
): SpringState {
  const total = Math.min(0.032, Math.max(0, dtSeconds));
  if (total <= 0) {
    return state;
  }
  const steps = Math.max(1, Math.ceil(total / 0.004));
  const dt = total / steps;
  let { x, y, vx, vy } = state;
  for (let i = 0; i < steps; i++) {
    vx += ((targetX - x) * stiffness - vx * damping) * dt;
    vy += ((targetY - y) * stiffness - vy * damping) * dt;
    x += vx * dt;
    y += vy * dt;
  }
  return { x, y, vx, vy };
}

/** Read the pointer path at a past time for the Tide dot chain. */
export function sampleTrail(
  history: readonly FxSample[],
  time: number,
  fallback: { x: number; y: number },
): { x: number; y: number } {
  const first = history[0];
  const last = history[history.length - 1];
  if (!first || !last) {
    return fallback;
  }
  if (time <= first.t) {
    return { x: first.x, y: first.y };
  }
  if (time >= last.t) {
    return { x: last.x, y: last.y };
  }
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];
    if (!a || !b) {
      continue;
    }
    if (time <= b.t) {
      const span = b.t - a.t;
      const f = span <= 0 ? 1 : (time - a.t) / span;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return { x: last.x, y: last.y };
}

/** The Ember glow follows a sine cycle between the two opacity values. */
export function glowOpacity(timeMs: number, minimum: number, maximum: number, cycleMs: number): number {
  const middle = (minimum + maximum) / 2;
  const amplitude = (maximum - minimum) / 2;
  return middle + amplitude * Math.sin((2 * Math.PI * timeMs) / cycleMs);
}

export function orbitAngle(timeMs: number, orbitMs: number): number {
  return (2 * Math.PI * (timeMs % orbitMs)) / orbitMs;
}

function fxChannel(value: number, scale: number): number {
  return Math.round(Math.min(255, Math.max(0, value * scale)));
}

function parseFxColour(value: string): [number, number, number] | null {
  const long = /^#([0-9a-f]{6})$/i.exec(value);
  const longDigits = long?.[1];
  if (longDigits) {
    const n = Number.parseInt(longDigits, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  const shortDigits = short?.[1];
  if (shortDigits) {
    return [
      Number.parseInt(shortDigits[0] ?? "f", 16) * 17,
      Number.parseInt(shortDigits[1] ?? "f", 16) * 17,
      Number.parseInt(shortDigits[2] ?? "f", 16) * 17,
    ];
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgb) {
    const parts = (rgb[1] ?? "").split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      const byte = (channel: number): number => Math.round(Math.min(255, Math.max(0, channel)));
      return [byte(parts[0] ?? 0), byte(parts[1] ?? 0), byte(parts[2] ?? 0)];
    }
  }
  const srgb = /^color\(\s*srgb\s+([^)]+)\)$/i.exec(value);
  if (srgb) {
    const parts = (srgb[1] ?? "").split(/[\s/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return [
        fxChannel(parts[0] ?? 0, 255),
        fxChannel(parts[1] ?? 0, 255),
        fxChannel(parts[2] ?? 0, 255),
      ];
    }
  }
  return null;
}

/** Turn a colour token into a canvas rgba() value. */
export function toRgba(colour: string, alpha: number): string {
  const safeAlpha = Math.min(1, Math.max(0, alpha));
  const parsed = parseFxColour(colour.trim());
  if (parsed === null) {
    return `rgba(255, 255, 255, ${safeAlpha})`;
  }
  return `rgba(${parsed[0]}, ${parsed[1]}, ${parsed[2]}, ${safeAlpha})`;
}
