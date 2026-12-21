# P-02: Web feature gaps

State: partial
Date: 2026-12-06
Source: `KEYRIG_REFERENCE_SPEC.md` sections 3.2 to 3.11
Scope: the web app. Desktop-only work is in P-01.

---

## 1. Summary

The web app meets the core rules. It does not meet every reference requirement. This file lists each gap. It does not include features that already work.

| ID | Requirement | State | Evidence |
|---|---|---|---|
| PV-04 | Saved provider profiles, linked to modes | Not built | `routeStore.ts` saves one route per account. It has no profile list and no mode link. |
| PV-06 | Provider fallback chain | Not built | No fallback path in `core/chat` or the picker. |
| PV-10 | Model migration table | Not built | `shared/schema.ts` migrates stored documents only. There is no retired-model table. |
| UX-02 | Safe model swap | Not built | No warning, conversion or cache note before a mid-thread model change. |
| UX-03 | Fork a chat | Not built | A chat has no branch or parent record. |
| UX-05 | Artifact canvas | Not built | No artifact type, store, panel or preview. |
| AS-03 | User ignore list | Not built | `protectedReason` is a fixed list. The user cannot add a path. |
| AS-04 | Checkpoints | Not built | The workspace has no snapshot or restore. |
| AS-07 | Hooks before and after a tool | Not built | No hook record or runner. |
| AS-08 | Load rule files and show them | Not built | The app does not read `AGENTS.md` or a rule folder. |
| CX-02 | Summary compaction | Partial | `trimMessages.ts` drops old exchanges. It does not summarize them. |
| CX-03 | Pin a file or a note | Not built | No pin record. |
| CX-05 | Drop zone for files | Not built | The chat has no drop handler. Only the vault import has a file input. |
| CX-06 | User-controlled memory | Not built | No memory record or panel. |
| CO-02 | Budget for each key, project and day | Partial | One daily device budget exists. Per-key and per-project budgets do not. |
| CO-03 | Cost, time and file limit for one run | Partial | `MAX_AGENT_STEPS` is 8. There is no cost, time or file budget. |
| CO-05 | Cache warning on a model swap | Partial | Cached tokens are shown. There is no swap warning. |
| CO-06 | Price-change notice | Not built | No price snapshot or notice. |
| OB-02 | Optional tracing | Not built | No OpenTelemetry or Langfuse path. |
| OB-03 | Local error and call log | Partial | Spend history and receipts exist. There is no local error log. |
| UX-06 | Accessibility audit | Partial | The UI has labels and focus styles. No audit is recorded. |
| UX-07 | Many languages | Not built | All text is inline English. There are no resource files. |
| AR-05 | Local daemon for CLI and desktop | Not built | No daemon. |
| AR-06 | Full portable export and import | Partial | Chat Markdown export and vault export exist. Chat import and profile export do not. |
| KS-08 | CLI environment variables and key files | Not built | No CLI. |
| KS-09 | Doctor command | Not built | No doctor page or command. |
| MC-03 | Persistent tool-call log | Partial | `ToolTrace.tsx` shows the calls of one answer. It does not keep a log. |

Already built and not in this plan: KS-02 to KS-07, PV-01 to PV-03, PV-05, PV-07 to PV-09, CO-01, CO-04, ER-01 to ER-05, AS-01, AS-02, AS-06, MC-01, MC-02, MC-04 to MC-06, CX-01, CX-04, AR-01 to AR-04, AR-07, OB-01, TS-01 to TS-04, UX-01, UX-04, BR-01 to BR-04.

---

## 2. Provider and model gaps

### 2.1 PV-04 saved provider profiles

Current state: one route per account. The route is provider, model, key id and base URL. The key vault can store a project id, but no profile record exists.

Work:

1. Add `stores/profiles.ts`. A profile holds a name, provider id, model id, key id, base URL and options.
2. Add `profiles` to the versioned store with a schema version.
3. Link a profile to one mode: `chat`, `arena`, `title`, `summary` or `agent`.
4. Add a profile picker to `ProfilePanel.tsx` and `Shelf.tsx`.
5. Keep the current route as the default profile. A migration reads `keyrig.route.v1` into the new store.
6. Show the active profile in `WorkspaceHeader.tsx` and on each answer (PR-02).

