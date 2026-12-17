# P-09: Themes, gradients and effects

State: Built (2026-12-17). All phases are committed and the checks pass.
Date: 2026-12-17
Branch: `feat/themes` (from `1ba440c`)
Rules: BR-01, BR-02, UX-06, AR-01, AR-03, PR-01 to PR-05

## 1. Goal

Add 9 themes to keyrig. Make Obsidian the default theme. Keep the current look as Legacy.
A theme changes colour and motion only. Layout, spacing and type do not change between themes.

Success: a user selects a theme, the whole app changes with no flash, the choice stays after reload,
text stays readable, and all old tests pass.

## 2. Facts check (commit 1ba440c)

| Fact | Result |
|---|---|
| Settings live in `apps/web/src/stores/settings.ts`. Storage key is `keyrig.settings.v1`. Schema version is 1. | Confirmed. |
| `readStoredDocument` returns null when the stored version is different. | Confirmed in `packages/shared/src/storage.ts`. |
| `public/theme-init.js` sets `data-theme` before the first paint. It reads only `keyrig.theme`. | Confirmed. |
| `app/main.tsx` calls `applySettings()`. | Confirmed. |
| `styles.css` uses `body::before` for the grid and `body::after` for the grain. | Confirmed. `body::after` has a fixed `opacity: 0.045` at line 2206. |
| `.site` and `.page` use `z-index: 1`. | Confirmed at styles.css lines 2222 and 2230. |
| The highest overlay uses `z-index: 80`. | Confirmed: `.tool-warn-backdrop` at styles.css line 3804. |
| The CSP in `index.html` blocks remote scripts, styles and fonts. | Confirmed. |
| `components/ui/BrandLockup.tsx` reads `--mark-amber` and `--mark-cyan`. | Confirmed. |
| Files in `components/scene/` have hard-coded colours. | Confirmed. `lib/keyModel.ts` also has hard-coded key colours. |
| `Site.tsx` uses `MotionConfig` with `useReducedMotionPreference`. | Confirmed. |

Extra facts:

1. `home.css` has a second grain layer, `.hp-grain`, with a fixed `opacity: 0.045` (light: 0.07). It is not `body::after`.
2. The working tree has 5 uncommitted files that this task did not make: `useChatRoute.ts`, `vite.config.ts`,
   `package-lock.json`, `lib/devProxy.ts` and `lib/devProxy.test.ts`. They stay out of theme commits.
3. Port 5199 was already in use by PID 22112. A new `npm run dev` fails. The baseline screenshots used the
   running server on 5199.
4. `read_url` cannot view `https://www.igloo.inc/`. It returns only the WebGL fallback message.

## 3. Baseline results (before work)

| Check | Result |
|---|---|
| `npm run typecheck` | Pass. 0 errors. 198 files follow the layer order. |
| `npm run lint` | Pass. 0 warnings, 0 errors. |
| `npm test` | Pass. 66 files, 635 tests. Layer check passes. |
| `npm run build` | Pass. See sizes below. |
| `npm run test:e2e` | Pass. 24 tests, 3.0 minutes. |

Build size (gzip):

| File | Size | Gzip |
|---|---|---|
| `index.html` | 2.84 kB | 1.04 kB |
| `assets/index-*.css` | 109.96 kB | 20.08 kB |
| `assets/index-*.js` | 157.59 kB | 46.18 kB |
| `assets/motion-*.js` | 166.30 kB | 55.77 kB |
| `assets/WorkspaceScreen-*.js` | 188.05 kB | 52.42 kB |
| `assets/react-*.js` | 210.54 kB | 65.69 kB |
| `assets/three-*.js` | 742.73 kB | 187.44 kB |
| Other lazy chunks | 0.72 to 7.46 kB | 0.42 to 2.69 kB |

Baseline screenshots: `docs/design/themes-baseline/` (20 PNG files, 9.6 MB).
Routes: `/`, `/app`, `/app/chat`, `/app/arena`, `/app/settings/appearance`.
Sizes: 1440 x 900 and 390 x 844. Themes: dark and light.
The `/app` screenshots use a signed-in local test account.

