import { expect, test, type Page } from "@playwright/test";

const USERNAME = `themes${Date.now().toString(36)}`;
const PASSWORD = "keyrig-themes-password";

const THEMES = [
  ["obsidian", "Obsidian"],
  ["legacy", "Legacy"],
  ["aurum", "Aurum"],
  ["tide", "Tide"],
  ["midnight", "Midnight"],
  ["ember", "Ember"],
  ["nebula", "Nebula"],
  ["rosewood", "Rosewood"],
  ["aurora", "Aurora"],
] as const;

async function openAppearance(page: Page): Promise<void> {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Create your keyrig account" })).toBeVisible();
  await page.getByLabel("Username").fill(USERNAME);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await page.getByRole("complementary").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
}

async function countFxPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas.theme-fx");
    if (canvas === null) {
      return -1;
    }
    const context = canvas.getContext("2d");
    if (context === null) {
      return -1;
    }
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] > 0) {
        count += 1;
      }
    }
    return count;
  });
}

test("UX-06 arrow keys change the theme", async ({ page }) => {
  await openAppearance(page);
  const group = page.getByRole("radiogroup", { name: "Theme" });
  await expect(group.getByRole("radio")).toHaveCount(9);

  const obsidian = group.getByRole("radio", { name: /^Obsidian\b/ });
  await expect(obsidian).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "obsidian");

  // Arrow keys move the focus and select the theme.
  await obsidian.focus();
  await page.keyboard.press("ArrowRight");
  const legacy = group.getByRole("radio", { name: /^Legacy\b/ });
  await expect(legacy).toBeFocused();
  await expect(legacy).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "legacy");
  await expect(page.getByText("Legacy sets the effects to off. You can turn them on.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cursor effect" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Click effect" })).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("ArrowRight");
  const aurum = group.getByRole("radio", { name: /^Aurum\b/ });
  await expect(aurum).toBeFocused();
  await expect(aurum).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "aurum");
  await expect(page.getByText("This theme has a dark mode only.")).toBeVisible();
  const mode = page.getByRole("group", { name: "Mode" });
  await expect(mode.getByRole("button", { name: "Dark" })).toBeDisabled();
  await expect(mode.getByRole("button", { name: "Light" })).toBeDisabled();
  await expect(mode.getByRole("button", { name: "System" })).toBeDisabled();

  await page.keyboard.press("ArrowLeft");
  await expect(legacy).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "legacy");

  // Home and the arrow keys wrap at the ends.
  await page.keyboard.press("Home");
  await expect(obsidian).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(group.getByRole("radio", { name: /^Aurora\b/ })).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "aurora");
});

test("UX-06 a weak custom accent keeps the selected segmented label readable", async ({ page }) => {
  await openAppearance(page);
  const mode = page.getByRole("group", { name: "Mode" });
  const dark = mode.getByRole("button", { name: "Dark" });

  await page.locator("#accent").fill("#111114");
  await expect(page.getByText("This accent is hard to see. Choose a different colour.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-accent-weak", "true");
  await expect(dark).toHaveCSS("color", "rgb(245, 245, 247)");
  await expect(dark).toHaveCSS("background-color", "rgb(24, 24, 29)");

  // Reset returns the theme accent, so the selected label uses the key colour again.
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("This accent is hard to see. Choose a different colour.")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-accent-weak", "true");
  await expect(dark).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("UX-06 each theme can be selected and stays after reload", async ({ page }) => {
  await openAppearance(page);
  const group = page.getByRole("radiogroup", { name: "Theme" });

  for (const [id, name] of THEMES) {
    const card = group.getByRole("radio", { name: new RegExp(`^${name}\\b`) });
    const wasSelected = (await card.getAttribute("aria-checked")) === "true";
    if (!wasSelected) {
      await card.click();
    }
    await expect(card).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-palette", id);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("keyrig.palette"))).toBe(id);
    if (!wasSelected) {
      // A user change also writes the versioned settings record.
      await expect
        .poll(() =>
          page.evaluate(() => {
            const raw = localStorage.getItem("keyrig.settings.v1");
            const settings = raw === null ? {} : (JSON.parse(raw) as { data?: { palette?: string } });
            return settings.data?.palette;
          }),
        )
        .toBe(id);
    }
  }

  // Aurora is the last selection. It must survive a full reload.
  await page.reload();
  await expect(page.locator(".auth-submit")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "aurora");
});

test("AR-03 the saved theme is on html before React starts", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("keyrig.palette", "nebula");
      localStorage.setItem("keyrig.theme", "light");
    } catch {
      // Storage can be blocked in a private window. The app still starts.
    }
  });
  await page.route("**/src/app/main.tsx*", (route) => route.abort());
  await page.goto("/");
  // Nebula has a dark mode only, so the boot script applies dark.
  await expect(page.locator("html")).toHaveAttribute("data-palette", "nebula");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("UX-06 a theme change reveals from the click point", async ({ page }) => {
  await openAppearance(page);
  await page.evaluate(() => {
    const root = document.documentElement;
    const store = window as unknown as {
      __themeReveals?: Array<{
        keyframes: { clipPath?: string[] };
        options: { duration?: number; easing?: string; pseudoElement?: string };
      }>;
    };
    store.__themeReveals = [];
    const original = root.animate.bind(root);
    root.animate = ((keyframes: unknown, options: unknown) => {
      store.__themeReveals?.push({
        keyframes: keyframes as { clipPath?: string[] },
        options: (options ?? {}) as { duration?: number; easing?: string; pseudoElement?: string },
      });
      return original(
        keyframes as Parameters<typeof original>[0],
        options as Parameters<typeof original>[1],
      );
    }) as typeof root.animate;
  });

  const group = page.getByRole("radiogroup", { name: "Theme" });
  const aurum = group.getByRole("radio", { name: /^Aurum\b/ });
  const box = await aurum.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }
  const clickX = box.x + box.width / 2;
  const clickY = box.y + box.height / 2;
  await page.mouse.click(clickX, clickY);
  await expect(page.locator("html")).toHaveAttribute("data-palette", "aurum");

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __themeReveals?: unknown[] }).__themeReveals?.length ?? 0,
      ),
    )
    .toBeGreaterThan(0);

  const reveals = await page.evaluate(
    () =>
      (
        window as unknown as {
          __themeReveals?: Array<{
            keyframes: { clipPath?: string[] };
            options: { duration?: number; easing?: string; pseudoElement?: string };
          }>;
        }
      ).__themeReveals ?? [],
  );
  const reveal = reveals.find((item) => item.options?.pseudoElement === "::view-transition-new(root)");
  expect(reveal).toBeTruthy();
  expect(reveal?.options.duration).toBe(520);
  expect(reveal?.options.easing).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
  const start = /^circle\(0px at ([0-9.]+)px ([0-9.]+)px\)$/.exec(reveal?.keyframes.clipPath?.[0] ?? "");
  expect(start).not.toBeNull();
  expect(Math.abs(Number(start?.[1]) - clickX)).toBeLessThan(1);
  expect(Math.abs(Number(start?.[2]) - clickY)).toBeLessThan(1);
  expect(reveal?.keyframes.clipPath?.[1]).toMatch(/^circle\([0-9.]+px at [0-9.]+px [0-9.]+px\)$/);
});