Done when: a user can save two profiles for one provider, link one to chat, and switch without a reload.

Tests:

1. `PV-04 saves two profiles and reads each one back`
2. `PV-04 a profile holds no key text`
3. `PV-04 the route migration keeps the old choice`

### 2.2 PV-06 provider fallback chain

Current state: no fallback. A rate limit or a server error shows a card with a retry.

Work:

1. Add an ordered list of profile ids to the settings store.
2. In `core/chat/chat.ts`, try the next profile on `rate_limit` and `server` only.
3. Never fall back on `auth`, `invalid_request`, `content_filter` or `cancelled`.
4. Show the profile that answered on the answer card.
5. Do not switch to a model with a higher known price unless the user agrees.
6. Add a visible note when a fallback runs.

Done when: a 429 on profile A sends the same prompt to profile B, and the answer names B.

Tests:

1. `PV-06 falls back on a rate limit and names the profile that answered`
2. `PV-06 does not fall back on an auth failure`
3. `PV-06 asks before a more expensive model`
4. `PV-06 does not retry a stream that already ran a tool`

### 2.3 PV-10 model migration

Current state: a saved model id can go stale. There is no table of retired ids.

Work:

1. Add `packages/providers/src/catalog/migrations.ts` with `{ from, to, reason, date }`.
2. When a saved route or profile names a retired id, replace it and show a notice.
3. Do not change an old cost or an old answer.
4. Add a test with one retired id and one current id.

Done when: a saved profile with a retired model opens on the new model and shows one notice.

Tests:

1. `PV-10 replaces a retired model id and shows a notice`
2. `PV-10 leaves a current model id alone`
3. `PV-10 does not change an old answer cost`

### 2.4 UX-02 safe model swap

Current state: the model picker changes the model. There is no warning about cache, tool format or context size.

Work:

1. Before a swap in a thread with messages, show a small card: cache loss, tool format, context size, price change.
2. Convert the old messages to the new wire format through the neutral types (PV-07).
3. Keep the old answers visible. Do not rewrite them.
4. Add "Do not show again for this chat".

Done when: a swap shows what changes, and the next answer still has the full history.

Tests:

1. `UX-02 a model swap shows the cache and context change`
2. `UX-02 a swap keeps the old answers`
3. `UX-02 a swap converts the tool calls`

---

## 3. Workspace, artifacts and memory

### 3.1 UX-05 artifact canvas

Current state: no artifact type. A chat can show Markdown and a 3D scene only.

Work:

1. Add an `artifacts` record: id, chat id, title, language, content, version, createdAt.
2. Add a canvas panel next to the chat. It shows code and a preview.
3. Run a preview in a sandbox with no vault access. Use a separate origin or a sandboxed iframe.
4. Add a version timeline. Each save adds a version. The user can restore an old version.
5. Add "Download" and "Copy". A preview never gets a key.

Done when: a model can create an HTML artifact, the user edits it, and the preview runs with no vault access.

Tests:

1. `UX-05 saves an artifact version and restores it`
2. `UX-05 the preview sandbox has no vault`
3. `UX-05 a key in an artifact is refused` (PR-01)

### 3.2 UX-03 fork a chat

Current state: a chat is one list of messages. Delete and undo exist. There is no branch.

Work:

1. Add `parentId` and `forkedAt` to a thread.
2. Add "Fork from here" on a message.
3. Show the branch tree in `ThreadRail.tsx`.
4. Link an artifact version to a branch.

Done when: a user forks a chat at message 4 and both branches keep their own messages.

Tests:

1. `UX-03 a fork keeps the messages before the fork`
2. `UX-03 a fork does not change the parent`
3. `UX-03 the rail shows the branch`

### 3.3 AS-04 checkpoints

Current state: no snapshot. `UndoDeleteBar.tsx` restores one deleted chat only.

Work:

1. Add a checkpoint record: id, chat id, files, createdAt.
2. Save a checkpoint before the first write of an agent run.
3. Add "Restore" to the tool trace and the workspace panel.
4. Keep the last 10 checkpoints. Delete the oldest.
5. A restore needs one approval.

Done when: an agent writes three files, the user restores the checkpoint, and all three files return.

Tests:

