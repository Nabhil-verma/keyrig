# P-01: Windows desktop app

State: not started
Date: 2026-12-06
Sources: `docs/WINDOWS_APP.md`, `docs/WINDOWS_APP_PLAN.md`, `reference code/keyrig-windows-app-plan.md`
Rules: KS-01, WP-01 to WP-08, WD-01 to WD-10, WF-01 to WF-16

---

## 1. Goal

Put keyrig on the user's Windows PC as a thin shell around the existing React app.

The desktop app adds four things that a browser cannot provide:

1. Keys in the Windows Credential Manager (KS-01).
2. No CORS limit for MCP servers and local models.
3. Local files through a folder grant.
4. Native starts: tray, hotkey, Quick Ask and deep links.

The web app stays one product. The desktop app loads the same UI. The desktop app is not a second product.

## 2. Current state

| Item | State | Evidence |
|---|---|---|
| `apps/desktop/` | Does not exist | `apps/` holds only `web`. |
| Tauri 2 | Not a dependency | Root and web package files have no Tauri package. |
| Rust shell | Does not exist | No `Cargo.toml`. |
| Platform Port | Does not exist | No platform adapter module. |
| OS keychain | Not built | The web app uses the encrypted vault only. |
| Deep link | Not built | The router reads `window.location.pathname` only. |
| Desktop docs | Not written | `DESKTOP.md`, `PLATFORM_PORT.md`, `SECURITY_DESKTOP.md`, `SANDBOX.md`, `MARKETPLACE.md` and `RELEASE.md` do not exist. |

## 3. Decisions

| ID | Decision | State | Note |
|---|---|---|---|
| WD-01 | Use Tauri 2. | Approved | Fallback is Electron if WebView2 fails. |
| WD-02 | All native access goes through the Platform Port. | Approved | The port has no method that returns a raw key. |
| WD-03 | Windows sign-in is the default unlock. Hello and app lock are settings. | Pending | Confirm the default. |
| WD-04 | Marketplace starts as a static signed index (M-A). | Conflict | The newer owner note and D-07 use a live backend (M-B). Record one answer. |
| WD-05 | Desktop v1 has local roles only. | Approved | The web app already has local RBAC. |
| WD-06 | Start the agent sandbox with S-1: a restricted process. | Pending | Confirm S-1 first, then S-4. |
| WD-07 | Sign every public Windows release. | Pending | Choose Azure Trusted Signing or an OV/EV certificate. |
| WD-08 | Package name `keyrig`, app id `dev.keyrig.app`. | Approved | — |
| WD-09 | The desktop shell uses the MIT license. | Approved | Matches D-05. |
| WD-10 | Anonymous update checks are allowed if the user can turn them off. | Approved | Send only the app version and the OS version. |

D-07 already changed the server rule. The desktop app does not depend on the backend or the hosted model. The local app still works with no network.

## 4. Architecture

```text
apps/web (React)
   |
   |  Platform Port
   v
apps/desktop (Tauri 2, Rust)
   |--> Windows Credential Manager (KS-01)
   |--> HTTPS to providers and MCP servers
   |--> granted local folders
   |--> sandbox process (Phase 5)
   |--> Ollama and LM Studio on localhost
```

Layer rules:

1. `apps/desktop` sits beside `apps/web`. It is not above `packages/core`.
2. `apps/web` must not import `apps/desktop`.
3. `apps/web` talks to native code only through the Platform Port.
4. `tools/check-layers.mjs` must check the new layer.

The Platform Port has these groups:

```ts
interface PlatformPort {
  keys: {
    list(): Promise<KeyInfo[]>;
    save(label: string, secret: string): Promise<void>;
    remove(label: string): Promise<void>;
    test(label: string): Promise<TestResult>;
  };
  net: { request(req: ProviderRequest): AsyncIterable<StreamChunk> };
  files: { pickFolder(): Promise<GrantedFolder | null> };
  window: { setTray(opts: TrayOptions): void; setHotkey(combo: string): void };
  update: { check(): Promise<UpdateInfo | null>; apply(): Promise<void> };
  system: { openExternal(url: string): void; version(): AppVersion };
}
```

The port has no method that returns a raw key. A test must prove this.

## 5. Work plan

### Phase 0: spike, about 2 days

1. Make `apps/desktop` with an empty Tauri 2 window.
2. Load `apps/web/dist` in the window.
3. Check Framer Motion, three.js and the vault in WebView2.
4. Check the bundled fonts.
5. Check a direct visit to `/settings` and a reload of `/app`.
6. Check a start with the network off. The catalog cache must load.
7. Write the result in `apps/desktop/README.md`.

Acceptance: all six checks pass. If three.js or the vault fails, stop and choose Electron or fix the shell first.

### Phase 1: shell and store, about 4 days

1. Add the window, icon, product name and single-instance plugin.
2. Add `apps/web/src/platform/` with `platform.ts`, `desktopStorage.ts` and `desktopFetch.ts`.
3. Move the storage read and write behind the adapter.
4. Remember the window size, position and theme.
5. Add `apps/desktop` to the layer check.

Acceptance: a restart restores the size, settings, threads and workspace. `npm test`, `npm run typecheck` and the web build pass.

### Phase 2: KS-01, about 3 days

1. Add the `keyring` commands for one opaque blob.
2. Add the "Remember on this PC" switch. Default off.
3. Add the "Forget" action and the "Unlocked with Windows" state.
4. Add a test that a second Windows account cannot read the entry.
5. Add a test that a folder search finds no key text.
6. Record the decision in `docs/DECISIONS.md`.

Acceptance: with the switch on, a restart opens the vault without a password. With the switch off, the password is required. A folder search finds no key.

### Phase 3: network, about 3 days

