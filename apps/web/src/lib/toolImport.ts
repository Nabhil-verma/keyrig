import { TOOL_PERMISSIONS, type ToolPermission } from "@keyrig/core";

export interface ParsedToolImport {
  name: string;
  permissions: ToolPermission[];
}

export type ToolImportResult =
  | { ok: true; value: ParsedToolImport }
  | { ok: false; message: string };

/** N-09: read an imported tool only from one JSON object. */
export function parseToolImport(text: string): ToolImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, message: "The import text is not JSON." };
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "The import text must be a JSON object." };
  }
  const record = raw as { name?: unknown; permissions?: unknown };
  const name = typeof record.name === "string" ? record.name : "imported tool";
  const permissions = Array.isArray(record.permissions)
    ? (record.permissions.filter((item): item is ToolPermission =>
        TOOL_PERMISSIONS.includes(item as (typeof TOOL_PERMISSIONS)[number]),
      ) as ToolPermission[])
    : [];
  return {
    ok: true,
    value: {
      name,
      permissions: permissions.length > 0 ? permissions : ["none"],
    },
  };
}