1. `AS-04 saves a checkpoint before the first write`
2. `AS-04 restores every file in a checkpoint`
3. `AS-04 keeps the last 10 checkpoints`

### 3.4 CX-03 pin an item

Current state: no pin. The `@` shortcut adds a file to one prompt only.

Work:

1. Add a pin record: chat id, kind (`file` or `note`), path or text.
2. Add a pin button to the workspace file list and the chat.
3. Put pinned items in the prompt after the guard prompt and before the messages.
4. Bound the pinned text. Show the token cost.
5. Add a warning when a pin is too large.

Done when: a pinned file stays in the context for the next five turns.

Tests:

1. `CX-03 a pinned file stays in the next prompt`
2. `CX-03 a large pin is cut and says so`
3. `CX-03 a pin holds no key`

### 3.5 CX-05 drop zone

Current state: no drop handler. The composer accepts text only. `@` reads a workspace file.

Work:

1. Add a drop handler to `ChatPanel.tsx`.
2. Accept text, CSV, JSON, PDF and images.
3. Show the file name, size and the model that will receive it.
4. Warn before a large file goes to a paid model.
5. Add a size limit and a clear error.

Done when: a user drops a CSV and the next prompt reads it.

Tests:

1. `CX-05 a dropped file becomes a context block`
2. `CX-05 a large file shows a cost warning`
3. `CX-05 an unsupported type is refused with one fix`

### 3.6 CX-06 user-controlled memory

Current state: no memory record. Each chat is separate. A skill is a saved prompt.

Work:

1. Add a memory record: id, text, source, createdAt, updatedAt.
2. Add a memory panel in settings. The user can see, edit and delete each item.
3. Add memory to the prompt only when the user turns it on.
4. Never store a key in memory. Run the redactor on write.
5. Show the memory items that a prompt used.

Done when: the user adds two memory items, turns memory on, and sees them in the next prompt.

Tests:

1. `CX-06 memory is off by default`
2. `CX-06 a key in a memory item is refused`
3. `CX-06 the user can delete one memory item`

---

## 4. Context and cost

### 4.1 CX-02 summary compaction

Current state: `trimMessages.ts` keeps the newest four exchanges and drops the rest. The user loses the old text.

Work:

1. Add a summary step before a trim. Use the model that the user chose for summaries, or the current model with consent.
2. Keep the system prompt, the guard prompt, the pinned items and the newest turns.
3. Show a note: "keyrig summarized 6 old exchanges."
4. Keep the original messages on disk. The summary is a view, not a delete.
5. Add a token target and a hard limit.

Done when: a long chat compacts and the next answer still knows the early facts.

Tests:

1. `CX-02 compaction keeps the system prompt and the newest turns`
2. `CX-02 the original messages stay on disk`
3. `CX-02 a summary failure falls back to a trim and says so`

### 4.2 CO-02 per-key and per-project budgets

Current state: one daily device budget. `KeyInput` has an optional project id.

Work:

1. Add a budget record for each key id and each project id.
2. Check the narrowest budget before a send.
3. Show the budget state in `KeyPanel.tsx` and `ProfilePanel.tsx`.
4. Keep the daily device budget as the outer limit.
5. A budget of 0 means no limit, as it does today.

Done when: key A stops at its own limit while key B continues.

Tests:

1. `CO-02 a key budget stops one key and not another`
2. `CO-02 a project budget is narrower than the device budget`
3. `CO-02 an unknown price does not count as spent`

### 4.3 CO-03 run budget

Current state: the agent stops at 8 steps. There is no cost, time or file limit for the run.

Work:

1. Add `runBudget`: max steps, max cost, max minutes, max file writes.
2. Check the budget before each model call and each tool call.
3. Stop the run and show one card: what ran, what it cost, what is left.
4. Let the user continue the run with a new budget.
5. Keep the shell or core as the enforcer, not the UI.

Done when: a run with a 1-minute limit stops at 1 minute and reports the cost.

Tests:

1. `CO-03 stops a run at the cost limit`
2. `CO-03 stops a run at the time limit`
3. `CO-03 a stopped run reports its cost and steps`

### 4.4 CO-06 price-change notice

Current state: a cost is estimated from the current catalog. An old answer keeps its old number.

Work:

1. Save the price source and the price date with each usage event.
2. When the catalog price changes, show one notice in settings.
3. Do not rewrite old totals.
4. Add a "Price history" list for one model.