## 4. Open areas that hide the backdrop

Find these before Phase 3. Do not change them without approval.

| File | Selector | Current background | Effect |
|---|---|---|---|
| `workspace.css` line 11 | `.ws` | `var(--bg)` on `height: 100dvh` | Hides ThemeBackdrop on every `/app` route. |
| `workspace.css` line 21 | `.ws-top` | `var(--surface)` | Solid top bar. |
| `workspace.css` line 82 | `.ws-rail` | `var(--surface)` | Solid left rail. |
| `workspace.css` line 294 | `.ws-head` | `var(--surface)` | Solid view head. |
| `workspace.css` line 1712 | `.ws-inspector` | `var(--surface)` | Solid drawer. |
| `home.css` line 901 | `.hp-cell` | `var(--bg)` | Hides the backdrop in feature cells. |
| `home.css` line 631 | `.hp-ticker` | `var(--surface-2)` | Solid ticker band. |

`.ws-main` has no background. The backdrop can show there if `.ws` becomes transparent.

## 5. Files

| File | Action | Job |
|---|---|---|
| `apps/web/src/lib/palettes.ts` | New | Theme list: id, name, description, modes, preview colours. |
| `apps/web/src/lib/fx.ts` | New | Pure particle math. No DOM. |
| `apps/web/src/lib/palettes.test.ts` | New | Theme list checks. |
| `apps/web/src/lib/fx.test.ts` | New | Particle life and count checks. |
| `apps/web/src/components/ThemeBackdrop.tsx` | New | Gradient and glow layers. |
| `apps/web/src/components/ThemeFx.tsx` | New | One canvas for cursor and click effects. |
| `apps/web/src/components/ThemePicker.tsx` | New | Theme cards with radiogroup semantics. |
| `apps/web/src/styles/themes.css` | New | Colour tokens, gradients, backdrop, ambient motion, transition CSS. |
| `apps/web/src/styles/themes.test.ts` | New | Reads `themes.css` and checks contrast and theme blocks. |
| `apps/web/src/stores/settings.ts` | Change | Add `palette`, `cursorFx`, `clickFx`. Add storage sync. |
| `apps/web/src/stores/settings.test.ts` | Change | Add palette and effect tests. |
| `apps/web/public/theme-init.js` | Change | Read `keyrig.palette` and `keyrig.theme`. |
| `apps/web/public/sw.js` | Change | Bump the cache name so an old `theme-init.js` is removed. |
| `apps/web/index.html` | Change | No CSP change. Keep `theme-color` meta. |
| `apps/web/src/app/main.tsx` | Change | Import `themes.css`. |
| `apps/web/src/app/Site.tsx` | Change | Mount `ThemeBackdrop` and `ThemeFx` one time. |
| `apps/web/src/pages/settings/AppearanceSection.tsx` | Change | Add ThemePicker, Mode, effect toggles and hints. |
| `apps/web/src/styles/styles.css` | Change | Move colour blocks to Legacy selectors. Keep space and type tokens in `:root`. |
| `apps/web/src/styles/home.css` | Change | Grain token use, if approved. |
| `apps/web/src/components/ui/BrandMark.tsx` | Check | Uses `--mark-*`. No raw colour. |
| `apps/web/src/components/scene/KeyRigObject.tsx` | Change | Read token colours. Update materials on theme change. |
| `apps/web/src/components/scene/VaultScene.tsx` | Change | Read token colours. Update materials on theme change. |
| `apps/web/src/components/scene/SceneView.tsx` | Change | Read token colours for the grid. |
| `apps/web/src/lib/keyModel.ts` | Change | Accept colour values from the scene. |
| `e2e/themes.spec.ts` | New | Theme selection, boot, reduced motion, touch, keys, offline. |
| `e2e/offline.spec.ts` | Change | Use the new shell cache name. |
| `docs/DECISIONS.md` | Change | Add D-25: theme colour rule for amber and cyan. |
| `docs/UI_SYSTEM.md` | Change | Document themes, tokens and effect rules. |
| `docs/BRAND.md` | Change | Document theme colour rule and logo tokens. |
| `docs/MAP.md` | Change | Add the new files. |
| `docs/plans/README.md` | Change | Add this plan to the index. |

