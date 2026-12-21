import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { PALETTES, isDarkOnlyPalette } from "./palettes";

const source = readFileSync(new URL("../../public/theme-init.js", import.meta.url), "utf8");

interface BootOptions {
  systemLight?: boolean;
  matchMedia?: boolean;
  blocked?: boolean;
}

/** Run the boot script with a fake window and document. */
function boot(storage: Record<string, string>, options: BootOptions = {}): Record<string, string> {
  const dataset: Record<string, string> = {};
  const window: Record<string, unknown> = {
    localStorage: {
      getItem(key: string): string | null {
        if (options.blocked === true) {
          throw new Error("blocked");
        }
        return Object.prototype.hasOwnProperty.call(storage, key) ? (storage[key] ?? null) : null;
      },
    },
  };
  if (options.matchMedia !== false) {
    window.matchMedia = (query: string) => ({
      matches: query === "(prefers-color-scheme: light)" && options.systemLight === true,
    });
  }
  runInNewContext(source, {
    window,
    document: { documentElement: { dataset } },
  });
  return dataset;
}

describe("UX-06 the boot script applies the palette and Mode before the first paint", () => {
  it("UX-06 applies System mode from the system light preference", () => {
    expect(boot({ "keyrig.palette": "obsidian", "keyrig.mode": "system" }, { systemLight: true }).theme).toBe(
      "light",
    );
    expect(boot({ "keyrig.palette": "obsidian", "keyrig.mode": "system" }, { systemLight: false }).theme).toBe(
      "dark",
    );
  });

  it("UX-06 applies the saved Mode before a stale resolved theme", () => {
    const light = boot({
      "keyrig.palette": "obsidian",
      "keyrig.mode": "light",
      "keyrig.theme": "dark",
    });
    expect(light.theme).toBe("light");
    const system = boot(
      { "keyrig.palette": "obsidian", "keyrig.mode": "system", "keyrig.theme": "dark" },
      { systemLight: true },
    );
    expect(system.theme).toBe("light");
  });

  it("UX-06 keeps a dark-only palette dark when Mode or the system asks for light", () => {
    expect(boot({ "keyrig.palette": "aurum", "keyrig.mode": "light" }).theme).toBe("dark");
    expect(boot({ "keyrig.palette": "tide", "keyrig.mode": "system" }, { systemLight: true }).theme).toBe("dark");
  });

  it("UX-06 falls back to the stored theme when keyrig.mode is missing or unknown", () => {
    expect(boot({ "keyrig.palette": "obsidian", "keyrig.theme": "light" }).theme).toBe("light");
    expect(
      boot({ "keyrig.palette": "obsidian", "keyrig.theme": "light", "keyrig.mode": "neon" }).theme,
    ).toBe("light");
    expect(boot({}).palette).toBe("obsidian");
    expect(boot({ "keyrig.palette": "neon" }).palette).toBe("obsidian");
  });

  it("UX-06 boots every palette and keeps the dark-only list in sync", () => {
    for (const palette of PALETTES) {
      const result = boot(
        { "keyrig.palette": palette.id, "keyrig.mode": "light", "keyrig.theme": "light" },
        { systemLight: true },
      );
      expect(result.palette).toBe(palette.id);
      expect(result.theme).toBe(isDarkOnlyPalette(palette.id) ? "dark" : "light");
    }
  });

  it("UX-06 boots dark obsidian when storage is blocked or matchMedia is missing", () => {
    expect(boot({ "keyrig.palette": "tide" }, { blocked: true })).toEqual({
      palette: "obsidian",
      theme: "dark",
    });
    const noMedia = boot(
      { "keyrig.palette": "obsidian", "keyrig.mode": "system" },
      { matchMedia: false, systemLight: true },
    );
    expect(noMedia.theme).toBe("dark");
  });
});
