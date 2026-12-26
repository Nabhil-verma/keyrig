import { describe, expect, it } from "vitest";
import { parseToolImport } from "./toolImport";

describe("N-09 a tool import must be one JSON object", () => {
  it.each(["null", "[]", "42", '"text"', "true"])("refuses the non-object value %s", (text) => {
    const parsed = parseToolImport(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.message).toBe("The import text must be a JSON object.");
    }
  });

  it("refuses text that is not JSON", () => {
    const parsed = parseToolImport("not json");
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.message).toBe("The import text is not JSON.");
    }
  });

  it("reads the name and the allowed permissions", () => {
    const parsed = parseToolImport(
      JSON.stringify({ name: "lint", permissions: ["files", "unknown", "network"] }),
    );
    expect(parsed).toEqual({
      ok: true,
      value: { name: "lint", permissions: ["files", "network"] },
    });
  });

  it("uses defaults for a missing name and permissions", () => {
    expect(parseToolImport("{}")).toEqual({
      ok: true,
      value: { name: "imported tool", permissions: ["none"] },
    });
    expect(parseToolImport('{"name":"lint","permissions":[]}')).toEqual({
      ok: true,
      value: { name: "lint", permissions: ["none"] },
    });
  });
});
