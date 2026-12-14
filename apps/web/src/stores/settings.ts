import { useEffect, useState, useSyncExternalStore } from "react";
import { normalizeBudgetLimit } from "@keyrig/core";
import { readStoredDocument, writeStoredDocument } from "@keyrig/shared";
import { THEME_KEY, type Theme } from "../lib/theme";
import { browserStorage } from "../lib/browserStorage";
import { normalizeAutoLockMinutes } from "../lib/autoLock";

/**
 * The settings of this device. They are not per account: the theme, the
 * motion and the density belong to the browser, not to a person.
 *
 * The accent replaces the brand amber. The kit rule says amber is the key and
 * cyan is the AI link, so the app warns before it replaces amber.
 */
type ThemeChoice = "dark" | "light" | "system";
type MotionChoice = "full" | "reduced";
type DensityChoice = "comfortable" | "compact";
type ContrastChoice = "normal" | "high";
type FontSizeChoice = "small" | "medium" | "large";
type LayoutChoice = "cozy" | "wide";

interface AppSettings {
  theme: ThemeChoice;
  motion: MotionChoice;
  density: DensityChoice;
  accent: string | null;
  /** A stronger line and label colour. It does not swap amber and cyan. */
  accentContrast: ContrastChoice;
  fontSize: FontSizeChoice;
  layoutWidth: LayoutChoice;
  /** The name that the dashboard greets. It stays on this device. */
  displayName: string;
  rememberRoute: boolean;
  /** B8 #4: minutes of no activity before the vault locks. null turns it off. */
  autoLockMinutes: number | null;
  /** B8 #4: minutes that the tab stays hidden before the vault locks. */
  lockOnHiddenMinutes: number | null;
  /** AS-06: the user block of the guard prompt. The core caps the length. */
  instructions: string;
  /** CO-02: the daily spend limit in USD. null means no limit. */
  dailyBudgetUsd: number | null;
  disabledProviders: string[];
}

const SETTINGS_STORAGE_KEY = "keyrig.settings.v1";
const SETTINGS_SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  motion: "full",
  density: "comfortable",
  accent: null,
  accentContrast: "normal",
  fontSize: "medium",
  layoutWidth: "cozy",
  displayName: "",
  rememberRoute: true,
  autoLockMinutes: 15,
  lockOnHiddenMinutes: 5,
  instructions: "",
  dailyBudgetUsd: null,
  disabledProviders: [],
};

const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;
const MAX_DISABLED = 50;
export const DISPLAY_NAME_LIMIT = 40;

const storage = browserStorage();
const listeners = new Set<() => void>();
let snapshot: AppSettings | null = null;
let mediaBound = false;

function isTheme(value: unknown): value is ThemeChoice {
  return value === "dark" || value === "light" || value === "system";
}

function isMotion(value: unknown): value is MotionChoice {
  return value === "full" || value === "reduced";
}

function isDensity(value: unknown): value is DensityChoice {
  return value === "comfortable" || value === "compact";
}

function isContrast(value: unknown): value is ContrastChoice {
  return value === "normal" || value === "high";
}

function isFontSize(value: unknown): value is FontSizeChoice {
  return value === "small" || value === "medium" || value === "large";
}

function isLayout(value: unknown): value is LayoutChoice {
  return value === "cozy" || value === "wide";
}

/** A name for the greeting. It holds no key and no long text. */
function normalizeDisplayName(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, DISPLAY_NAME_LIMIT);
}

/** Keep only known values. A broken field falls back to its default. */
export function normalizeSettings(input: Partial<AppSettings> | null, fallbackTheme: Theme = "dark"): AppSettings {
  const source = input ?? {};
  const accent = typeof source.accent === "string" && ACCENT_PATTERN.test(source.accent) ? source.accent.toLowerCase() : null;
  const disabled = Array.isArray(source.disabledProviders)
    ? [...new Set(source.disabledProviders.filter((id): id is string => typeof id === "string" && id.length > 0))].slice(0, MAX_DISABLED)
    : [];
  return {
    theme: isTheme(source.theme) ? source.theme : fallbackTheme,
    motion: isMotion(source.motion) ? source.motion : DEFAULT_SETTINGS.motion,
    density: isDensity(source.density) ? source.density : DEFAULT_SETTINGS.density,
    accent,
    accentContrast: isContrast(source.accentContrast) ? source.accentContrast : DEFAULT_SETTINGS.accentContrast,
    fontSize: isFontSize(source.fontSize) ? source.fontSize : DEFAULT_SETTINGS.fontSize,
    layoutWidth: isLayout(source.layoutWidth) ? source.layoutWidth : DEFAULT_SETTINGS.layoutWidth,
    displayName: normalizeDisplayName(source.displayName),
    rememberRoute: typeof source.rememberRoute === "boolean" ? source.rememberRoute : DEFAULT_SETTINGS.rememberRoute,
    autoLockMinutes: normalizeAutoLockMinutes(source.autoLockMinutes, DEFAULT_SETTINGS.autoLockMinutes),
    lockOnHiddenMinutes: normalizeAutoLockMinutes(
      source.lockOnHiddenMinutes,
      DEFAULT_SETTINGS.lockOnHiddenMinutes,
    ),
    instructions: normalizeInstructionText(source.instructions),
    dailyBudgetUsd: normalizeBudgetLimit(source.dailyBudgetUsd),
    disabledProviders: disabled,
  };
}

