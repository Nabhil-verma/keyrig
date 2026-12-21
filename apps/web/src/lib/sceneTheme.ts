/**
 * Token colours for the three.js scenes (BR-01, UX-06).
 * Scenes read the tokens at start and again when the theme changes.
 */

export interface SceneColours {
  key: string;
  keyDeep: string;
  link: string;
  grid: string;
  gridSoft: string;
  dust: string;
}

export const FALLBACK_SCENE_COLOURS: SceneColours = {
  key: "#f5b83d",
  keyDeep: "#d9961a",
  link: "#3dd6c6",
  grid: "#272e3b",
  gridSoft: "#1d2430",
  dust: "#c6ced9",
};

/** Turn a CSS color(srgb) value into rgb() for three.js. */
export function normaliseColour(value: string): string {
  const trimmed = value.trim();
  const match = /^color\(\s*srgb\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/i.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  const byte = (text: string | undefined): number =>
    Math.round(Math.min(1, Math.max(0, Number(text ?? 0))) * 255);
  const r = byte(match[1]);
  const g = byte(match[2]);
  const b = byte(match[3]);
  const alpha = match[4];
  if (alpha !== undefined && Number(alpha) < 1) {
    return `rgba(${r}, ${g}, ${b}, ${Number(alpha)})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function resolveColour(value: string): string {
  if (!value.includes("color-mix(") && !value.includes("var(")) {
    return normaliseColour(value);
  }
  if (typeof document === "undefined" || document.body === null) {
    return normaliseColour(value);
  }
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = value;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return normaliseColour(resolved.length > 0 ? resolved : value);
}

export function readSceneColours(): SceneColours {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return FALLBACK_SCENE_COLOURS;
  }
  const styles = getComputedStyle(document.documentElement);
  const read = (token: string, fallback: string): string => {
    const value = styles.getPropertyValue(token).trim();
    return resolveColour(value.length > 0 ? value : fallback);
  };
  return {
    key: read("--amber", FALLBACK_SCENE_COLOURS.key),
    keyDeep: read("--amber-strong", FALLBACK_SCENE_COLOURS.keyDeep),
    link: read("--cyan", FALLBACK_SCENE_COLOURS.link),
    grid: read("--line", FALLBACK_SCENE_COLOURS.grid),
    gridSoft: read("--line-soft", FALLBACK_SCENE_COLOURS.gridSoft),
    dust: read("--text-soft", FALLBACK_SCENE_COLOURS.dust),
  };
}

/** Call onChange when the palette, mode or custom accent changes. */
export function observeSceneTheme(onChange: () => void): () => void {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-palette", "data-theme", "data-accent-contrast", "style"],
  });
  return () => observer.disconnect();
}
