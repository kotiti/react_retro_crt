# react_retro_crt

`react_retro_crt` is a frontend-only React/Vite framework and demo for rendering a React-authored UI through a retro CRT display pipeline.

The project goal is simple: write app UI once in React, compile the supported structure into a CRT-compatible scene, and render that same scene through both a flat debug view and a curved CRT/WebGL output.

## What it provides

- React app surfaces annotated for CRT compilation.
- Agent-readable CRT compiler diagnostics for unsupported tags, classes, and event patterns.
- A renderer-neutral `SceneNode` model shared by DOM/debug and CRT/canvas renderers.
- Source-coordinate input so clicks, dragging, typing, and the shader cursor stay aligned with the visible CRT screen.
- Profile-driven CRT effects: aspect ratio, curvature, scanlines, mask, bloom, vignette, flicker, jitter, color, and cursor mode.
- A dev-only Tweaks panel for tuning CRT profiles without changing app code.
- A small OS-desktop demo with icons, windows, folders, text files, a browser-like window, and a Doom demo slot.

This is not a DOM screenshot filter. It is a framework that compiles supported React UI patterns into a scene that the CRT renderer can draw directly.

## Quick start

```bash
npm install
npm run dev
```

Open the Vite URL printed by the dev server, usually `http://127.0.0.1:5173/`.

## Verification

Run these before publishing or changing framework boundaries:

```bash
npm run build
npm run verify:architecture
npm run verify:framework
npm run verify:crt-profile
npm run verify:crt-compiler
npm run verify:react-dom-crt-transform
npm run verify:crt
npm run test:e2e
```

What the checks protect:

- `verify:architecture` - source UI, CRT display, input, and Tweaks boundaries.
- `verify:framework` - primitive registry coverage, renderer parity, hit/action descriptors, and no app-specific drawing branches.
- `verify:crt-profile` - profile schema, presets, Tweaks wiring, geometry, and shader config.
- `verify:crt-compiler` - unsupported React/Tailwind/event diagnostics are emitted instead of ignored.
- `verify:react-dom-crt-transform` - React source can be transformed into the CRT-compatible scene contract.
- `verify:crt` and `test:e2e` - browser scenarios for CRT on/off, desktop actions, input, and app behavior.

## Architecture at a glance

```text
React-authored UI source
  -> CRT compiler/analyzer
  -> SceneNode tree
  -> DOM/debug renderer
  -> CRT canvas renderer
  -> SourceCanvas texture
  -> WebGL CRT compositor
  -> SourceInputLayer maps pointer/keyboard back to SceneNode actions
```

The important rule is that app behavior is authored once. CRT ON and CRT OFF may use different presentation renderers, but they must consume the same scene and dispatch the same actions.

## Authoring app UI

1. Write React UI under `src/apps/**` using supported tags and CRT annotations such as `data-crt`.
2. Use supported static styling tokens/classes so the compiler can map layout, color, borders, and text into scene props.
3. Use serializable action descriptors instead of opaque inline event behavior when the interaction must work in CRT mode.
4. Run the compiler verification.
5. If diagnostics appear, add a mapping, adapter, primitive, renderer support, or rewrite the source to a supported pattern.

Unsupported constructs must fail loudly. Do not add silent fallbacks that make DOM and CRT diverge.

### Example source pattern

```jsx
export function SettingsWindow() {
  return (
    <div data-crt="window" className="w-[520px] h-[360px] bg-crt-bg border border-crt-border">
      <div data-crt="titlebar" className="h-8 bg-blue-950 text-amber-200">
        Settings
      </div>
      <button data-crt="button" data-crt-action="settings.close">
        Close
      </button>
    </div>
  );
}
```

If a tag or class cannot be compiled, the analyzer writes diagnostics that an engineer or coding agent can act on.

## CRT profiles and Tweaks

CRT profile JSON files live in `src/display/crt/profiles/*.crt-profile.json`.

Common fields include:

- `screen.aspect`, `screen.fit`, `screen.baseWidth`, `screen.baseHeight`
- `distortion.enabled`, `distortion.curvature`
- `phosphor.scanlineStrength`, `phosphor.maskStrength`
- `color.brightness`, `color.contrast`, `color.saturation`, `color.overlay`
- `optics.vignette`, `optics.bloom`
- `motion.fpsCap`, `motion.flicker`, `motion.jitter`
- `cursor.mode`, `cursor.shape`
- `cabinet.enabled`, `cabinet.type`

The CRT Tweaks UI is a development sidecar. It is intentionally outside the CRT screen so designers can change profile values, export JSON, and compare visual output without those controls being distorted.

## Public boundaries

- `src/apps/**` - React-authored demo/app surfaces.
- `src/framework/compiler/**` - analyzer, diagnostics, mappings, and scene compilation.
- `src/framework/scene/**` - renderer-neutral scene schema.
- `src/framework/renderers/dom/**` - DOM/debug projection.
- `src/framework/renderers/crt/**` - source-canvas projection.
- `src/display/**` - source canvas, CRT compositor, profile runtime, and optional cabinet/cursor visuals.
- `src/input/**` - source-coordinate pointer and keyboard bridge.
- `src/tweaks/**` - dev-only CRT tuning UI.

## Non-goals

- No server/proxy browsing layer.
- No arbitrary HTML-to-CRT magic without diagnostics.
- No continuous DOM screenshot capture as the default path.
- No separate CRT-only app implementation.
- No private workspace/runtime files in the public package.

## More documentation

- `DESIGN.md` - visual system, tokens, component rules, and CRT presentation guidance.
- `ARCHITECTURE.md` - source-to-scene compiler pipeline and enforcement contract.