Do not change `packages/*`, the favicon, the social card or the CSP. Add no dependency.

## 6. Data model

```ts
type PaletteId = "obsidian" | "legacy" | "aurum" | "tide" | "midnight"
  | "ember" | "nebula" | "rosewood" | "aurora";
type Toggle = "on" | "off";
```

Add to `AppSettings`:

| Field | Default | Notes |
|---|---|---|
| `palette` | `"obsidian"` | Keep schema version 1. |
| `cursorFx` | `"on"` | Unknown value becomes `"on"`. |
| `clickFx` | `"on"` | Unknown value becomes `"on"`. |

`theme` stays. Its UI name is Mode.

| Case | Result |
|---|---|
| Old record with no palette | Set palette to `obsidian`. Keep the saved Mode. |
| Unknown palette | Use `obsidian`. |
| Unknown effect value | Use `on`. |
| User selects Legacy | Set `cursorFx` and `clickFx` to `off` in the same write. |
| User leaves Legacy | Keep the saved effect values. |
| Dark-only theme with Mode light or system | Apply `data-theme="dark"`. Keep the saved Mode. |
| Reset | Return all defaults. |

Extra behaviour:

1. Write the palette to `keyrig.palette` for the boot script.
2. `theme-init.js` reads `keyrig.palette` and `keyrig.theme`. Accept known ids only. Force dark for dark-only
   themes. Use one `try/catch` for each read.
3. Set `<meta name="theme-color">` to `--bg` after each theme change.
4. Add a `storage` event listener. It updates the other tab.
5. Bump the service worker cache name. Old `theme-init.js` must not stay after an update.

## 7. Themes

| Id | Name | Card description | Character | Modes |
|---|---|---|---|---|
| obsidian | Obsidian | Deep black with bright white. | Quiet, precise | Dark, light |
| legacy | Legacy | The first keyrig look. | Amber and cyan | Dark, light |
| aurum | Aurum | Black with warm gold. | Luxury | Dark |
| tide | Tide | Deep ocean green. | Calm water | Dark |
| midnight | Midnight Sun | Deep blue with soft yellow. | Night sky | Dark |
| ember | Ember | Charcoal with copper fire. | Warm | Dark |
| nebula | Nebula | Violet space. | Dreamy | Dark |
| rosewood | Rosewood | Wine red with rose gold. | Soft | Dark |
| aurora | Aurora | Black with mint and violet light. | Alive | Dark |

Colour rules:

1. Copy Appendix A of the brief exactly into `themes.css`.
2. Move the current colour blocks to `[data-palette="legacy"][data-theme="dark"]` and
   `[data-palette="legacy"][data-theme="light"]`. Do not change a value.
3. Add to Legacy only: `--on-accent`, `--fx-color`, `--grain-opacity: 0.045`, `--grad-bg: none`,
   `--grad-glow: none`.
4. Keep space, type, radius, duration and easing tokens in `:root`.
5. Keep the token names `--amber*` (key) and `--cyan*` (AI link). Only the hue changes.
6. Record D-25 in `docs/DECISIONS.md`. Update `docs/UI_SYSTEM.md` and `docs/BRAND.md`.
7. Obsidian uses no coloured shadow and no neon glow.
8. Errors and warnings use an icon and text. Do not use colour alone.

Reported issue: the Legacy dark control lines use `--line` and stay below 3:1. The colours copy the
current look. The contrast test exempts the Legacy dark control lines. Do not change the values.

## 8. Backdrop and surfaces

Layer order, back to front: `--bg`, gradient, glow, grid, content, grain, effects canvas.

