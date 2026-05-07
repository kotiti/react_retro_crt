# Architecture: React to CRT Scene Framework

## Goal

`react_retro_crt` lets developers build one React-authored app UI and present it through either a flat/debug renderer or a strong CRT/WebGL renderer. The framework compiles supported React/DOM-like source patterns into a renderer-neutral `SceneNode` tree. Unsupported constructs produce diagnostics instead of silently drifting into a second UI implementation.

## Pipeline

```text
React-authored app source
  -> CRT compiler/analyzer
  -> diagnostics for unsupported constructs
  -> SceneNode tree
  -> DOM/debug renderer
  -> CRT/canvas renderer
  -> SourceCanvas texture
  -> WebGL CRT compositor
  -> SourceInputLayer dispatches source-coordinate actions
```

## Why this structure exists

A visual CRT shader alone can make a page look curved, but it does not solve interaction alignment, input latency, or DOM/CRT parity. This framework treats CRT output as a display renderer for a shared scene. That keeps UI authoring React-friendly while still allowing a high-fidelity CRT compositor.

## Boundaries

- `src/apps/**` - React-authored app/demo UI sources.
- `src/framework/compiler/**` - source analyzer, mappings, diagnostics, and transform rules.
- `src/framework/scene/**` - `SceneNode` schema and validation.
- `src/framework/registry/**` - primitive registry and renderer coverage metadata.
- `src/framework/renderers/dom/**` - DOM/debug projection of the scene.
- `src/framework/renderers/crt/**` - canvas/source-coordinate projection of the scene.
- `src/framework/interaction/**` - action dispatch and hit descriptor creation.
- `src/display/source-canvas/**` - source canvas adapter. It must ask the CRT renderer to draw a scene; it must not own app-specific drawing branches.
- `src/display/crt/**` - shader/WebGL CRT presentation, cursor composition, profiles, and display geometry.
- `src/input/**` - source-coordinate pointer/keyboard bridge.
- `src/tweaks/**` - development-only CRT profile controls outside the app primitive contract.

## Compiler contract

The compiler/analyzer must be strict:

1. Supported tags/classes/events are transformed into scene primitives.
2. Unsupported tags/classes/events produce diagnostics with file, location, code, message, and suggestions.
3. Diagnostics are written in a machine-readable format so a developer or coding agent can add a mapping, adapter, primitive, renderer, or source rewrite.
4. Silent fallback is not allowed for app UI.
5. Dev-only surfaces, such as Tweaks/Debug UI, must be explicitly allowlisted.

## Renderer contract

DOM/debug and CRT/canvas renderers are projections of the same scene.

- They must not own separate app behavior.
- They must not define conflicting hover, focus, text, taskbar, clock, or window rules.
- New primitives require renderer support in both paths or an explicit diagnostic/allowlist decision.
- Source-coordinate hit descriptors must be derived from `SceneNode` bounds and actions.

## CRT display contract

The CRT display layer owns presentation only:

- curvature
- scanlines and phosphor mask
- bloom and vignette
- color grading
- shader cursor composition
- optional cabinet/monitor visuals
- profile-driven geometry

It must not own app windows, app state, folder content, text input state, or demo-specific drawing logic.

## Agent repair workflow

When verification reports unsupported source constructs:

1. Read the diagnostics JSON.
2. Decide whether the source should be rewritten, mapped to an existing primitive, adapted, or represented by a new primitive.
3. Add or modify compiler mappings.
4. Add DOM renderer support.
5. Add CRT renderer support.
6. Add hit/action coverage if the primitive is interactive.
7. Add or update verification.
8. Re-run the compiler, framework, browser, and build checks.

This keeps the framework extensible without normalizing hidden second implementations.

## Enforcement commands

```bash
npm run verify:architecture
npm run verify:framework
npm run verify:crt-compiler
npm run verify:react-dom-crt-transform
npm run verify:crt-profile
npm run verify:crt
npm run test:e2e
npm run build
```

## Non-goals

- No arbitrary HTML-to-CRT promise without diagnostics.
- No server-side browser/proxy implementation.
- No continuous DOM screenshot capture default runtime.
- No app-specific source-canvas drawing branches.
- No separate CRT-only app code path.
