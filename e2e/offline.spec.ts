import { expect, test } from "@playwright/test";

const PREVIEW = "http://127.0.0.1:5200";

test("PV-01 a production build starts offline from the shell", async ({ page, context }) => {
  await page.goto(`${PREVIEW}/`);
  await expect(page.getByRole("heading", { name: /One key/ })).toBeVisible();

  // Wait for the worker, then reload once so it controls the page and caches
  // the hashed scripts. The install step caches only the shell.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const name = names.find((item) => item.startsWith("keyrig-shell-")) ?? "";
    const cache = await caches.open(name);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
  expect(cached).toContain("/index.html");
  expect(cached.some((path) => path.startsWith("/api/"))).toBe(false);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: /One key/ })).toBeVisible();
  await context.setOffline(false);
});

test("PV-01 the app works offline with a saved theme", async ({ page, context }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("keyrig.palette", "tide");
      localStorage.setItem("keyrig.theme", "light");
      localStorage.setItem(
        "keyrig.settings.v1",
        JSON.stringify({
          schemaVersion: 1,
          appliedMigrations: [],
          data: { palette: "tide", theme: "light" },
        }),
      );
    } catch {
      // Storage can be blocked in a private window. The app still starts.
    }
  });
  await page.goto(`${PREVIEW}/`);
  await expect(page.locator("html")).toHaveAttribute("data-palette", "tide");
  // Tide has a dark mode only.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: /One key/ })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "tide");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await context.setOffline(false);
});