1. `.theme-backdrop` and `.theme-backdrop > i` are `position: fixed; inset: 0; pointer-events: none`.
2. `.theme-backdrop` uses `z-index: -1` and `background: var(--grad-bg)`.
3. `.theme-backdrop > i` uses `background: var(--grad-glow)`.
4. `body::after` uses `opacity: var(--grain-opacity)`.
5. The grid stays visible above the backdrop.
6. Cards and inputs stay solid. Long text does not sit on a strong gradient stop.
7. The main panel gets one 1 px top edge: `linear-gradient(90deg, transparent, var(--amber-line), transparent)`.
8. Obsidian primary button: white fill with black text in dark, black fill with white text in light.
   Use `--on-accent` only on a solid key-colour fill. A general Send button uses `--text` fill with
   `--bg` text in Obsidian.
9. Nebula and Aurora get one ambient glow motion. Animate transform only. Make the glow layer 20% larger
   than the screen. Set `animation-play-state: paused` when the tab is hidden.

## 9. Effect engine

`ThemeFx` rules:

1. One `<canvas aria-hidden="true">`. Fixed, full screen, `pointer-events: none`, `z-index: 100`.
2. Scale for `devicePixelRatio`, maximum 2. Resize with the window.
3. One `requestAnimationFrame` loop. Start on pointer input. Stop when no particle is alive and the
   cursor shape moves less than 0.1 px.
4. Use the real elapsed time. Limit one step to 32 ms.
5. Read `--fx-color` on theme change only. Do not read styles in each frame.
6. Do not put the pointer position in React state.
7. Remove all listeners and frames on unmount. React StrictMode mounts two times.
8. Cursor effects need `(hover: hover)` and `(pointer: fine)`. Click effects also work on touch.
9. On touch, show a burst on a tap only. Do not show it on a scroll.
10. Hide effects over `input`, `textarea`, `select`, `[contenteditable]` and `[data-fx="off"]`.
11. Never hide or replace the system cursor.
12. Stop when the tab is hidden or the window loses the pointer.
13. Use the exact cursor and click values from sections 8 and 9 of the brief.
14. Maximum 60 live particles. Remove the oldest first.
15. Start clicks on `pointerdown`, primary button only. No burst for keyboard actions.
16. Buttons scale to 0.97 in 90 ms and return in 120 ms with CSS. Delete controls get the scale only.
    Mark them `data-fx="off"`.

## 10. Theme change animation

Use `document.startViewTransition` when it exists and reduced motion is off. Use the click point for
`x, y`. For keyboard use, use the centre of the selected card. Use the distance to the farthest corner
for `r`. Use the 520 ms clip-path animation and the 360-degree ease. Do not use the animation at boot or
for a system colour change. Add the two `::view-transition-*` CSS rules.

## 11. Appearance screen

1. Theme cards: 9 cards in a grid. 3 columns on wide screens, 2 on medium, 1 below 520 px.
2. Preview: 16:10. Show the real gradient, one mini card, one key-colour line and one link-colour dot.
   Each card shows its own theme.
3. Card hover: move up 2 px in 160 ms. Selected: 2 px ring and check icon.
4. Semantics: `radiogroup` and `radio`. Tab enters the group. Arrow keys move and select.
5. Mode control: Dark, Light, System. Disable it for dark-only themes. Show:
   "This theme has a dark mode only."
6. Show "Legacy sets the effects to off. You can turn them on." when Legacy is selected.
7. Show "Reduced motion stops all effects." when reduced motion is on.
8. Add Cursor effect and Click effect switches.
9. Keep motion, density, font size, layout width, accent contrast and custom accent.
10. Custom accent replaces the key colour. Reset returns the theme key colour. The colour input shows the
    theme key colour, not `#f5b83d`. Change the hint text that says "amber".
11. If a custom accent has less than 3:1 contrast on `--surface`, show:
    "This accent is hard to see. Choose a different colour."

## 12. Steps and gates

Run the checks after each phase: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
Run `npm run test:e2e` before the gate that needs it. Stop if a check fails two times.

