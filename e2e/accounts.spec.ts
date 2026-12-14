import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "keyrig-duplicate-password";

/** The key vault lives on the Settings page. Opening it proves the session is live. */
async function openKeys(page: Page): Promise<void> {
  await page.getByRole("complementary").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Keys", exact: true }).click();
  await expect(page.locator("#key-provider")).toBeVisible();
}

async function closeDrawer(page: Page): Promise<void> {
  await page.getByRole("complementary").getByRole("link", { name: "Dashboard", exact: true }).click();
}

test("a second account with the same username is refused on this origin", async ({ page }) => {
  const username = `dupe${Date.now().toString(36)}`;
  await page.goto("/app");

  // 1. Create the first account.
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await openKeys(page);
  await closeDrawer(page);

  // 2. Sign out. The form opens on Create account again.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator(".auth-card")).toBeVisible();

  // 3. The same name is refused, even with the same password.
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.getByText("already in use on this device")).toBeVisible();
  await expect(page.locator(".auth-card")).toBeVisible();

  // 4. Signing in still opens the first account.
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await openKeys(page);
  await expect(page.locator(".status-chip")).toContainText(username);
});
