# Plans that are not executed

Date: 2026-12-17

These files collect the plans that exist in the repository and the reference folders, but are not fully built. Each file has one scope. Read `docs/MAP.md` first for the repository map. The archived audit is at `docs/archive/AUDIT-2026-12-06.md`.

## Status words

| Word | Meaning |
|---|---|
| Not started | No product code exists. |
| Partial | Some code exists. At least one named item is missing. |
| Built | The code exists and a test or a direct check proves it. |
| Not run | The code may exist. The named check was not run. |

## Index

| ID | Plan | State | Source | First step |
|---|---|---|---|---|
| P-01 | [Windows desktop app](./01-windows-desktop.md) | Not started | `docs/WINDOWS_APP_PLAN.md` | Phase 0 spike: Tauri 2 loads `apps/web/dist`. |
| P-02 | [Web feature gaps](./02-web-feature-gaps.md) | Partial | `KEYRIG_REFERENCE_SPEC.md` sections 3.3 to 3.11 | Choose one gap group and write the failing test first. |
| P-03 | [Backend trust and admin](./03-backend-trust-and-admin.md) | Partial | `docs/DECISIONS.md` D-07, `docs/WINDOWS_APP_PLAN.md` section 8 | Add signature and hash fields to a published tool. |
| P-04 | [Release, docs and CI](./04-release-docs-ci.md) | Partial | `KEYRIG_REFERENCE_SPEC.md` section 3.13 and `docs/WINDOWS_APP_PLAN.md` sections 21 and 22 | Add the test workflow and the secret scan. |
| P-05 | [Verification backlog](./05-verification-backlog.md) | Not run | `docs/TEST_PLAN.md`, hosted design, Windows plan section 15 | Run the e2e suite and the live hosted check. |
| P-06 | [Personalization and growth](./06-personalization-and-growth.md) | Partial | `docs/WINDOWS_APP_PLAN.md` section 8.1 and 8.5 | Define the first streak reward. |
| P-07 | [Codex account connection](./07-codex-account.md) | Not started | Owner request on 2026-12-06 | Choose the local shell or the Worker proxy. |
| P-08 | [The keyrig super key](./08-super-key.md) | Implemented | Owner request on 2026-12-06 | Inside keyrig only. The vault record, router, panel and tests are done. |
| P-09 | [Themes, gradients and effects](./THEMES_PLAN.md) | Built | Owner request on 2026-12-17 | Nine themes, Obsidian default, Legacy baseline, effects and scene tokens with tests. |

## Sources that are not plans

| Source | Why it is not a plan |
|---|---|
| `KEYRIG_REFERENCE_SPEC.md` | A requirement specification. This folder turns its open items into plans. |
| `docs/TEST_PLAN.md` | A test map. It holds manual checks. They are in P-05. |
| `docs/DECISIONS.md` | Decision records. D-17 removed Phase 7, so Phase 7 is not a plan. |
| `references/rea-main/docs/roadmap.md` | The roadmap of a third-party project. It is not a keyrig plan. |
| `_archive/third-party/agent-skills-main/` | A third-party skill library. It is not a keyrig plan. |

## Rule for these files

1. Keep one plan in one file.
2. Name the requirement ID in each work item and test.
3. Do not mark a plan as built until a test or a manual check proves it.
4. Update `WORKLOG.md` and `DOC_MAP.md` when a plan changes state.
