import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "keyrig-pages-password";

/** The local day, in the same shape that the streak record uses. */
function localDay(date: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

async function signIn(page: Page, username: string): Promise<void> {
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".status-chip")).toContainText(username);
}

test("the public home stops the route deck and ticker under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(300);

  const ticker = page.locator(".hp-ticker-track");
  await expect(ticker).toBeAttached();
  expect(await ticker.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");

  const card = page.locator(".hp-card").first();
  const before = await card.evaluate((element) => getComputedStyle(element).transform);
  await page.locator("#rig").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const after = await card.evaluate((element) => getComputedStyle(element).transform);
  expect(after).toBe(before);
});

test("PR-01 /settings redirects to the signed-in settings page", async ({ page }) => {
  const username = `sroute${Date.now().toString(36)}`;
  await page.goto("/settings");
  await expect(page.locator(".auth-card")).toBeVisible();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.getByRole("heading", { name: "Settings and API keys" })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/settings$/);
});

test("the marketplace and the requests pages work without the backend", async ({ page }) => {
  await page.goto("/marketplace");

  // 1. The page opens and says plainly that the list needs the backend.
  await expect(page.getByRole("heading", { name: /Tools from other rigs/ })).toBeVisible();
  await expect(page.getByText("The marketplace needs the optional backend.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Publish one of your tools" })).toBeVisible();

  // 2. The header moves to the requests page, not a reload.
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Requests", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: /Ask for the next part/ })).toBeVisible();
  await expect(page.getByText("The backend is off on this site.")).toBeVisible();

  // 3. A local suggestion needs no captcha. Its vote is visible.
  await page.getByLabel("Title").fill("Export the week cost as CSV");
  await expect(page.getByText("The captcha is not set up on this site.")).toHaveCount(0);
  await page.getByRole("button", { name: "Send the request" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Vote for Export the week cost as CSV" }),
  ).toBeVisible();
  await expect(page.getByText("Export the week cost as CSV")).toBeVisible();
});

test("the dashboard shows the streak of this device", async ({ page }) => {
  const username = `streak${Date.now().toString(36)}`;
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);

  await page.goto("/app");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".status-chip")).toContainText(username);

  // The streak record is a device record, so this test can seed it directly.
  await page.evaluate(
    ({ key, days, best }) => {
      localStorage.setItem(
        key,
        JSON.stringify({ schemaVersion: 1, appliedMigrations: [], data: { days, best } }),
      );
    },
    {
      key: "keyrig.streak.v1",
      days: [localDay(yesterday), localDay(today)],
      best: 2,
    },
  );

  await page.reload();
  await signIn(page, username);

  const streak = page.locator(".stat-card").filter({ hasText: "Streak" });
  await expect(streak.locator(".stat-value")).toHaveText("2");
  await expect(streak).toContainText("Best 2");
});

test("a deleted chat can be undone", async ({ page }) => {
  const username = `undo${Date.now().toString(36)}`;

  await page.goto("/app");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".status-chip")).toContainText(username);

  // Sign out first: the first chat of the account still has a pending save.
  await page.getByRole("button", { name: `Sign out of ${username}` }).click();
  await expect(page.locator(".auth-card")).toBeVisible();

  // The chat record is a device record, so this test can seed it directly.
  await page.evaluate(
    ({ key, at }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: [
            {
              id: "thread_undo",
              title: "Keep me",
              createdAt: at,
              updatedAt: at,
              messages: [{ id: "m1", role: "user", content: "Keep me", at }],
            },
          ],
        }),
      );
    },
    { key: `keyrig.account.${username}.keyrig.threads.v1`, at: new Date().toISOString() },
  );

  await page.reload();
  await signIn(page, username);

  await expect(page.locator(".ws-thread-title", { hasText: "Keep me" })).toHaveCount(1);

  // 1. Open the chat from the sidebar. Deleting the chat hides it and offers the undo.
  await page.locator(".ws-thread-title", { hasText: "Keep me" }).click();
  await page.getByRole("button", { name: "Delete Keep me" }).click();
  await expect(page.locator(".ws-thread-title", { hasText: "Keep me" })).toHaveCount(0);
  await expect(page.locator(".ws-undo")).toContainText("Keep me");

  // 2. Undo puts it back and closes the bar.
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".ws-undo")).toHaveCount(0);
  await expect(page.locator(".ws-thread-title", { hasText: "Keep me" })).toHaveCount(1);
});

test("BUG-04 shows the cache-write count of a saved answer", async ({ page }) => {
  const username = `write${Date.now().toString(36)}`;

  await page.goto("/app");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".status-chip")).toContainText(username);

  // Sign out first: the first chat of the account still has a pending save.
  await page.getByRole("button", { name: `Sign out of ${username}` }).click();
  await expect(page.locator(".auth-card")).toBeVisible();

  // The chat record is a device record, so this test can seed it directly.
  await page.evaluate(
    ({ key, at }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: [
            {
              id: "thread_write",
              title: "Cache write",
              createdAt: at,
              updatedAt: at,
              messages: [
                { id: "m1", role: "user", content: "Cache write", at },
                {
                  id: "m2",
                  role: "assistant",
                  content: "Hello from the cache.",
                  at,
                  model: "claude-sonnet-4-5",
                  keyLabel: "work key",
                  inputTokens: 100,
                  outputTokens: 42,
                  cachedTokens: 800,
                  cacheWriteTokens: 20,
                  cacheState: "hit",
                  costUsd: 0.001,
                  pricingKnown: true,
                },
              ],
            },
          ],
        }),
      );
    },
    { key: `keyrig.account.${username}.keyrig.threads.v1`, at: new Date().toISOString() },
  );

  await page.reload();
  await signIn(page, username);

  await page.locator(".ws-thread-title", { hasText: "Cache write" }).click();
  await expect(page.locator(".ws-meta")).toContainText("800 cached");
  await expect(page.locator(".ws-meta")).toContainText("20 written");
});
