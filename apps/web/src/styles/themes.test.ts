import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES } from "../lib/palettes";

const css = readFileSync(new URL("./themes.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const homeCss = readFileSync(new URL("./home.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

type Tokens = Record<string, string>;

interface PaletteRule {
  palette: string;
  theme: string | undefined;
  tokens: Tokens;
}

function readTokens(body: string): Tokens {
  const tokens: Tokens = {};
  for (const part of body.split(";")) {
    const at = part.indexOf(":");
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    if (!name.startsWith("--")) continue;
    tokens[name] = part.slice(at + 1).trim();
  }
  return tokens;
}

const paletteRules: PaletteRule[] = [];
for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const selector = (match[1] ?? "").trim().replace(/\s+/g, " ");
  const header = /^\[data-palette="([a-z]+)"\](?:\[data-theme="([a-z]+)"\])?$/.exec(selector);
  const palette = header?.[1];
  if (!palette) continue;
  paletteRules.push({ palette, theme: header?.[2], tokens: readTokens(match[2] ?? "") });
}

const tokenBlocks = new Map<string, Tokens>();
const gradientBlocks = new Map<string, Tokens>();
for (const rule of paletteRules) {
  if (rule.theme) {
    const key = `${rule.palette}-${rule.theme}`;
    tokenBlocks.set(key, { ...tokenBlocks.get(key), ...rule.tokens });
  }
  if (rule.tokens["--grad-bg"] !== undefined || rule.tokens["--grad-glow"] !== undefined) {
    const key = rule.theme ? `${rule.palette}-${rule.theme}` : rule.palette;
    gradientBlocks.set(key, { ...gradientBlocks.get(key), ...rule.tokens });
  }
}

const REQUIRED_TOKENS = [
  "--bg",
  "--bg-deep",
  "--surface",
  "--surface-2",
  "--surface-3",
  "--line",
  "--line-soft",
  "--line-strong",
  "--text",
  "--text-soft",
  "--muted",
  "--amber",
  "--amber-strong",
  "--amber-soft",
  "--amber-line",
  "--amber-text",
  "--warn",
  "--warn-strong",
  "--warn-soft",
  "--warn-line",
  "--warn-text",
  "--state-line-warn",
  "--error",
  "--error-strong",
  "--error-soft",
  "--error-line",
  "--error-text",
  "--shadow-float",
  "--shadow-card",
  "--cyan",
  "--cyan-strong",
  "--cyan-soft",
  "--cyan-line",
  "--cyan-text",
  "--control-line",
  "--control-line-strong",
  "--state-line-amber",
  "--state-line-cyan",
  "--mark-amber",
  "--mark-cyan",
  "--on-accent",
  "--backdrop",
  "--shadow",
  "--grid",
  "--grain-opacity",
  "--selection",
  "--spot",
  "--fx-color",
  "--danger",
  "--danger-strong",
  "--danger-soft",
  "--danger-line",
  "--danger-text",
] as const;

describe("BR-01 each theme in palettes.ts has a CSS block", () => {
  for (const palette of PALETTES) {
    it(`BR-01 ${palette.id} has colour tokens and a gradient for each mode`, () => {
      for (const mode of palette.modes) {
        const tokens = tokenBlocks.get(`${palette.id}-${mode}`);
        expect(tokens, `${palette.id} ${mode} block`).toBeDefined();
        for (const name of REQUIRED_TOKENS) {
          expect(tokens?.[name], `${palette.id} ${mode} ${name}`).toBeTruthy();
        }
        const grid = parseColor(tokens?.["--grid"]);
        expect(grid?.[3] ?? 0, `${palette.id} ${mode} --grid must be visible`).toBeGreaterThan(0);
        const gradient = gradientBlocks.get(`${palette.id}-${mode}`) ?? gradientBlocks.get(palette.id);
        expect(gradient?.["--grad-bg"], `${palette.id} ${mode} --grad-bg`).toBeTruthy();
        expect(gradient?.["--grad-glow"], `${palette.id} ${mode} --grad-glow`).toBeTruthy();
      }
      if (!palette.modes.includes("light")) {
        expect(tokenBlocks.has(`${palette.id}-light`), `${palette.id} has no light block`).toBe(false);
      }
    });
  }

  it("BR-01 only Nebula and Aurora have ambient glow motion", () => {
    const moving = new Set<string>();
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/animation:\s*theme-glow-/.test(match[2] ?? "")) continue;
      const selector = match[1] ?? "";
      for (const palette of PALETTES) {
        if (selector.includes(`[data-palette="${palette.id}"]`)) moving.add(palette.id);
      }
    }
    expect([...moving].sort()).toEqual(["aurora", "nebula"]);
  });

  it("BR-01 the ambient glow uses the brief values and stops when hidden or reduced", () => {
    expect(css).toContain("inset: -10%");
    expect(css).toContain("animation: theme-glow-nebula 24s ease-in-out infinite alternate");
    expect(css).toContain("animation: theme-glow-aurora 18s ease-in-out infinite alternate");
    expect(css).toContain("translate3d(-3%, -2%, 0)");
    expect(css).toContain("translate3d(3%, 2%, 0)");
    expect(css).toContain("translateX(-8%) scale(1)");
    expect(css).toContain("translateX(8%) scale(1.12)");
    expect(css).toContain('[data-tab-hidden="true"] .theme-backdrop > i');
    expect(css).toContain("animation-play-state: paused");
    expect(css).toContain('[data-motion="reduced"] .theme-backdrop > i');
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
});

type Rgba = [number, number, number, number];

function parseColor(value: string | undefined): Rgba | null {
  if (!value) return null;
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const n = Number.parseInt(hex[1] ?? "0", 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(value.trim());
  if (!rgba) return null;
  return [
    Number(rgba[1] ?? 0),
    Number(rgba[2] ?? 0),
    Number(rgba[3] ?? 0),
    rgba[4] === undefined ? 1 : Number(rgba[4]),
  ];
}

function resolveColor(tokens: Tokens, name: string, depth = 0): Rgba | null {
  const value = tokens[name];
  if (!value) return null;
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  const next = ref?.[1];
  if (next && depth < 4) return resolveColor(tokens, next, depth + 1);
  return parseColor(value);
}

function composite(fg: Rgba, bg: Rgba): Rgba {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

function luminance(color: Rgba): number {
  const channel = (value: number): number => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
}

function contrast(fg: Rgba, bg: Rgba): number {
  const top = fg[3] < 1 ? composite(fg, bg) : fg;
  const a = luminance(top);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const TEXT_TOKENS = [
  "--text",
  "--text-soft",
  "--muted",
  "--amber-text",
  "--cyan-text",
  "--danger-text",
  "--warn-text",
  "--error-text",
] as const;
const TEXT_BACKGROUNDS = ["--bg", "--surface", "--surface-2"] as const;
const CONTROL_TOKENS = [
  "--control-line",
  "--control-line-strong",
  "--state-line-amber",
  "--state-line-warn",
  "--state-line-cyan",
] as const;
const CONTROL_BACKGROUNDS = ["--surface", "--surface-2"] as const;
const TINTS = [
  ["--amber-text", "--amber-soft"],
  ["--cyan-text", "--cyan-soft"],
  ["--danger-text", "--danger-soft"],
  ["--warn-text", "--warn-soft"],
  ["--error-text", "--error-soft"],
] as const;

describe("UX-06 themes.css text and control contrast meet the limits", () => {
  it("UX-06 text reaches 4.5:1 and control lines reach 3:1 on every theme", () => {
    const failures: string[] = [];

    const measure = (tokens: Tokens, fgName: string, bg: Rgba, min: number, label: string, key: string): void => {
      const fg = resolveColor(tokens, fgName);
      if (!fg) {
        failures.push(`${key}: ${fgName} is missing (${label})`);
        return;
      }
      const ratio = contrast(fg, bg);
      if (ratio + 1e-9 < min) failures.push(`${key} ${fgName}: ${ratio.toFixed(2)}:1 < ${min}:1 (${label})`);
    };

    for (const [key, tokens] of tokenBlocks) {
      if (!tokens["--bg"]) continue;
      const surfaceColor = (name: string): Rgba | null => resolveColor(tokens, name);
      // Plan section 7: the Legacy dark control lines copy the first look and stay exempt.
      const exempt = key === "legacy-dark" ? new Set<string>(CONTROL_TOKENS) : new Set<string>();

      for (const bgName of TEXT_BACKGROUNDS) {
        const bg = surfaceColor(bgName);
        if (!bg) {
          failures.push(`${key}: ${bgName} is missing`);
          continue;
        }
        for (const fgName of TEXT_TOKENS) measure(tokens, fgName, bg, 4.5, `text on ${bgName}`, key);
      }

      for (const bgName of CONTROL_BACKGROUNDS) {
        const bg = surfaceColor(bgName);
        if (!bg) continue;
        for (const [fgName, tintName] of TINTS) {
          const tint = resolveColor(tokens, tintName);
          if (!tint) {
            failures.push(`${key}: ${tintName} is missing`);
            continue;
          }
          measure(tokens, fgName, composite(tint, bg), 4.5, `text on ${tintName} over ${bgName}`, key);
        }
      }

      const keyFill = surfaceColor("--amber");
      if (keyFill) measure(tokens, "--on-accent", keyFill, 4.5, "text on solid key fill", key);

      for (const bgName of ["--bg", "--surface"] as const) {
        const bg = surfaceColor(bgName);
        if (bg) measure(tokens, "--cyan", bg, 3, `focus ring on ${bgName}`, key);
      }

      for (const fgName of CONTROL_TOKENS) {
        if (exempt.has(fgName)) continue;
        for (const bgName of CONTROL_BACKGROUNDS) {
          const bg = surfaceColor(bgName);
          if (bg) measure(tokens, fgName, bg, 3, `control line on ${bgName}`, key);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("UX-06 the Legacy dark control lines keep the baseline tokens", () => {
    const legacyDark = tokenBlocks.get("legacy-dark");
    expect(legacyDark?.["--control-line"]).toBe("var(--line)");
    expect(legacyDark?.["--control-line-strong"]).toBe("var(--line-strong)");
    expect(legacyDark?.["--state-line-amber"]).toBe("var(--amber-line)");
    expect(legacyDark?.["--state-line-warn"]).toBe("var(--state-line-amber)");
    expect(legacyDark?.["--state-line-cyan"]).toBe("var(--cyan-line)");
  });

  it("BR-02 Legacy keeps its first look with amber aliases for warnings and errors", () => {
    for (const key of ["legacy-dark", "legacy-light"]) {
      const tokens = tokenBlocks.get(key);
      for (const name of ["--warn", "--warn-strong", "--warn-soft", "--warn-line", "--warn-text"]) {
        expect(tokens?.[name], `${key} ${name}`).toBe(`var(--amber${name.slice("--warn".length)})`);
      }
      for (const name of ["--error", "--error-strong", "--error-soft", "--error-line", "--error-text"]) {
        expect(tokens?.[name], `${key} ${name}`).toBe(`var(--amber${name.slice("--error".length)})`);
      }
      expect(tokens?.["--state-line-warn"]).toBe("var(--state-line-amber)");
    }
    expect(tokenBlocks.get("legacy-dark")?.["--shadow-float"]).toBe("0 24px 50px -28px rgba(0, 0, 0, 0.7)");
    expect(tokenBlocks.get("legacy-light")?.["--shadow-card"]).toContain("rgba(14, 17, 22, 0.34)");
  });

  it("BR-02 new themes give warnings and errors their own colours", () => {
    for (const [key, tokens] of tokenBlocks) {
      if (!tokens["--bg"] || key.startsWith("legacy-")) continue;
      const warn = resolveColor(tokens, "--warn");
      const amber = resolveColor(tokens, "--amber");
      const cyan = resolveColor(tokens, "--cyan");
      const error = resolveColor(tokens, "--error");
      const danger = resolveColor(tokens, "--danger");
      expect(warn, `${key} --warn`).not.toBeNull();
      if (warn && amber) expect(warn, `${key} warning differs from key`).not.toEqual(amber);
      if (warn && cyan) expect(warn, `${key} warning differs from link`).not.toEqual(cyan);
      expect(error, `${key} error aliases danger`).toEqual(danger);
      if (error && amber) expect(error, `${key} error differs from key`).not.toEqual(amber);
      if (error && cyan) expect(error, `${key} error differs from link`).not.toEqual(cyan);
    }
  });

  it("UX-06 a weak custom accent keeps the selected segmented label readable", () => {
    expect(css).toMatch(
      /:root\[data-accent-weak="true"\] \.segmented-item\[aria-pressed="true"\]\s*\{[^}]*color:\s*var\(--text\)/,
    );
    expect(css).toMatch(
      /:root\[data-accent-weak="true"\] \.segmented-item\[aria-pressed="true"\]\s*\{[^}]*background:\s*var\(--surface-3\)/,
    );
  });

  it("UX-06 the theme reveal disables the default view transition animation", () => {
    expect(css).toMatch(
      /::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*\{[^}]*animation:\s*none/,
    );
    expect(css).toMatch(
      /::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*\{[^}]*mix-blend-mode:\s*normal/,
    );
  });
});

describe("BR-01 the home page reads the theme grain and shadow tokens", () => {
  it("BR-01 the home grain follows the theme grain opacity", () => {
    expect(homeCss).toMatch(/\.hp-grain\s*\{[^}]*opacity:\s*var\(--grain-opacity, 0\.045\)/);
    expect(homeCss).toMatch(
      /\[data-theme="light"\] \.hp-grain\s*\{[^}]*opacity:\s*calc\(var\(--grain-opacity, 0\.045\) \* 1\.5556\)/,
    );
  });

  it("BR-01 the home shadows use the theme shadow tokens", () => {
    expect(homeCss).toMatch(/\.hp-scroll-actions\s*\{[^}]*box-shadow:\s*var\(--shadow-float\)/);
    expect(homeCss).toMatch(/\.hp-card\s*\{[^}]*box-shadow:\s*var\(--shadow-card\)/);
    expect(homeCss).not.toMatch(/\[data-theme="light"\] \.hp-card/);
  });

  it("BR-01 the Legacy kicker uses the soft text colour to stay readable", () => {
    expect(homeCss).toMatch(
      /:root\[data-palette="legacy"\] \.hp-kicker\s*\{[^}]*color:\s*var\(--text-soft\)/,
    );
  });

  it("BR-01 the tiny home plate labels use the soft text colour in new themes", () => {
    expect(homeCss).toMatch(
      /:root\[data-palette\]:not\(\[data-palette="legacy"\]\) \.hp-object-head-state,\s*:root\[data-palette\]:not\(\[data-palette="legacy"\]\) \.hp-prov-label\s*\{[^}]*color:\s*var\(--text-soft\)/,
    );
    expect(homeCss).toMatch(
      /:root\[data-palette\]:not\(\[data-palette="legacy"\]\) \.hp-object-head-state\s*\{[^}]*opacity:\s*1/,
    );
  });
});
