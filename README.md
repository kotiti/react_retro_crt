# CLI_UX

Frontend-only retro CRT OS UI project. The app is structured as a normal React/Zustand UI framework first, then rendered through an optional CRT presentation layer.

## Runtime model

CLI_UX is split into three layers:

1. **Source UI / primitive scene** (`src/framework/**`, `src/state/**`) ??React/Zustand app state is expressed as CRT-compatible primitives and compiled into a renderer-neutral `SceneNode` tree.
2. **Source renderer + input bridge** (`src/display/source-canvas/**`, `src/input/**`, `src/ui/layout/**`) ??renders the `SceneNode` tree into one source-coordinate surface and maps pointer/keyboard input back into the same action descriptors.
3. **CRT display layer** (`src/display/crt/**`, `src/display/cabinet/**`) ??optional WebGL/CRT compositor, shader cursor, curvature, scanlines, color, motion, and optional monitor/cabinet frame.

Feature UI must be authored once through the CRT primitive contract. CRT code samples/renders that shared scene; it must not own game state, window content, or app behavior.

## Development

```bash
npm install
npm run dev
```

Open the Vite URL printed by the dev server, usually `http://127.0.0.1:5173/` or `http://localhost:5173/`.

## Public repo export

`CLI_UX` is the private working tree. The public package/demo lives in a separate clean repo at:

```text
D:\Project\react_retro_crt
https://github.com/kotiti/react_retro_crt.git
```

Only allowlisted public files are copied; private agent/runtime/wiki folders are never exported.

```powershell
npm run public:export:dry
npm run public:export
npm run verify:public-export
git -C D:\Project\react_retro_crt status --short
```

The exporter copies `src/`, `public/`, public docs/config, and the public verification scripts only. It refuses to export into this private repo, preserves the destination `.git`, checks the public remote, and fails if private workspace, runtime, generated build, dependency, or local environment paths appear in the destination.

Future workflow: develop privately here ??run the exporter ??inspect the public tree ??commit/push from `D:\Project\react_retro_crt`.

## CRT profiles

CRT behavior is data-driven by profile JSON files in:

```text
src/display/crt/profiles/*.crt-profile.json
```

Profile schema identity:

```json
{
  "$schema": "https://cli-ux.local/schemas/crt-profile.schema.json",
  "schemaVersion": 1,
  "id": "default",
  "label": "Default 16:9 CRT",
  "screen": { "aspect": "16:9", "fit": "contain", "baseWidth": 1600, "baseHeight": 900 },
  "distortion": { "enabled": true, "curvature": 0.18 },
  "phosphor": { "scanlineStrength": 0.13, "maskStrength": 0.11 },
  "color": { "brightness": 1, "contrast": 1.06, "saturation": 1.04 },
  "optics": { "vignette": 0.32, "bloom": 0.18 },
  "motion": { "fpsCap": 45, "flicker": 0.035, "jitter": 0.002 },
  "cursor": { "mode": "crt-shader", "shape": "old-win-arrow" },
  "cabinet": { "enabled": false, "type": "none" }
}
```

Available presets:

- `default` ??16:9 curved CRT profile.
- `debug-flat` ??shader-off/flat profile for baseline UI debugging.
- `classic-4x3` ??4:3 CRT source surface.
- `wide-2x1` ??2:1 wide source surface.

Profiles are normalized by `src/display/crt/profile/crtProfile.js`. Runtime state lives in `src/display/crt/profile/crtProfileStore.js` and is exposed in development as `window.__CRT_PROFILE_STORE` for smoke tests and debugging.

## Tweaks UI

The Tweaks panel is a prototype-only sidecar that is intentionally **outside** the CRT screen and does not receive CRT distortion.

- Open/close: click **CRT Tweaks** or press `Ctrl+Alt+T`.
- Scope: CRT-only settings such as aspect, fit, curvature, scanlines, color overlay, flicker/jitter, shader cursor, and cabinet option.
- Export: copy the generated JSON from the panel and commit it as a profile file.
- Import: paste a profile JSON to preview/apply it.

Do not put game controls, inventory, quest, or RPG state in Tweaks. It is only for presentation calibration.

## Adding UI features

1. Add/update app state and actions in `src/state/**`.
2. Author React UI under `src/apps/**`; the CRT compiler emits `SceneNode` output. Do not add manual SceneNode app builders or compatibility fallbacks.
3. Register any new primitive type in `src/framework/registry/primitiveRegistry.js`.
4. Implement renderer support in both `src/framework/renderers/dom/**` and `src/framework/renderers/crt/**`.
5. Add hit/action metadata through SceneNodes and `src/framework/interaction/**`; do not add app-specific rectangles outside the compiled scene/hit model.
6. Do not import Three.js, shader modules, or CRT profile code into app/scene authoring code.

The demo is now desktop-first:

