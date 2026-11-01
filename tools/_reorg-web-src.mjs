#!/usr/bin/env node
/**
 * One-off reorganization of apps/web/src.
 *
 * 1. Move each file from the flat folder to a folder that names its role.
 * 2. Rewrite every relative import so it points at the new location.
 *
 * Run from the repository root. Delete this file after the move.
 */
import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, rmdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const srcRoot = path.join(root, "apps", "web", "src");

const groups = {
  app: ["main.tsx", "Site.tsx", "SiteChrome.tsx", "router.tsx"],
  components: [
    "ApprovalDialog.tsx",
    "ArenaPanel.tsx",
    "AuthPanel.tsx",
    "ChatPanel.tsx",
    "ConnectionsPanel.tsx",
    "ErrorCard.tsx",
    "KeyPanel.tsx",
    "ModelPicker.tsx",
    "OutboundPanel.tsx",
    "ProfilePanel.tsx",
    "RolesPanel.tsx",
    "SceneView.tsx",
    "Shelf.tsx",
    "ToolTrace.tsx",
    "WorkspacePanel.tsx",
  ],
  "components/ui": ["BrandLockup.tsx", "BrandMark.tsx", "Icon.tsx"],
  stores: [
    "connections.ts",
    "connections.test.ts",
    "connectors.ts",
    "connectors.test.ts",
    "oauthConfig.ts",
    "routeStore.ts",
    "routeStore.test.ts",
    "settings.ts",
    "settings.test.ts",
    "skills.ts",
    "skills.test.ts",
    "spendStore.ts",
    "spendStore.test.ts",
    "threads.ts",
    "threads.test.ts",
    "toolSettings.ts",
    "toolSettings.test.ts",
    "workspace.ts",
    "workspace.test.ts",
  ],
  services: ["agentRun.ts", "mcp.ts", "mcp.test.ts", "oauth.ts"],
  lib: [
    "composerTokens.ts",
    "composerTokens.test.ts",
    "deltaBuffer.ts",
    "deltaBuffer.test.ts",
    "modelOptions.ts",
    "modelOptions.test.ts",
    "motion.ts",
    "pendingPrompt.ts",
    "storage.ts",
    "theme.ts",
    "types.ts",
  ],
  styles: ["styles.css", "workspace.css"],
};

/** old path (from apps/web/src) -> new path (from apps/web/src) */
const moves = new Map();
for (const [folder, files] of Object.entries(groups)) {
  for (const file of files) {
    moves.set(file, `${folder}/${file}`);
  }
}
moves.set("App.tsx", "app/WorkspaceScreen.tsx");

async function walk(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await walk(path.join(directory, entry.name), relative)));
    } else {
      files.push(relative);
    }
  }
  return files;
}

const existing = new Set(await walk(srcRoot));
const newPathOf = (relative) => moves.get(relative) ?? relative;

/** Find the file that a relative import points at, using the old layout. */
function resolveOld(fileRelative, specifier) {
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fileRelative), specifier));
  const candidates = [joined, `${joined}.ts`, `${joined}.tsx`, `${joined}.css`, `${joined}/index.ts`];
  for (const candidate of candidates) {
    if (existing.has(candidate)) {
      return candidate;
    }
  }
  throw new Error(`cannot resolve "${specifier}" from "${fileRelative}"`);
}

/** Make the specifier that reaches the target from the new location. */
function rewriteSpecifier(fileRelative, specifier) {
  const oldTarget = resolveOld(fileRelative, specifier);
  const newSource = newPathOf(fileRelative);
  const newTarget = newPathOf(oldTarget);
  let relative = path.posix.relative(path.posix.dirname(newSource), newTarget);
  if (!relative.startsWith(".")) {
    relative = `./${relative}`;
  }
  // Keep the original style: a specifier without an extension stays that way.
  const targetExtension = path.posix.extname(newTarget);
  if (path.posix.extname(specifier) === "" && (targetExtension === ".ts" || targetExtension === ".tsx")) {
    relative = relative.slice(0, -targetExtension.length);
  }
  return relative;
}

function rewriteImports(text, fileRelative) {
  return text
    .replace(/(\bfrom\s*["'])(\.[^"']*)(["'])/g, (_all, before, specifier, after) => {
      return before + rewriteSpecifier(fileRelative, specifier) + after;
    })
    .replace(/(\bimport\s*\(\s*["'])(\.[^"']*)(["']\s*\))/g, (_all, before, specifier, after) => {
      return before + rewriteSpecifier(fileRelative, specifier) + after;
    })
    .replace(/(\bimport\s+["'])(\.[^"']*)(["'])/g, (_all, before, specifier, after) => {
      return before + rewriteSpecifier(fileRelative, specifier) + after;
    });
}

let rewritten = 0;
for (const relative of existing) {
  if (!relative.endsWith(".ts") && !relative.endsWith(".tsx")) {
    continue;
  }
  const file = path.join(srcRoot, relative);
  const text = await readFile(file, "utf8");
  const next = rewriteImports(text, relative);
  if (next !== text) {
    await writeFile(file, next);
    rewritten += 1;
  }
}
console.log(`rewrote imports in ${rewritten} files`);

// Move each file with git, so the history follows the file.
for (const [oldRelative, newRelative] of moves) {
  const from = path.join(srcRoot, oldRelative);
  const to = path.join(srcRoot, newRelative);
  await mkdir(path.dirname(to), { recursive: true });
  execFileSync("git", ["mv", from, to], { cwd: root, stdio: "inherit" });
}
console.log(`moved ${moves.size} files`);

// Remove the folders that the move left empty.
for (const directory of ["ui"]) {
  await rmdir(path.join(srcRoot, directory)).catch(() => {});
}
console.log("done");