/**
 * The user block of the guard prompt (AS-06). The core caps the length and
 * masks a key. This function keeps only the line breaks clean.
 */
function normalizeInstructionText(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\r\n/g, "\n").trim();
}

/** Read the settings once. A broken record falls back to the theme file. */
function readSettings(): AppSettings {
  const body = readStoredDocument(storage, SETTINGS_STORAGE_KEY, SETTINGS_SCHEMA_VERSION, (data) =>
    data !== null && typeof data === "object" ? (data as Partial<AppSettings>) : null,
  );
  let fallbackTheme: Theme = "dark";
  try {
    fallbackTheme = storage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    fallbackTheme = "dark";
  }
  return normalizeSettings(body, fallbackTheme);
}

export function getSettings(): AppSettings {
  if (snapshot === null) {
    snapshot = readSettings();
  }
  return snapshot;
}

function persist(settings: AppSettings): void {
  try {
    writeStoredDocument(storage, SETTINGS_STORAGE_KEY, SETTINGS_SCHEMA_VERSION, settings);
  } catch {
    // A full storage must not stop a settings change.
  }
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Merge a change, keep it, apply it and tell every listener. */
export function writeSettings(patch: Partial<AppSettings>): AppSettings {
  snapshot = normalizeSettings({ ...getSettings(), ...patch }, getSettings().theme === "light" ? "light" : "dark");
  persist(snapshot);
  applySettings(snapshot);
  for (const listener of listeners) {
    listener();
  }
  return snapshot;
}

export function resetSettings(): AppSettings {
  return writeSettings(DEFAULT_SETTINGS);
}

function resolvedTheme(choice: ThemeChoice): Theme {
  if (choice !== "system") {
    return choice;
  }
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function applyAccent(accent: string | null, contrast: ContrastChoice): void {
  const root = document.documentElement;
  const names = ["--amber", "--amber-strong", "--amber-soft", "--amber-line", "--amber-text"];
  if (accent === null) {
    for (const name of names) {
      root.style.removeProperty(name);
    }
    return;
  }
  const line = contrast === "high" ? 64 : 34;
  const soft = contrast === "high" ? 18 : 12;
  root.style.setProperty("--amber", accent);
  root.style.setProperty("--amber-strong", `color-mix(in srgb, ${accent} 82%, #000)`);
  root.style.setProperty("--amber-soft", `color-mix(in srgb, ${accent} ${soft}%, transparent)`);
  root.style.setProperty("--amber-line", `color-mix(in srgb, ${accent} ${line}%, transparent)`);
  root.style.setProperty("--amber-text", accent);
}

/** Write the theme, the motion, the density and the accent to the document. */
export function applySettings(settings: AppSettings): void {
  const theme = resolvedTheme(settings.theme);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.motion = settings.motion;
  root.dataset.density = settings.density;
  root.dataset.accentContrast = settings.accentContrast;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.layoutWidth = settings.layoutWidth;
  applyAccent(settings.accent, settings.accentContrast);
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    // The theme still applies to this page.
  }

  if (!mediaBound && typeof window.matchMedia === "function") {
    mediaBound = true;
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
      if (getSettings().theme === "system") {
        applySettings(getSettings());
      }
    });
  }
}

export function useSettings(): AppSettings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function systemReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

/** Return true when the device or app prefers reduced motion. */
export function useReducedMotionPreference(): boolean {
  const settings = useSettings();
  const [system, setSystem] = useState(systemReducedMotion);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = (): void => setSystem(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return system || settings.motion === "reduced";
}
