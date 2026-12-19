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
