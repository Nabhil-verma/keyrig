import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, isEffectOn, mergeSettings, normalizeSettings, resolveTheme } from "./settings";

describe("the settings keep only known values", () => {
  it("returns the defaults for an empty record", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps a valid theme, motion, density and accent", () => {
    const settings = normalizeSettings({
      theme: "system",
      motion: "reduced",
      density: "compact",
      accent: "#3DD6C6",
      rememberRoute: false,
      disabledProviders: ["openai"],
    });
    expect(settings).toEqual({
      theme: "system",
      palette: "obsidian",
      cursorFx: "on",
      clickFx: "on",
      motion: "reduced",
      density: "compact",
      accent: "#3dd6c6",
      accentContrast: "normal",
      fontSize: "medium",
      layoutWidth: "cozy",
      displayName: "",
      rememberRoute: false,
      autoLockMinutes: 15,
      lockOnHiddenMinutes: 5,
      instructions: "",
      dailyBudgetUsd: null,
      disabledProviders: ["openai"],
    });
  });

  it("drops an accent that is not a six digit hex colour", () => {
    expect(normalizeSettings({ accent: "red" }).accent).toBeNull();
    expect(normalizeSettings({ accent: "#fff" }).accent).toBeNull();
    expect(normalizeSettings({ accent: "#12345g" }).accent).toBeNull();
  });

  it("uses the stored theme when the record has no valid theme", () => {
    expect(normalizeSettings(null, "light").theme).toBe("light");
    expect(normalizeSettings({ theme: "purple" as never }, "light").theme).toBe("light");
  });

  it("keeps one entry for each disabled provider", () => {
    expect(normalizeSettings({ disabledProviders: ["openai", "openai", "ollama"] }).disabledProviders).toEqual([
      "openai",
      "ollama",
    ]);
  });

  it("turns off route memory only for a real false", () => {
    expect(normalizeSettings({ rememberRoute: false }).rememberRoute).toBe(false);
    expect(normalizeSettings({ rememberRoute: "no" as never }).rememberRoute).toBe(true);
  });

  it("PR-05 keeps the display name on one line and inside the limit", () => {
    expect(normalizeSettings({ displayName: "  Alex\nSmith  " }).displayName).toBe("Alex Smith");
    expect(normalizeSettings({ displayName: "x".repeat(80) }).displayName).toHaveLength(40);
    expect(normalizeSettings({ displayName: 7 as never }).displayName).toBe("");
  });

  it("B8 #4 keeps a safe auto-lock choice and drops a bad one", () => {
    expect(normalizeSettings({ autoLockMinutes: 30 }).autoLockMinutes).toBe(30);
    expect(normalizeSettings({ autoLockMinutes: null }).autoLockMinutes).toBeNull();
    expect(normalizeSettings({ autoLockMinutes: 0 }).autoLockMinutes).toBe(15);
    expect(normalizeSettings({ lockOnHiddenMinutes: 1 }).lockOnHiddenMinutes).toBe(1);
    expect(normalizeSettings({ lockOnHiddenMinutes: 500 }).lockOnHiddenMinutes).toBe(5);
  });

  it("keeps the guard instructions as text and drops a bad budget", () => {
    expect(normalizeSettings({ instructions: "  be brief\n" }).instructions).toBe("be brief");
    expect(normalizeSettings({ instructions: 7 as never }).instructions).toBe("");
    expect(normalizeSettings({ dailyBudgetUsd: 5 }).dailyBudgetUsd).toBe(5);
    expect(normalizeSettings({ dailyBudgetUsd: 0 }).dailyBudgetUsd).toBeNull();
    expect(normalizeSettings({ dailyBudgetUsd: Number.NaN }).dailyBudgetUsd).toBeNull();
  });
});