test("UX-06 SceneView grid colours update when the theme changes", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "keyrig.agent.v1",
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: {
            enabled: true,
            enabledTools: ["create_scene"],
            autoApproveWrites: false,
            acknowledgedVersion: 1,
          },
        }),
      );
    } catch {
      // Storage can be blocked in a private window. The app still starts.
    }
  });
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Create your keyrig account" })).toBeVisible();
  await page.getByLabel("Username").fill(USERNAME);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();

  // Add a local key and point the route at the fake provider.
  await page.getByRole("complementary").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Keys", exact: true }).click();
  await expect(page.locator("#key-provider")).toBeVisible();
  await page.locator("#key-provider").selectOption("openai-compatible");
  await page.locator("#key-label").fill("Local test key");
  await page.locator("#key-secret").fill("local-test-key");
  await page.getByRole("button", { name: "Save the key" }).click();
  await expect(page.locator("#vault-body .key-card")).toHaveCount(1);
  await page.getByRole("complementary").getByRole("link", { name: "Chat", exact: true }).click();
  await page.getByRole("button", { name: "Provider and model" }).click();
  await expect(page.locator("#provider")).toBeVisible();
  await page.locator("#provider").selectOption("openai-compatible");
  await page.locator("#base-url").fill("http://127.0.0.1:8788/v1");
  await expect(page.locator("#model option[value='fake-model']")).toHaveCount(1);
  await page.locator("#model").selectOption("fake-model");
  await page.locator(".ws-popover").getByRole("button", { name: "Close" }).click();

  // The fake provider returns one create_scene call for this prompt.
  await expect(page.locator(".ws-head-actions")).toContainText("1 tools");
  await page.getByLabel("Prompt").fill("scene-grid");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const canvas = page.locator(".scene-canvas canvas");
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".scene-head")).toContainText("1 node");
  await expect(page.locator(".ws-msg--ai").last().locator(".ws-message-body")).toContainText("local test provider");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    (window as unknown as { __sceneCanvas?: Element | null }).__sceneCanvas = document.querySelector(
      ".scene-canvas canvas",
    );
  });

  // The scene background and nodes stay fixed. Only the grid reads the theme.
  const before = await canvas.screenshot();
  await page.evaluate(() => {
    document.documentElement.dataset.palette = "legacy";
    document.documentElement.dataset.theme = "light";
  });
  await expect(page.locator("html")).toHaveAttribute("data-palette", "legacy");
  await page.waitForTimeout(150);
  const after = await canvas.screenshot();
  expect(after.equals(before)).toBe(false);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __sceneCanvas?: Element | null }).__sceneCanvas ===
        document.querySelector(".scene-canvas canvas"),
    ),
  ).toBe(true);
});

test("UX-06 reduced motion creates no effects canvas", async ({ page }) => {
  await openAppearance(page);
  const fx = page.locator("canvas.theme-fx");
  await expect(fx).toHaveCount(1);

  const motion = page.getByRole("group", { name: "Motion" });
  await motion.getByRole("button", { name: "Reduced" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await expect(fx).toHaveCount(0);

  await motion.getByRole("button", { name: "Full" }).click();
  await expect(fx).toHaveCount(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(fx).toHaveCount(0);
});

test.describe("touch pointer", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("UX-06 a touch device gets no cursor effect", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("canvas.theme-fx")).toHaveCount(1);
    expect(
      await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches),
    ).toBe(false);

    // A touch pointer move must not draw a cursor mark.
    await page.evaluate(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 160,
          clientY: 260,
          pointerType: "touch",
          bubbles: true,
        }),
      );
    });
    await page.waitForTimeout(150);
    expect(await countFxPixels(page)).toBe(0);

    // A tap may show a click burst, but no cursor mark stays.
    await page.touchscreen.tap(100, 200);
    await page.waitForTimeout(1300);
    expect(await countFxPixels(page)).toBe(0);
  });
});
