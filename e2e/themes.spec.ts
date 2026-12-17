import { expect, test, type Page } from "@playwright/test";

const USERNAME = `themes${Date.now().toString(36)}`;
const PASSWORD = "keyrig-themes-password";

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