- first render shows wallpaper + draggable desktop icons only;
- double-clicking an icon opens its OS window;
- running windows appear in the taskbar;
- the Start menu intentionally exposes only `CRT ON/OFF` and `Full Screen`;
- window chrome uses `_`, `??, and `X` controls; `LOCK`/`MOVE` is not part of the OS contract.

Framework boundary for reuse:

- `src/display/DisplayHost.jsx` is the integration seam for any app scene that should be rendered through CRT.
- `src/framework/scene/buildScene.js` was deleted; recreating legacy app-scene builders is forbidden.
- `src/framework/primitives/CrtPrimitives.jsx` documents the public primitive authoring surface.
- `src/display/crt/**` and `src/display/source-canvas/**` are presentation/runtime layers, not app feature owners.

The CRT-on and CRT-off views must represent the same source UI. If a click target appears at one place visually but triggers elsewhere, fix the source hit model or CRT input mapping rather than adding DOM hacks.

## Verification commands

Run these before claiming a CRT/UI framework change is complete:

```bash
npm run build
npm run design:lint
npm run verify:architecture
npm run verify:framework
npm run verify:crt-profile
npm run verify:crt
npm run verify:public-export
```

What they protect:

- `design:lint` ??DESIGN.md front matter and required design guidance.
- `verify:architecture` ??source UI / CRT display boundary rules.
- `verify:framework` ??primitive registry, renderer coverage, SceneNode hit/action descriptors, and no app-specific canvas/input branches.
- `verify:crt-profile` ??profile schema, presets, runtime geometry, Tweaks wiring, shader dimensions.
- `verify:crt` ??browser smoke for CRT on/off, input alignment, profile preset switching, Tweaks visual deltas, shader cursor styles, app parity, and screenshot artifacts.

## Player Status portrait

The Player Status portrait is an ordinary React asset at `public/assets/player-profile.png` and is also preloaded by the source-canvas renderer. Replace that file to test how real character art behaves under the CRT shader; do not hard-code portraits in the shader or cabinet layer.

## DESIGN.md

`DESIGN.md` is the root design-system contract for AI/editor agents. It follows the DESIGN.md pattern: machine-readable YAML front matter plus human-readable usage rules. Keep it updated when changing palette, typography, spacing, components, CRT display rules, or profile/tweaks contracts.

## CRT Primitive Framework

The public authoring contract is now a CRT-compatible primitive tree, not arbitrary app DOM auto-conversion. App surfaces should be expressed through primitives such as `CrtDesktop`, `CrtWindow`, `CrtPanel`, `CrtButton`, `CrtText`, `CrtTextInput`, `CrtIcon`, `CrtMenu`, `CrtTaskbar`, `CrtFrame`, `CrtList`, `CrtImage`, and `CrtCanvasSlot`.

Primitive authoring resolves to a shared `SceneNode` tree under `src/framework/scene`. Both renderers consume that same tree:

```text
CRT primitives / app state
  -> compiler-generated SceneNode model
  -> DOM Renderer (`src/framework/renderers/dom/DomRenderer.jsx`)
  -> CRT Canvas Renderer (`src/framework/renderers/crt/CrtCanvasRenderer.js`)
  -> SourceCanvas -> WebGL CRT compositor
```

Rules for contributors and AI agents:

- Do not add app-specific drawing branches to `src/display/source-canvas/canvasSourceRenderer.js`.
- Do not add app-specific hit geometry to `src/ui/layout/sourceHitModel.js`; add bounds/actions to SceneNodes instead.
- Interactive primitives must carry an action descriptor `{ actionId, payload }`.
- CRT Tweaks is a dev-only sidecar and is exempt from primitive app-surface rules.
- Run `npm run verify:framework` before build whenever changing UI, renderer, input, or app surfaces.

Current migration note: old raw DOM app surface files were removed/unmounted. Any remaining compatibility bridge must be recorded in `src/framework/framework-debt.js`. The authoritative visual model, hit model, and app action model are routed through SceneNodes.

## React to CRT Compiler Contract

This project is not an arbitrary DOM screenshot pipeline. Public/demo UI must be authored as React-style source that can be compiled into the SceneNode IR consumed by both renderers:

`src/apps/** React source -> src/framework/compiler/* diagnostics/runtime compiler -> SceneNode -> DomRenderer and CrtCanvasRenderer`.

Rules for agents and contributors:
- Public/demo UI must pass `node scripts/verify-crt-compiler.mjs`.
- Unsupported tags, classes, inline styles, event functions, and `domOnly/devOnly` props fail loudly with diagnostics JSON.
- Dev-only DOM exceptions are limited to `.crt/dev-only-allowlist.json` surfaces: Tweaks, DebugOverlay, DiagnosticsPanel.
- Do not add app behavior branches to DOM or CRT renderers. Put behavior in SceneNode action descriptors and `src/framework/interaction/sceneActions.js`.
- The old `src/framework/scene/buildScene.js` guard file was removed entirely. Legacy adapter files must stay deleted; missing mappings must fail through compiler diagnostics.

Typical workflow:

```bash
npm run verify:crt-compiler
npm run verify:framework
npm run test:e2e
```

When diagnostics fail, repair the mapping or source: add a primitive, add a token/event mapping, rewrite unsupported JSX, or document a valid dev-only exception. Do not bypass by rendering a second UI branch.

## React DOM to CRT Transform Contract

This project does **not** require public/demo authors to hand-write SceneNode trees as the default workflow. The target framework flow is:

1. Author a React DOM-like component with static `className` tokens and `data-crt` annotations.
2. Run `npm run verify:react-dom-crt-transform`.
3. Supported tags/classes/events compile to `.crt/generated/*.scene.js` SceneNode factories.
4. Unsupported tags/classes/events fail with diagnostics v2 JSON under `test-artifacts/react-dom-crt-transform/`.
5. Run `node scripts/repair-crt-diagnostics.mjs --dry-run <diagnostics.json>` to create an agent-readable repair queue.

Do not silently add a second CRT-only implementation for a feature. If a DOM source cannot compile, add an adapter, primitive, token mapping, action mapping, or rewrite the source and add tests.