Done when: a price change shows one notice and old answers keep their numbers.

Tests:

1. `CO-06 a price change shows one notice`
2. `CO-06 an old cost does not change`
3. `CO-06 an unknown price stays unknown`

### 4.5 CO-05 cache warning

Current state: the message card shows cached and written tokens. A model swap gives no warning.

Work:

1. Before a model swap, check the prompt cache state.
2. Show "This swap can lose the cache."
3. After the swap, show the cache write cost on the first answer.

Done when: a swap warns before it runs and shows the cache cost after it.

Tests:

1. `CO-05 a swap with a warm cache shows a warning`
2. `CO-05 the first answer after a swap reports the cache write`

---

## 5. Safety and agent gaps

### 5.1 AS-03 user ignore list

Current state: `protectedReason` blocks a fixed set of folders, names and extensions. The user cannot add a path.

Work:

1. Add an ignore record: path or pattern, reason, createdAt.
2. Check the ignore list before the fixed list.
3. Show the ignore list in settings. The user can add and remove an entry.
4. A read, write, delete and commit all check it.
5. An ignore rule cannot be turned off by a model.

Done when: the user blocks `private/` and the agent cannot read it.

Tests:

1. `AS-03 the agent cannot read an ignored path`
2. `AS-03 the ignore list blocks a commit`
3. `AS-03 the user can remove an ignore entry`

### 5.2 AS-07 hooks

Current state: no hooks.

Work:

1. Add a hook record: event (`before-tool`, `after-tool`), command or script, enabled.
2. A hook runs in the same sandbox as a tool. It gets no key.
3. Show the hook result in the tool trace.
4. A hook can block a tool. It cannot approve one.
5. A hook change needs the warning card.

Done when: a before-tool hook blocks a write and the model reads the reason.

Tests:

1. `AS-07 a before-tool hook can block a call`
2. `AS-07 a hook cannot approve a call`
3. `AS-07 a hook has no vault access`

### 5.3 AS-08 rule files

Current state: the app does not read a rule file. `AGENTS.md` is for coding agents, not for the product.

Work:

1. Add a rule-file record: name, text, enabled.
2. Show the active rule files in settings and in the outbound panel.
3. Put the active rules after the guard prompt. The guard prompt always wins.
4. A rule file cannot change a permission or a product rule.

Done when: two rule files are active and the outbound panel lists both.

Tests:

1. `AS-08 active rule files appear in the prompt`
2. `AS-08 a rule file cannot change a permission`
3. `AS-08 the user can turn one rule file off`

### 5.4 AS-05 process sandbox

Current state: a Web Worker. It removes the network paths and the vault access. It is not an OS process sandbox.

Work:

1. Keep the worker for the web app.
2. Add the S-1 restricted process in the desktop app (P-01, Phase 5).
3. Put the same allow list and deny list in both.
4. Add a contract test for the two sandboxes.

Done when: the desktop tool runs in a restricted process and the web tool still runs in a worker.

Tests:

1. `AS-05 the S-1 process cannot read the keyrig data folder`
2. `AS-05 the S-1 process has no network by default`
3. `AS-05 the web and desktop sandboxes refuse the same paths`

### 5.5 MC-03 persistent tool log

Current state: `ToolTrace.tsx` shows one answer. The record is in the thread, not a log.

Work:

1. Add a local tool log: time, tool, risk, approval, duration, result size, model.
2. Redact the input and the result before the write.
3. Show the log in settings. The user can clear it.
4. Never send the log to the backend.

Done when: the last 100 tool calls are visible and no entry holds a key.

Tests:

1. `MC-03 the tool log records one call`
2. `MC-03 the log redacts a key`
3. `MC-03 the user can clear the log`

---

## 6. Platform gaps

### 6.1 KS-08 and KS-09 CLI and doctor

Current state: no CLI and no doctor. P-01 covers the desktop command.

Work:

1. Add a `keyrig` command with `doctor`, `keys list`, `ask`, `arena`, `profile export` and `update check`.
2. Read `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` and the other standard variables.
3. A saved key must not replace a variable that the user sets on purpose.
4. `keys` prints labels only. It never prints a secret.
5. Doctor checks WebView2, Credential Manager, provider reach, key validity, local models, clock, proxy, disk and updates. Each result has one fix action.
6. Add `--json` output and documented exit codes.