| Phase | Work | Gate | Commit |
|---|---|---|---|
| 1 | Move colour tokens to Legacy selectors. Add Legacy-only tokens. Add `themes.css` base. | Screenshots equal the baseline. Use a fixed username and fixed clock. | `BR-02 move colour tokens to Legacy selectors` |
| 2 | Data model, defaults, Legacy effect rule, boot script, storage sync. Add unit tests. | Tests pass. | `AR-03 add palette and effect fields to settings` |
| 3 | Obsidian dark and light, backdrop, contrast fixes, approved opaque areas. | Stop. Show screenshots. Wait. | `BR-01 add Obsidian theme and backdrop` |
| 4 | Add the other 7 themes and gradients. Add the contrast test. | Contrast test passes. | `BR-01 add seven themes and contrast test` |
| 5 | ThemePicker, Mode label, hints, custom accent rules, keyboard tests. | Keyboard test passes. | `UX-06 add theme picker with arrow keys` |
| 6 | Effect engine. Obsidian first, then the other themes. | Stop. Show a video or a demo. Wait. | `BR-02 add cursor and click effect engine` |
| 7 | Theme change animation, scene token colours, docs, e2e tests. | All checks pass. | `UX-06 add theme animation and token colours in scenes` |

## 13. Tests

Unit:

1. `AR-03 an old settings record loads and keeps old values`.
2. `AR-03 unknown palette and effect values use defaults`.
3. `AR-03 selecting Legacy sets both effects to off`.
4. `BR-01 each theme in palettes.ts has a CSS block`.
5. `UX-06 themes.css text and control contrast meet the limits` (exempt Legacy dark control lines).
6. `BR-02 particle life ends and the maximum count holds`.

End to end (`e2e/themes.spec.ts`):

1. `UX-06 each theme can be selected and stays after reload`.
2. `AR-03 the saved theme is on html before React starts`.
3. `UX-06 reduced motion creates no effects canvas`.
4. `UX-06 a touch device gets no cursor effect`.
5. `UX-06 arrow keys change the theme`.
6. `PV-01 the app works offline with a saved theme`.

## 14. Risks

1. Legacy drift: a moved token or a changed `body::after` value can change the look. Use a fixed username
   and a fixed clock for the Phase 1 screenshot diff.
2. Old settings: do not raise the schema version. Missing palette becomes `obsidian`. Keep the saved Mode.
3. Service worker: the cache-first fetch can serve an old `theme-init.js`. Bump the cache name.
4. Custom accent: inline `--amber*` values override theme tokens. Keep reset and contrast checks correct.
   The hint text says "amber" today.
5. Dark-only themes: Mode must stay saved, but the visible theme is dark.
6. Focus ring and scrollbar: the focus ring uses `--cyan`. Check 3:1 on every surface.
7. `home.css` `.hp-grain` has a fixed opacity. It does not follow `--grain-opacity` yet.
8. Charts and progress bars: confirm that each one uses theme tokens.
9. Scenes: create the renderer once. Update materials on theme change. Check the light theme.
10. Reduced motion: the canvas must not exist. The ambient motion and theme animation must stop.
11. Performance: no frame when the effects are at rest. Hold 60 FPS on `/app/chat` during a streamed answer.
    Measure with a Playwright trace and `requestAnimationFrame` deltas. Give the method.
12. Bundle size: report the size after each phase.
13. CSP: no remote asset. The new code uses local CSS, canvas and bundled fonts only.
14. The pre-existing uncommitted files stay uncommitted.

## 15. Questions

1. Can Phase 3 make `.ws` transparent and keep `.ws-top`, `.ws-rail`, `.ws-head` and `.ws-inspector` solid?
   Can `.hp-cell` and `.hp-ticker` stay solid? See section 4.
2. Appendix A does not give Legacy `--on-accent` and `--fx-color`. May I use `--on-accent: #0e1116`
   and `--fx-color: #f5b83d`? Legacy effects are off, so `--fx-color` is unused.
3. `read_url` cannot view `igloo.inc`. Please send screenshots or a video for the space, depth and motion
   reference.
