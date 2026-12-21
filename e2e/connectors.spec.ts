import { expect, test } from "@playwright/test";

const USERNAME = `mcp${Date.now().toString(36)}`;
const PASSWORD = "keyrig-mcp-password";

test("a connector scans its tools, needs consent, then runs one", async ({ page }) => {
  await page.goto("/app/settings/connections");
  await page.getByLabel("Username").fill(USERNAME);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.locator(".auth-submit").click();
  await expect(page.locator(".status-chip")).toContainText(USERNAME);
  await page.getByRole("complementary").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Connections", exact: true }).click();

  await page.locator("#connector-name").fill("Local tools");
  await page.locator("#connector-url").fill("http://127.0.0.1:8789/mcp");
  await page.getByRole("button", { name: "Add the connector" }).click();

  const row = page.locator(".settings-item--column").filter({ hasText: "Local tools" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("No consent");

  // The scan reads the tool list and nothing else.
  await row.getByRole("button", { name: "Scan the tools" }).click();
  await expect(row).toContainText("echo");
  await expect(row).toContainText("Allow this server?");

  // Consent is an explicit step, and it names the tools it allows.
  await row.getByRole("button", { name: "Allow 2 tools" }).click();
  await expect(row).toContainText("Allowed");

  // The run sends the arguments to the server and shows the text.
  await row.locator("textarea").fill('{"text":"hello from mcp"}');
  await row.getByRole("button", { name: "Run the tool" }).click();
  await expect(row.locator(".mcp-result")).toContainText("hello from mcp");

  // Revoke returns the row to the consent step.
  await row.getByRole("button", { name: "Revoke consent" }).click();
  await expect(row).toContainText("Allow this server?");
});
