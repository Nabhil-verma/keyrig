import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  new URL("../../../../.github/workflows/antigravity-agent.yml", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");
const INSTALLER_SHA = "588bcc376fb7c3ba60f3720bccb3c431644e1e19aebffb32db2be857dcbd15d5";
const NODE_PTY_INTEGRITY =
  "sha512-20JqtutY6JPXTUnL0ij1uad7Qe1baT46lyolh2sSENDd4sTzKZ4nmAFkeAARDKwmlLjPx6XKRlwRUxwjOy+lUg==";

describe("finding 9 the agent workflow pins downloads and refuses pairing inputs", () => {
  it("downloads and verifies the installer before running it", () => {
    expect(workflow).not.toMatch(/install\.sh[^\n]*\|\s*(bash|sh)/);
    const download = workflow.indexOf("install-antigravity.sh");
    const verify = workflow.indexOf(`${INSTALLER_SHA}  install-antigravity.sh`);
    const run = workflow.indexOf("bash install-antigravity.sh");
    expect(download).toBeGreaterThan(-1);
    expect(verify).toBeGreaterThan(download);
    expect(run).toBeGreaterThan(verify);
  });

  it("installs node-pty from a lockfile with a pinned integrity value", () => {
    expect(workflow).toContain("npm ci");
    const lock = JSON.parse(
      readFileSync(new URL("../../../../.github/agent/package-lock.json", import.meta.url), "utf8"),
    ) as { packages?: Record<string, { version?: string; integrity?: string }> };
    const entry = lock.packages?.["node_modules/node-pty"];
    expect(entry?.version).toBe("1.1.0");
    expect(entry?.integrity).toBe(NODE_PTY_INTEGRITY);
  });

  it("keeps pairing inputs and pairing environment values out of the workflow", () => {
    expect(workflow).not.toMatch(/workflow_dispatch:\n\s+inputs:/);
    expect(workflow).not.toMatch(/^\s+(pair|token|expires):\s*$/m);
    expect(workflow).not.toContain("inputs.pair");
    expect(workflow).not.toContain("inputs.token");
    expect(workflow).not.toContain("inputs.expires");
    expect(workflow).not.toContain("ANTIGRAVITY_PAIR_");
    expect(workflow).toContain("ANTIGRAVITY_RELAY: ${{ secrets.ANTIGRAVITY_RELAY }}");
  });
});
