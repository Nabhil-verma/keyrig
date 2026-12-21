/**
 * The theme list. Each palette gives colour and motion. Layout, spacing and
 * type never change between palettes (BR-01, BR-02).
 *
 * The token names keep their meaning. --amber* is the key. --cyan* is the AI
 * link. A palette changes only the hue (D-25).
 */

export type PaletteId =
  | "obsidian"
  | "legacy"
  | "aurum"
  | "tide"
  | "midnight"
  | "ember"
  | "nebula"
  | "rosewood"
  | "aurora";

export type Toggle = "on" | "off";
export type PaletteMode = "dark" | "light";

export interface PalettePreview {
  bg: string;
  surface: string;
  text: string;
  key: string;
  link: string;
}

export interface Palette {
  id: PaletteId;
  name: string;
  description: string;
  modes: readonly PaletteMode[];
  preview: PalettePreview;
}

const OBSIDIAN: Palette = {
  id: "obsidian",
  name: "Obsidian",
  description: "Deep black with bright white.",
  modes: ["dark", "light"],
  preview: { bg: "#050506", surface: "#0C0C0F", text: "#F5F5F7", key: "#FFFFFF", link: "#9DB8D6" },
};

export const PALETTES: readonly Palette[] = [
  OBSIDIAN,
  {
    id: "legacy",
    name: "Legacy",
    description: "The first keyrig look.",
    modes: ["dark", "light"],
    preview: { bg: "#0e1116", surface: "#131820", text: "#f2f4f8", key: "#f5b83d", link: "#3dd6c6" },
  },
  {
    id: "aurum",
    name: "Aurum",
    description: "Black with warm gold.",
    modes: ["dark"],
    preview: { bg: "#070604", surface: "#100D08", text: "#F7F1E1", key: "#E4BD55", link: "#CBD0DA" },
  },
  {
    id: "tide",
    name: "Tide",
    description: "Deep ocean green.",
    modes: ["dark"],
    preview: { bg: "#02100E", surface: "#071A17", text: "#E8F7F3", key: "#F0CF8E", link: "#3FE0B0" },
  },
  {
    id: "midnight",
    name: "Midnight Sun",
    description: "Deep blue with soft yellow.",
    modes: ["dark"],
    preview: { bg: "#050918", surface: "#0B1129", text: "#EEF1FF", key: "#F4D774", link: "#8FB5FF" },
  },
  {
    id: "ember",
    name: "Ember",
    description: "Charcoal with copper fire.",
    modes: ["dark"],
    preview: { bg: "#0E0706", surface: "#180D0B", text: "#FBEFEA", key: "#FF9D5C", link: "#FFD3BD" },
  },
  {
    id: "nebula",
    name: "Nebula",
    description: "Violet space.",
    modes: ["dark"],
    preview: { bg: "#090613", surface: "#120D22", text: "#F3EFFF", key: "#F0ABFC", link: "#A5B4FC" },
  },
  {
    id: "rosewood",
    name: "Rosewood",
    description: "Wine red with rose gold.",
    modes: ["dark"],
    preview: { bg: "#10070A", surface: "#1A0C11", text: "#FCEEF1", key: "#E9B7A2", link: "#F59AB5" },
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Black with mint and violet light.",
    modes: ["dark"],
    preview: { bg: "#030712", surface: "#0A111F", text: "#EDF6FF", key: "#7CF5C4", link: "#B9A7FF" },
  },
];

export const PALETTE_IDS: readonly PaletteId[] = PALETTES.map((palette) => palette.id);
export const DEFAULT_PALETTE: PaletteId = "obsidian";

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === "string" && (PALETTE_IDS as readonly string[]).includes(value);
}

export function getPalette(id: PaletteId): Palette {
  return PALETTES.find((palette) => palette.id === id) ?? OBSIDIAN;
}

/** A dark-only palette has no light mode. It always shows dark. */
export function isDarkOnlyPalette(id: PaletteId): boolean {
  return !getPalette(id).modes.includes("light");
}

/** Keep only known effect values. A broken value falls back to on. */
export function normalizeToggle(value: unknown): Toggle {
  return value === "off" ? "off" : "on";
}

/** Move the theme selection with the keyboard. Arrow keys wrap at both ends. */
export function paletteForKey(current: PaletteId, key: string): PaletteId | null {
  const index = PALETTES.findIndex((palette) => palette.id === current);
  if (index < 0) {
    return null;
  }
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return PALETTES[(index + 1) % PALETTES.length]?.id ?? null;
    case "ArrowLeft":
    case "ArrowUp":
      return PALETTES[(index - 1 + PALETTES.length) % PALETTES.length]?.id ?? null;
    case "Home":
      return PALETTES[0]?.id ?? null;
    case "End":
      return PALETTES[PALETTES.length - 1]?.id ?? null;
    default:
      return null;
  }
}
