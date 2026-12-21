import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string): string =>
  readFileSync(new URL(`./${name}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const FILES = ["styles.css", "home.css", "workspace.css", "themes.css"] as const;
const CSS = Object.fromEntries(FILES.map((file) => [file, read(file)])) as Record<
  (typeof FILES)[number],
  string
>;

describe("UX-06 the Font size setting scales every text rule", () => {
  it("UX-06 small and large set the root font scale", () => {
    expect(CSS["styles.css"]).toMatch(/:root\[data-font-size="small"\]\s*\{[^}]*--font-scale:\s*0\.933333/);
    expect(CSS["styles.css"]).toMatch(/:root\[data-font-size="large"\]\s*\{[^}]*--font-scale:\s*1\.1/);
    expect(CSS["styles.css"]).not.toMatch(/\[data-font-size="(?:small|large)"\] body/);
  });

  it("UX-06 the type tokens follow the font scale", () => {
    for (const token of [
      "--text-2xs",
      "--text-xs",
      "--text-sm",
      "--text-base",
      "--text-lg",
      "--text-xl",
      "--text-2xl",
      "--text-3xl",
    ]) {
      expect(CSS["styles.css"]).toMatch(
        new RegExp(`${token}:\\s*calc\\(\\d+px \\* var\\(--font-scale\\)\\)`),
      );
    }
  });

  it("UX-06 no font size skips the font scale", () => {
    const failures: string[] = [];
    for (const file of FILES) {
      for (const match of CSS[file].matchAll(/font-size:\s*([^;}]+)/g)) {
        const value = (match[1] ?? "").trim();
        if (value === "0" || value === "inherit" || value === "initial" || value === "unset") continue;
        if (value.includes("var(--font-scale)") || value.includes("var(--text-")) continue;
        failures.push(`${file}: font-size: ${value}`);
      }
    }
    expect(failures).toEqual([]);
  });
});

describe("UX-06 the Density setting compacts the workspace", () => {
  it("UX-06 Compact tightens the workspace shell and settings", () => {
    const workspace = CSS["workspace.css"];
    expect(workspace).toMatch(/\[data-density="compact"\] \.ws-main\s*\{[^}]*padding:\s*var\(--space-4\)/);
    expect(workspace).toMatch(/\[data-density="compact"\] \.ws-head\s*\{[^}]*margin-bottom:\s*var\(--space-3\)/);
    expect(workspace).toMatch(/\[data-density="compact"\] \.ws-rail\s*\{[^}]*gap:\s*var\(--space-2\)/);
    expect(workspace).toMatch(/\[data-density="compact"\] \.ws-stream\s*\{[^}]*padding:\s*12px 14px 6px/);
    expect(workspace).toMatch(/\[data-density="compact"\] \.ws-composer\s*\{[^}]*padding:\s*8px 12px 10px/);
    expect(CSS["styles.css"]).toMatch(/\[data-density="compact"\] \.settings-panel\s*\{[^}]*padding:\s*14px/);
  });
});
