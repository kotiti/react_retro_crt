# CLI_UX

Frontend-only retro CRT OS UI project. The app is structured as a normal React/Zustand UI framework first, then rendered through an optional CRT presentation layer.

## Runtime model

CLI_UX is split into three layers:

1. **Source UI** (`src/ui/**`, `src/state/**`) — normal React-style OS/game UI: windows, taskbar, dialogs, store actions, layout state, accessibility semantics.
2. **Source renderer + input bridge** (`src/display/source-canvas/**`, `src/input/**`, `src/ui/layout/**`) — renders the source UI into one source-coordinate surface and maps pointer input back into that same coordinate system.
3. **CRT display layer** (`src/display/crt/**`, `src/display/cabinet/**`) — optional WebGL/CRT compositor, shader cursor, curvature, scanlines, color, motion, and optional monitor/cabinet frame.

Feature UI must be authored as if it were a regular React application. CRT code samples that UI; it must not own game state, window content, or app behavior.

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

Future workflow: develop privately here → run the exporter → inspect the public tree → commit/push from `D:\Project\react_retro_crt`.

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

- `default` — 16:9 curved CRT profile.
- `debug-flat` — shader-off/flat profile for baseline UI debugging.
- `classic-4x3` — 4:3 CRT source surface.
- `wide-2x1` — 2:1 wide source surface.

Profiles are normalized by `src/display/crt/profile/crtProfile.js`. Runtime state lives in `src/display/crt/profile/crtProfileStore.js` and is exposed in development as `window.__CRT_PROFILE_STORE` for smoke tests and debugging.

## Tweaks UI

The Tweaks panel is a prototype-only sidecar that is intentionally **outside** the CRT screen and does not receive CRT distortion.

- Open/close: click **CRT Tweaks** or press `Ctrl+Alt+T`.
- Scope: CRT-only settings such as aspect, fit, curvature, scanlines, color overlay, flicker/jitter, shader cursor, and cabinet option.
- Export: copy the generated JSON from the panel and commit it as a profile file.
- Import: paste a profile JSON to preview/apply it.

Do not put game controls, inventory, quest, or RPG state in Tweaks. It is only for presentation calibration.

## Adding UI features

1. Add/update source UI state in `src/state/**`.
2. Add/update React-visible source controls in `src/ui/**` when semantics are needed.
3. Add matching source-canvas drawing only in `src/display/source-canvas/**`.
4. Add hit rectangles in `src/ui/layout/sourceHitModel.js` using source coordinates.
5. Do not import Three.js, shader modules, or CRT profile code into `src/ui/**` feature components.

The demo is now desktop-first:

- first render shows wallpaper + draggable desktop icons only;
- double-clicking an icon opens its OS window;
- running windows appear in the taskbar;
- the Start menu intentionally exposes only `CRT ON/OFF` and `Full Screen`;
- window chrome uses `_`, `□`, and `X` controls; `LOCK`/`MOVE` is not part of the OS contract.

Framework boundary for reuse:

- `src/display/DisplayHost.jsx` is the integration seam for any React UI that should be rendered through CRT.
- `src/ui/primitives/OSPrimitives.jsx` contains the demo OS primitives.
- `src/display/crt/**` and `src/display/source-canvas/**` are presentation/runtime layers, not app feature owners.

The CRT-on and CRT-off views must represent the same source UI. If a click target appears at one place visually but triggers elsewhere, fix the source hit model or CRT input mapping rather than adding DOM hacks.

## Verification commands

Run these before claiming a CRT/UI framework change is complete:

```bash
npm run build
npm run design:lint
npm run verify:architecture
npm run verify:crt-profile
npm run verify:crt
npm run verify:public-export
```

What they protect:

- `design:lint` — DESIGN.md front matter and required design guidance.
- `verify:architecture` — source UI / CRT display boundary rules.
- `verify:crt-profile` — profile schema, presets, runtime geometry, Tweaks wiring, shader dimensions.
- `verify:crt` — browser smoke for CRT on/off, input alignment, profile preset switching, Tweaks visual deltas, shader cursor styles, visible cabinet frame, and screenshot artifacts.

## Player Status portrait

The Player Status portrait is an ordinary React asset at `public/assets/player-profile.png` and is also preloaded by the source-canvas renderer. Replace that file to test how real character art behaves under the CRT shader; do not hard-code portraits in the shader or cabinet layer.

## DESIGN.md

`DESIGN.md` is the root design-system contract for AI/editor agents. It follows the DESIGN.md pattern: machine-readable YAML front matter plus human-readable usage rules. Keep it updated when changing palette, typography, spacing, components, CRT display rules, or profile/tweaks contracts.