1. Add the Tauri HTTP plugin and a capability allowlist.
2. Pass the plugin fetch through `bindFetch`.
3. Keep the KS-07 URL checks.
4. Test with `npm run fake-provider`.
5. Test one MCP server with no CORS header.

Acceptance: the MCP server answers. The model list loads. A blocked cloud metadata address still fails with the KS-07 error.

### Phase 4: real folder, about 6 to 10 days

This phase is optional for the first release.

1. Add a workspace mode: "In keyrig" or "In a folder".
2. Extend AS-02 for Windows: block `%WINDIR%`, `%PROGRAMFILES%`, `%APPDATA%\keyrig`, `.ssh`, the system drive root and every path outside the chosen folder.
3. Resolve the real path before the prefix check. Block a junction or symbolic link that points outside.
4. Ask for approval on each write outside the folder.
5. Keep the rule that a delete never uses auto approval.

Acceptance: a write outside the folder is refused. The error names the rule.

### Phase 5: installer and release, about 3 days

1. Build an NSIS per-user installer. No admin prompt.
2. Add an MSI only if a buyer asks.
3. Sign the binary.
4. Add a WebView2 runtime check to the installer.
5. Add the updater with a signed manifest, or ship a download link.
6. Add a `windows-latest` CI job for `cargo check` and an unsigned build.

Acceptance: a clean Windows 11 machine installs and starts the app.

## 6. Desktop features

These features come from `docs/WINDOWS_APP_PLAN.md` and the reference plan. None exist now.

| ID | Feature | Phase | Note |
|---|---|---|---|
| WF-01 | Tray icon | 2 | Left click opens the window. Right click shows Quick Ask, Arena, Lock and Quit. |
| WF-02 | Global hotkey | 2 | Default `Ctrl+Alt+K`. User can change it. |
| WF-03 | Quick Ask window | 2 | One prompt, one model, a stream and "Open in full app". |
| WF-04 | Start with Windows | 2 | Off by default. |
| WF-05 | `keyrig://` links | 2 | Open a chat, a provider page or an import. Ask first. |
| WF-06 | Local model finder | 2 | Detect Ollama on 11434 and LM Studio on 1234. |
| WF-07 | Folder grants | 2 | Pick a folder. List and remove grants. |
| WF-08 | Drag and drop | 2 | Drop files or folders on the chat. |
| WF-09 | Screenshot ask | 2 | Hotkey captures a region. Ask first. |
| WF-10 | Notifications | 2 | Toast when a long run ends or needs approval. |
| WF-11 | Jump list and taskbar | 2 | New chat, Quick Ask and Arena. Badge for approvals. |
| WF-12 | Share target | 3 | "Ask keyrig" in Explorer. |
| WF-13 | Backup and restore | 3 | Encrypted archive of settings and history. Keys optional. |
| WF-14 | Portable mode | 3 | ZIP build. Keys still use Credential Manager. |
| WF-15 | Built-in browser | Later | The reference plan names it. It is not in the master plan. Decide before work. |
| WF-16 | Built-in terminal | Later | The reference plan names it. It is not in the master plan. Decide before work. |

## 7. Docs to write

| Doc | Purpose |
|---|---|
| `docs/DESKTOP.md` | Architecture, build steps and shell contract. |
| `docs/PLATFORM_PORT.md` | The port interface and the two adapters. |
| `docs/SECURITY_DESKTOP.md` | Threat model, DPAPI, capability file and release gates. |
| `docs/SANDBOX.md` | S-1 rules, allow list and deny list. |
| `docs/MARKETPLACE.md` | Package format, signature, hash and permissions. |
| `docs/RELEASE.md` | Signing, channels, rollback and winget. |
| `docs/DECISIONS.md` | Add D-07 for the desktop shell. Keep D-17. |
| `AGENTS.md` | Add the desktop layer rule and the native-access rule. |

## 8. Open questions

1. Is Tauri 2 final, with Electron as the fallback?
2. Is there a signing certificate, or does the first release ship unsigned?
3. Is "Remember on this PC" off by default?
4. Does the first release include the real folder workspace?
5. Do you want the built-in browser and terminal in the desktop app?

## 9. Risks

| Risk | Effect | Answer |
|---|---|---|
| WebView2 is old on a managed PC | three.js or WebCrypto fails | The installer updates the runtime. The app checks the version. |
| No scripted desktop test | A shell regression reaches a user | Keep a short manual checklist. Run it before each release. |
| Rust learning curve | Work slows | Keep Rust to the Platform Port. |
| Sandbox escape | Very high harm | Start the agent after Phase 5. Use S-1. Get an outside review. |
| Web and desktop code split | Two products | The port and the contract tests. |
| Signing cost or delay | SmartScreen warning | Start signing in Phase 1. |

## 10. Test names to add

Use the project rule: name the requirement ID in the test.

1. `KS-01 stores and reads one key in the Windows Credential Manager`
2. `KS-01 a second Windows account cannot read the vault entry`
3. `PR-01 no Platform Port method returns a raw key`
4. `WD-02 the web and desktop adapters pass the same contract suite`
5. `WF-02 the global hotkey opens Quick Ask`
6. `WF-07 a path outside the granted folder is refused`
7. `WF-13 the backup holds no key unless the user chooses`

## 11. First 10 tasks

1. Record D-07 for the desktop shell in `docs/DECISIONS.md`.
2. Write `docs/PLATFORM_PORT.md`.
3. Create `apps/desktop` with an empty Tauri 2 project.
4. Load `apps/web/dist` in the Tauri window.
5. Add `apps/desktop` to `check:layers`.
6. Store and read one test secret in Credential Manager.
7. Write the first contract test for the port.
8. Stream one fake-provider answer through the shell.
9. Add a Windows build job to CI.
10. Write the test that proves no port method returns a raw key.
