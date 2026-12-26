import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

describe("UI fix wiring", () => {
  it("keeps Escape, Tab trapping and focus restore in the tool warning (note 6)", () => {
    const source = read("../components/ToolWarningDialog.tsx");
    expect(source).toContain('event.key === "Escape"');
    expect(source).toContain('event.key !== "Tab"');
    expect(source).toContain("tabIndex={-1}");
    expect(source).toContain("onCloseRef.current()");
    expect(source).toContain("previous?.focus()");
  });

  it("keeps member model limits when a super key is saved (note 7)", () => {
    const source = read("../components/SuperKeysPanel.tsx");
    expect(source).toContain("preservedMemberModels(previousMembers, key.id)");
  });

  it("offers the setup token on the backend sign-up form (N-04)", () => {
    const source = read("../components/BackendPanel.tsx");
    expect(source).toContain("client.signUp(username, password, setupToken)");
    expect(source).toContain('id="backend-setup-token"');
  });

  it("checks the repository before the commit switch turns on (N-06)", () => {
    const source = read("../components/ConnectionsPanel.tsx");
    expect(source).toContain("commitPermitProblem(repo)");
    expect(source).toContain("setError(problem)");
  });

  it("routes the tool import through the parser that refuses non-objects (N-09)", () => {
    const source = read("../components/ToolStudio.tsx");
    expect(source).toContain("parseToolImport(importText)");
    expect(source).not.toContain("JSON.parse(importText)");
  });
});
