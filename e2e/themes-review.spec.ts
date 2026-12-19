import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "keyrig-reviews-password";

async function signInFresh(page: Page): Promise<void> {
  const user = `review${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Create your keyrig account" })).toBeVisible();
  await page.getByLabel("Username").fill(user);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
}

async function openAppearance(page: Page): Promise<void> {
  await signInFresh(page);
  await page.getByRole("complementary").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
}

function card(page: Page, name: string) {
  return page
    .getByRole("radiogroup", { name: "Theme" })
    .getByRole("radio", { name: new RegExp(`^${name}\\b`) });
}

async function setAccent(page: Page, colour: string): Promise<void> {
  await page.locator("#accent").evaluate((input, value) => {
    const el = input as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, colour);
}

async function readColours(page: Page) {
  return page.evaluate(() => {
    const token = (name: string): string => {
      const probe = document.createElement("span");
      probe.style.color = `var(${name})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    const tokenBg = (name: string): string => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = `var(${name})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value;
    };
    const host = document.createElement("div");
    host.innerHTML = [
      '<span class="chip chip--warn"></span>',
      '<div class="callout callout--warn"></div>',
      '<div class="callout callout--danger"></div>',
      '<p class="inline-error callout"></p>',
      '<div class="error-card"><span class="error-glyph"></span></div>',
      '<div class="ws-budget-bar"><span></span></div>',
      '<div class="ws-day-bar"></div>',
      '<span class="dash-cost-total"></span>',
      '<span class="tool-diff-line--add"></span>',
      '<span class="tool-diff-line--remove"></span>',
    ].join("");
    document.body.appendChild(host);
    const pick = (selector: string, property: "color" | "backgroundColor" | "borderLeftColor") => {
      const element = host.querySelector(selector);
      return element === null ? null : getComputedStyle(element)[property];
    };
    const result = {
      amber: token("--amber"),
      amberSoft: tokenBg("--amber-soft"),
      cyan: token("--cyan"),
      warn: token("--warn"),
      warnText: token("--warn-text"),
      error: token("--error"),
      errorText: token("--error-text"),
      errorSoft: tokenBg("--error-soft"),
      textSoft: token("--text-soft"),
      cyanText: token("--cyan-text"),
      amberText: token("--amber-text"),
      warnChipColor: pick(".chip--warn", "color"),
      warnCalloutBorder: pick(".callout--warn", "borderLeftColor"),
      dangerCalloutBorder: pick(".callout--danger", "borderLeftColor"),
      inlineErrorBg: pick(".inline-error.callout", "backgroundColor"),
      errorGlyphColor: pick(".error-glyph", "color"),
      budgetBar: pick(".ws-budget-bar span", "backgroundColor"),
      dayBar: pick(".ws-day-bar", "backgroundColor"),
      costTotal: pick(".dash-cost-total", "color"),
      diffAdd: pick(".tool-diff-line--add", "color"),
      diffRemove: pick(".tool-diff-line--remove", "color"),
    };
    host.remove();
    return result;
  });
}

test("UX-06 rapid arrow keys keep every step in ThemePicker", async ({ page }) => {
  await openAppearance(page);
  await card(page, "Obsidian").focus();
  await page.evaluate(() => {
    const element = document.activeElement;
    for (let index = 0; index < 3; index += 1) {
      element?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
      );
    }
  });
  await expect(page.locator("html")).toHaveAttribute("data-palette", "tide");
  await expect(card(page, "Tide")).toBeFocused();
  await expect(card(page, "Tide")).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("keyrig.settings.v1");
        return raw === null ? null : (JSON.parse(raw) as { data?: { palette?: string } }).data?.palette;
      }),
    )
    .toBe("tide");

  // A fast right then left returns to Obsidian.
  await page.waitForTimeout(700);
  await card(page, "Obsidian").click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "obsidian");
  await page.waitForTimeout(700);
  await card(page, "Obsidian").focus();
  await page.evaluate(() => {
    const element = document.activeElement;
    for (const key of ["ArrowRight", "ArrowLeft"]) {
      element?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    }
  });
  await expect(card(page, "Obsidian")).toBeFocused();
  await page.waitForTimeout(800);
  await expect(page.locator("html")).toHaveAttribute("data-palette", "obsidian");
  await expect(card(page, "Obsidian")).toHaveAttribute("aria-checked", "true");
});

test("UX-06 rapid Mode clicks keep the last choice", async ({ page }) => {
  await openAppearance(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // Click Light then Dark before the view transition updates the saved value.
  await page.evaluate(() => {
    const group = document.querySelector<HTMLElement>('[role="group"][aria-label="Mode"]');
    const buttons = Array.from(group?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    for (const name of ["Light", "Dark"]) {
      buttons.find((button) => button.textContent?.trim() === name)?.click();
    }
  });
  await page.waitForTimeout(900);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("keyrig.mode"))).toBe("dark");
  const mode = page.getByRole("group", { name: "Mode" });
  await expect(mode.getByRole("button", { name: "Dark", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(mode.getByRole("button", { name: "Light", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("UX-06 Font size and Density change the workspace layout", async ({ page }) => {
  await openAppearance(page);
  const heading = page.locator(".settings-panel-head h2").first();
  const headingSize = () =>
    heading.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

  expect(await headingSize()).toBe(20);
  const font = page.getByRole("group", { name: "Font size" });
  await font.getByRole("button", { name: "Large", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font-size", "large");
  await expect.poll(headingSize).toBe(22);
  expect(
    await page
      .locator("body")
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
  ).toBeCloseTo(16.5, 2);
  await font.getByRole("button", { name: "Small", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font-size", "small");
  await expect.poll(headingSize).toBeCloseTo(18.67, 1);
  await font.getByRole("button", { name: "Medium", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font-size", "medium");
  await expect.poll(headingSize).toBe(20);

  const density = page.getByRole("group", { name: "Density" });
  const panel = page.locator(".settings-panel").first();
  await expect(panel).toHaveCSS("padding-top", "24px");
  await density.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
  await expect(panel).toHaveCSS("padding-top", "14px");

  const nav = (name: string) =>
    page.getByRole("complementary").getByRole("link", { name, exact: true });
  await nav("Chat").click();
  await expect(page.locator(".ws-main")).toHaveCSS("padding-top", "16px");

  await nav("Settings").click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  const densityAgain = page.getByRole("group", { name: "Density" });
  await expect(densityAgain).toBeVisible();
  await densityAgain.getByRole("button", { name: "Comfortable", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-density", "comfortable");
  await nav("Chat").click();
  await expect(page.locator(".ws-main")).toHaveCSS("padding-top", "24px");
});

test("AR-03 Legacy shows effects off and restores them on another theme", async ({ page }) => {
  await openAppearance(page);
  const cursor = page.getByRole("button", { name: "Cursor effect" });
  const click = page.getByRole("button", { name: "Click effect" });
  await expect(cursor).toHaveAttribute("aria-pressed", "true");
  await expect(click).toHaveAttribute("aria-pressed", "true");

  await card(page, "Legacy").click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "legacy");
  await expect(page.getByText("Legacy sets the effects to off. You can turn them on.")).toBeVisible();
  await expect(page.getByText("Choose another theme to use them.")).toBeVisible();
  await expect(cursor).toBeDisabled();
  await expect(cursor).toHaveAttribute("aria-pressed", "false");
  await expect(click).toBeDisabled();
  await expect(click).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("keyrig.settings.v1");
        return raw === null ? null : (JSON.parse(raw) as { data?: { cursorFx?: string } }).data?.cursorFx;
      }),
    )
    .toBe("on");

  await page.waitForTimeout(700);
  await card(page, "Tide").click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "tide");
  await expect(cursor).toBeEnabled();
  await expect(cursor).toHaveAttribute("aria-pressed", "true");
  await expect(click).toBeEnabled();
  await expect(click).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Choose another theme to use them.")).toHaveCount(0);
});

test("UX-06 a custom accent sets the contrast ink and effect tokens", async ({ page }) => {
  await openAppearance(page);
  await setAccent(page, "#ffe14d");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--amber").trim()))
    .toBe("#ffe14d");

  const tokens = await page.evaluate(() => {
    const root = document.documentElement;
    const style = root.style;
    const button = document.createElement("button");
    button.className = "btn btn--primary";
    button.textContent = "Probe";
    document.body.appendChild(button);
    const buttonStyle = getComputedStyle(button);
    const result = {
      amberStrong: style.getPropertyValue("--amber-strong").trim(),
      onAccent: style.getPropertyValue("--on-accent").trim(),
      fx: style.getPropertyValue("--fx-color").trim(),
      stateLine: style.getPropertyValue("--state-line-amber").trim(),
      mark: style.getPropertyValue("--mark-amber").trim(),
      buttonColor: buttonStyle.color,
      buttonBackground: buttonStyle.backgroundColor,
    };
    button.remove();
    return result;
  });
  expect(tokens.amberStrong).toBe("#d1b93f");
  expect(tokens.onAccent).toBe("#050506");
  expect(tokens.fx).toBe("#ffe14d");
  expect(tokens.stateLine).toContain("color-mix");
  expect(tokens.stateLine).toContain("#ffe14d");
  expect(tokens.mark).toBe("#ffe14d");
  expect(tokens.buttonColor).toBe("rgb(5, 5, 6)");
  expect(tokens.buttonBackground).toBe("rgb(255, 225, 77)");

  await page.getByRole("button", { name: "Reset" }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--on-accent").trim()))
    .toBe("");
  const afterReset = await page.evaluate(() => {
    const style = document.documentElement.style;
    return {
      amber: style.getPropertyValue("--amber").trim(),
      amberStrong: style.getPropertyValue("--amber-strong").trim(),
      fx: style.getPropertyValue("--fx-color").trim(),
      stateLine: style.getPropertyValue("--state-line-amber").trim(),
      mark: style.getPropertyValue("--mark-amber").trim(),
      weak: document.documentElement.dataset.accentWeak ?? null,
    };
  });
  expect(afterReset).toEqual({
    amber: "",
    amberStrong: "",
    fx: "",
    stateLine: "",
    mark: "",
    weak: null,
  });
});

test("UX-06 System mode saves keyrig.mode and boots from the system preference", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openAppearance(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("keyrig.mode"))).toBe("dark");

  const mode = page.getByRole("group", { name: "Mode" });
  await mode.getByRole("button", { name: "System" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("keyrig.mode"))).toBe("system");

  // A stale resolved theme must not override System mode at boot.
  await page.evaluate(() => localStorage.setItem("keyrig.theme", "dark"));
  await page.waitForTimeout(700);
  await page.route("**/src/app/main.tsx*", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "obsidian");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("BR-01 app reduced motion stops the home and vault scenes", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("keyrig.palette", "nebula");
      localStorage.setItem("keyrig.theme", "dark");
      localStorage.setItem("keyrig.mode", "dark");
      localStorage.setItem(
        "keyrig.settings.v1",
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: { palette: "nebula", theme: "dark", motion: "reduced" },
        }),
      );
    } catch {
      // Storage can be blocked in a private window. The app still starts.
    }
  });
  await page.goto("/");
  const home = page.locator(".hp-object");
  await expect(home.locator("canvas")).toBeVisible({ timeout: 15000 });
  await expect(home).toHaveAttribute("data-motion", "still");
  // Wait for the hero plate entry animation to settle before the still compare.
  await page.waitForTimeout(1800);
  const homeA = await home.screenshot();
  await page.waitForTimeout(700);
  const homeB = await home.screenshot();
  expect(homeB.equals(homeA)).toBe(true);

  // A runtime Motion change stops the scene at once.
  await page.evaluate(() => {
    document.documentElement.dataset.motion = "full";
  });
  await expect(home).toHaveAttribute("data-motion", "full");
  await page.evaluate(() => {
    document.documentElement.dataset.motion = "reduced";
  });
  await expect(home).toHaveAttribute("data-motion", "still");
  await page.waitForTimeout(300);
  const homeC = await home.screenshot();
  await page.waitForTimeout(700);
  const homeD = await home.screenshot();
  expect(homeD.equals(homeC)).toBe(true);

  await page.goto("/app");
  const vault = page.locator(".vault-scene-canvas");
  await expect(vault.locator("canvas")).toBeVisible({ timeout: 15000 });
  await expect(vault).toHaveAttribute("data-motion", "still");
  await page.waitForTimeout(1800);
  const vaultA = await vault.screenshot();
  await page.waitForTimeout(700);
  const vaultB = await vault.screenshot();
  expect(vaultB.equals(vaultA)).toBe(true);
});

test("BR-02 a custom accent gives the 3D scene no colour warnings", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") {
      warnings.push(message.text());
    }
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem("keyrig.palette", "obsidian");
      localStorage.setItem("keyrig.theme", "light");
      localStorage.setItem("keyrig.mode", "light");
      localStorage.setItem(
        "keyrig.settings.v1",
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: { palette: "obsidian", theme: "light", accent: "#ffe14d" },
        }),
      );
    } catch {
      // Storage can be blocked in a private window. The app still starts.
    }
  });
  await page.goto("/");
  await expect(page.locator(".hp-object canvas")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1200);
  expect(warnings.filter((text) => /Unknown color|THREE\.Color/i.test(text))).toEqual([]);
  const strong = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--amber-strong").trim(),
  );
  expect(strong).toBe("#d1b93f");
});

test("BR-02 warnings, errors and costs use their own colours and keep Legacy", async ({ page }) => {
  await openAppearance(page);
  await card(page, "Nebula").click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "nebula");
  const nebula = await readColours(page);
  expect(nebula.warnChipColor).toBe(nebula.warnText);
  expect(nebula.warnChipColor).not.toBe(nebula.amber);
  expect(nebula.warnCalloutBorder).toBe(nebula.warn);
  expect(nebula.dangerCalloutBorder).toBe(nebula.error);
  expect(nebula.inlineErrorBg).toBe(nebula.errorSoft);
  expect(nebula.errorGlyphColor).toBe(nebula.errorText);
  expect(nebula.errorGlyphColor).not.toBe(nebula.amber);
  expect(nebula.budgetBar).toBe(nebula.cyan);
  expect(nebula.dayBar).toBe(nebula.cyan);
  expect(nebula.costTotal).toBe(nebula.cyanText);
  expect(nebula.diffAdd).toBe(nebula.textSoft);
  expect(nebula.diffRemove).toBe(nebula.errorText);

  await page.waitForTimeout(700);
  await card(page, "Legacy").click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "legacy");
  const legacy = await readColours(page);
  expect(legacy.warnChipColor).toBe(legacy.amberText);
  expect(legacy.warnCalloutBorder).toBe(legacy.cyan);
  expect(legacy.dangerCalloutBorder).toBe(legacy.amber);
  expect(legacy.inlineErrorBg).toBe(legacy.amberSoft);
  expect(legacy.errorGlyphColor).toBe(legacy.amberText);
  expect(legacy.budgetBar).toBe(legacy.amber);
  expect(legacy.dayBar).toBe(legacy.amber);
  expect(legacy.costTotal).toBe(legacy.amberText);
  expect(legacy.diffAdd).toBe(legacy.cyanText);
  expect(legacy.diffRemove).toBe(legacy.amberText);
});