describe("AR-03 the palette and effect fields keep safe values", () => {
  it("AR-03 an old settings record loads and keeps the old values", () => {
    const settings = normalizeSettings({
      theme: "light",
      motion: "reduced",
      density: "compact",
      accent: "#3dd6c6",
      accentContrast: "high",
      fontSize: "large",
      layoutWidth: "wide",
      displayName: "Alex",
      rememberRoute: false,
      autoLockMinutes: null,
      lockOnHiddenMinutes: 30,
      instructions: "be brief",
      dailyBudgetUsd: 5,
      disabledProviders: ["openai"],
    });
    expect(settings.theme).toBe("light");
    expect(settings.motion).toBe("reduced");
    expect(settings.density).toBe("compact");
    expect(settings.accent).toBe("#3dd6c6");
    expect(settings.accentContrast).toBe("high");
    expect(settings.fontSize).toBe("large");
    expect(settings.layoutWidth).toBe("wide");
    expect(settings.displayName).toBe("Alex");
    expect(settings.rememberRoute).toBe(false);
    expect(settings.autoLockMinutes).toBeNull();
    expect(settings.lockOnHiddenMinutes).toBe(30);
    expect(settings.instructions).toBe("be brief");
    expect(settings.dailyBudgetUsd).toBe(5);
    expect(settings.disabledProviders).toEqual(["openai"]);
    expect(settings.palette).toBe("obsidian");
    expect(settings.cursorFx).toBe("on");
    expect(settings.clickFx).toBe("on");
  });

  it("AR-03 unknown palette and effect values use the defaults", () => {
    const settings = normalizeSettings({
      palette: "neon" as never,
      cursorFx: "maybe" as never,
      clickFx: "yes" as never,
    });
    expect(settings.palette).toBe("obsidian");
    expect(settings.cursorFx).toBe("on");
    expect(settings.clickFx).toBe("on");
    expect(normalizeSettings({ palette: "tide", cursorFx: "off", clickFx: "off" })).toMatchObject({
      palette: "tide",
      cursorFx: "off",
      clickFx: "off",
    });
  });

  it("AR-03 selecting Legacy keeps the effect settings", () => {
    const before = { ...DEFAULT_SETTINGS, palette: "aurum" as const, cursorFx: "on" as const, clickFx: "on" as const };
    const legacy = mergeSettings(before, { palette: "legacy" });
    expect(legacy.palette).toBe("legacy");
    expect(legacy.cursorFx).toBe("on");
    expect(legacy.clickFx).toBe("on");
  });

  it("AR-03 leaving Legacy restores the stored effect settings", () => {
    const legacy = mergeSettings(DEFAULT_SETTINGS, { palette: "legacy" });
    const left = mergeSettings(legacy, { palette: "tide" });
    expect(left.palette).toBe("tide");
    expect(left.cursorFx).toBe("on");
    expect(left.clickFx).toBe("on");
    const off = mergeSettings({ ...DEFAULT_SETTINGS, cursorFx: "off", clickFx: "off" }, { palette: "legacy" });
    const stillOff = mergeSettings(off, { palette: "obsidian" });
    expect(stillOff.cursorFx).toBe("off");
    expect(stillOff.clickFx).toBe("off");
  });

  it("AR-03 Legacy shows the effects as off and keeps the stored value for other themes", () => {
    const on = { ...DEFAULT_SETTINGS, palette: "aurum" as const, cursorFx: "on" as const, clickFx: "on" as const };
    expect(isEffectOn(on, "cursor")).toBe(true);
    expect(isEffectOn(on, "click")).toBe(true);
    expect(isEffectOn({ ...on, palette: "legacy" }, "cursor")).toBe(false);
    expect(isEffectOn({ ...on, palette: "legacy" }, "click")).toBe(false);
    const off = { ...on, cursorFx: "off" as const, clickFx: "off" as const };
    expect(isEffectOn(off, "cursor")).toBe(false);
    expect(isEffectOn({ ...off, palette: "legacy" }, "click")).toBe(false);
  });

  it("AR-03 reset returns the palette and the effects to the defaults", () => {
    const custom = {
      ...DEFAULT_SETTINGS,
      palette: "rosewood" as const,
      cursorFx: "off" as const,
      clickFx: "off" as const,
      theme: "light" as const,
    };
    expect(mergeSettings(custom, DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it("AR-03 a dark-only palette shows dark and keeps the saved Mode", () => {
    expect(resolveTheme("aurum", "light", "light")).toBe("dark");
    expect(resolveTheme("obsidian", "system", "light")).toBe("light");
    expect(resolveTheme("obsidian", "system", "dark")).toBe("dark");
    const settings = normalizeSettings({ palette: "ember", theme: "light" });
    expect(settings.theme).toBe("light");
    expect(settings.palette).toBe("ember");
  });
});