Done when: `keyrig doctor` prints one line per check with one fix action and no key.

Tests:

1. `KS-09 doctor prints one fix action for each failure`
2. `KS-09 doctor never prints a key`
3. `KS-08 an environment variable wins over a saved key`

### 6.2 OB-02 optional tracing

Current state: no tracing. PR-05 is respected.

Work:

1. Add an opt-in tracing setting. Default off.
2. Support OpenTelemetry or Langfuse behind one interface.
3. Run `redactDeep` on every span before it leaves.
4. Show the tracer host in the network activity view.
5. Add a test that a key in a span is masked.

Done when: tracing is off by default and one enabled trace has no key.

Tests:

1. `OB-02 tracing is off by default`
2. `OB-02 a key in a span is masked`
3. `OB-02 the user can turn tracing off in one step`

### 6.3 UX-07 many languages

Current state: all text is inline English.

Work:

1. Move UI text to resource files.
2. Add one locale file for English first. Keep the current text.
3. Add a locale switch in appearance.
4. Do not translate a requirement ID, a provider name or a key label.
5. Add a check that every key exists in each locale.

Done when: the shell and the workspace render in two languages.

Tests:

1. `UX-07 every UI key exists in each locale`
2. `UX-07 a missing key falls back to English`
3. `UX-07 a requirement ID stays the same`

### 6.4 UX-06 accessibility

Current state: labels, focus styles and reduced motion exist. There is no audit.

Work:

1. Run a keyboard-only pass on every page.
2. Run Narrator and NVDA on the chat, the approval card and the settings.
3. Check the light and dark contrast of every token.
4. Check a 200 percent zoom and a 320 px width.
5. Record the result in P-05.

Done when: the audit has no blocker and each finding has a fix.

Tests:

1. `UX-06 the composer and the send button are reachable by keyboard`
2. `UX-06 the approval card has a name and a role`
3. `UX-06 the focus order follows the page`

### 6.5 AR-06 full portability

Current state: a chat exports as Markdown. The vault exports and imports. Settings, profiles and skills do not export.

Work:

1. Add one JSON export for settings, profiles, skills and rules. No keys.
2. Add an import with a schema check and a preview.
3. Keep the vault export separate.
4. Add a "Delete all data" action with a confirm.

Done when: a user moves settings and profiles to a second browser.

Tests:

1. `AR-06 the export holds no key`
2. `AR-06 a newer export refuses to import`
3. `AR-06 the import shows what will change`

### 6.6 OB-03 local error log

Current state: spend history exists. Errors show once and disappear.

Work:

1. Add a local error log: time, category, code, redacted message, model and provider.
2. Never store a prompt, a key or a header.
3. Show the last 50 errors in settings.
4. Add "Copy report" with redaction.

Done when: the last error is visible after a reload and holds no key.

Tests:

1. `OB-03 the error log keeps the last 50 errors`
2. `OB-03 the log redacts a key`
3. `OB-03 the report holds no prompt text`

---

## 7. Order of work

1. P-02.1 PV-04 profiles. It is the base for fallback and budgets.
2. P-02.2 PV-06 fallback.
3. P-02.3 PV-10 model migration.
4. P-02.4 UX-02 safe swap.
5. P-02.3 CX-02 compaction.
6. P-02.4 CO-02 and CO-03 budgets.
7. P-02.5 AS-03 ignore list.
8. P-02.3 UX-05 artifact canvas.
9. P-02.3 AS-04 checkpoints and UX-03 forks.
10. The remaining items.

Reason: profiles, budgets and compaction touch the chat path. Do them before the larger UI work.

## 8. Test rules

1. Name the requirement ID in each test.
2. Add the negative case: a fallback that must not run, a budget that must not block, an ignore rule that must not hide a normal file.
3. Never put a real key in a fixture.
4. Run `npm test` and `npm run check:layers` after each group.

## 9. Done when

1. Every row in section 1 is Built or has a written decision to drop it.
2. `docs/TEST_PLAN.md` maps each new rule to a test.
3. The product rules PR-01 to PR-05 still hold.
4. No new server call carries a key, a chat or a cost.
