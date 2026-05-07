---
version: alpha
name: Retro CRT OS UI
description: A profile-driven neo-brutalist 90s operating-system game UI rendered through a separate CRT display layer.
colors:
  primary: "#050C0A"
  secondary: "#09120F"
  tertiary: "#0B254F"
  neutral: "#D8E0D5"
  accent: "#D9B85D"
  success: "#7BE034"
  info: "#18C7D5"
  border: "#C3CBBF"
  muted: "#7F8B82"
  void: "#000302"
typography:
  title:
    fontFamily: IBM Plex Mono
    fontSize: 16px
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: 0.08em
  body:
    fontFamily: IBM Plex Mono
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.32
  display:
    fontFamily: Tiny5
    fontSize: 92px
    fontWeight: 400
    lineHeight: 1
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  default-stage-width: 1600px
  default-stage-height: 900px
  taskbar-height: 46px
rounded:
  none: 0px
  screen: 26px
crtProfile:
  schema: "https://cli-ux.local/schemas/crt-profile.schema.json"
  defaultAspect: "16:9"
  supportedAspects:
    - "16:9"
    - "4:3"
    - "2:1"
    - "custom"
  tweaksPanel: sidecar-outside-crt
components:
  window:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.neutral}"
    rounded: "{rounded.none}"
  titlebar:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.accent}"
    typography: "{typography.title}"
  task-button:
    backgroundColor: "{colors.border}"
    textColor: "{colors.primary}"
    rounded: "{rounded.none}"
  task-button-active:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.accent}"
  dialogue-choice-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.accent}"
---

## Overview

This project is a frontend-only browser game UI that should feel like one dense 1990s CRT computer screen. UI authoring and CRT display are separate concerns:

- **UI layer:** React/Zustand app state is expressed through CRT-compatible primitives, producing one `SceneNode` tree for every app surface.
- **Display layer:** a profile-driven CRT adapter presents that same source surface with CRT-on or CRT-off output.
- **Input bridge:** pointer and keyboard events are converted back to the same source-coordinate SceneNode actions that the CRT display samples.
- **Tweaks sidecar:** a designer-facing control panel edits CRT profile values only and sits outside the CRT output.

Do not treat CRT effects as feature UI. A designer or engineer should be able to edit RPG windows, taskbar buttons, or panel content without touching shader code. A shader/compositor change should not require changes to character, map, inventory, or journal components.

## Colors

The palette uses near-black glass and terminal panels, blue OS chrome, pale phosphor text, amber emphasis, cyan identity labels, and green system/status states.

- **Primary / void:** black-green screen base; avoid pure white backgrounds.
- **Tertiary:** Win9x-like deep blue titlebars.
- **Accent:** amber labels, active frames, and important OS chrome.
- **Info:** cyan speaker/player labels and avatar/system identity.
- **Success:** green status text, active response outlines, and health/body readouts.
- **Border/muted:** square ASCII-like panel separators and low-emphasis frame lines.

CRT texture may darken or bloom these values, but it must not redefine the palette or wash text into unreadability.

## Typography

Use IBM Plex Mono for normal UI and Tiny5 only for display-like glyph moments. Text must remain readable before CRT effects are applied.

Rules:

- Window titles are uppercase, bold, and letter-spaced.
- Body text stays clean and readable; CRT scanlines are display texture, not font degradation.
- Korean labels must use the same mono rhythm and must not be rasterized into unreadable low-resolution text.
- Do not lower source UI resolution to create nostalgia. CRT feeling comes from display treatment, not broken glyphs.

## Layout

The default source screen is `1600x900`, but the CRT framework supports profile-selected source aspects such as `16:9`, `4:3`, `2:1`, and `custom`.

- Initial desktop: wallpaper with draggable app icons; no RPG windows are open by default.
- Player Status and Main Terminal are launchable desktop icons.
- Open Player window: left column default geometry after launch.
- Open Main Terminal: large right window default geometry after launch.
- Taskbar: fixed 46px bottom OS strip in the canonical source grid showing Start, running app buttons, and current real system time.
- Journal, inventory, signal, and alert windows are OS windows over the same source coordinate system.
- The browser viewport scales the whole selected source screen uniformly with contain/cover behavior from the active CRT profile.
- For alternate aspects, the canonical OS layout is scaled into the profile source surface so visual output and hit geometry remain aligned.
- Player portraits are React/static image assets (`public/assets/player-profile.png`) and are sampled into the source canvas before CRT effects, so profile art receives the same shader treatment as text and windows.

The UI layer owns logical source layout. The CRT display layer samples that layout; it must not invent separate window positions.

## CRT Profile Contract

CRT presentation is configured by JSON profile files under `src/display/crt/profiles/` and normalized by `src/display/crt/profile/crtProfile.js`.

Profile sections:

- `screen`: aspect, fit mode, source size, safe area, overscan.
- `distortion`: enable flag, curvature, edge compression, corner softness.
- `phosphor`: scanlines, mask strength, sharpness, glow.
- `color`: brightness, contrast, saturation, gamma, overlay color/strength.
- `optics`: bloom, vignette, glare, noise.
- `motion`: FPS cap, flicker, jitter, rolling line.
- `cursor`: native or shader cursor, old Windows arrow, crosshair, and block options, native hiding inside screen.
- `cabinet`: optional CRT/monitor model outside the screen; it must remain visible outside the sampled screen and must not intercept input.

Profiles must be editable from the Tweaks panel, exportable as JSON, and loadable without touching game/UI source files.

## Tweaks Panel

Tweaks is a prototype/checking tool, not a player-facing UI.

- It must stay outside the CRT compositor and must not receive curvature or scanlines.
- It may change only CRT profile/display settings.
- It must support preset selection, import, and export.
- Exported JSON should be commit-ready as a `.crt-profile.json` preset.
- It must not mutate RPG state, inventory, dialogue, quests, or OS window content.

## Elevation & Depth

Depth is neo-brutalist and OS-like: hard shadows, double borders, titlebar contrast, and focused-window outlines. Avoid soft modern glass cards.

CRT curvature is not elevation. It belongs to the display compositor and should be applied to the whole screen as one sampled surface.

## Shapes

Use square UI geometry. Rounded corners are reserved for the outer CRT glass/compositor presentation only.

- Window corners: square.
- Buttons: square, inset border, hard shadow.
- CRT screen: subtle outer screen rounding may appear only in display/compositor CSS or shader output.

## Components

### Window

A window is the base OS unit. It contains a titlebar, content frame, `_` minimize, `□` maximize/restore, `X` close, and an optional resize handle. `LOCK` and `MOVE` are not valid window controls in this framework.

### Desktop Icon

Desktop icons are draggable launchers on the source desktop. Single-click selects an icon. Double-click opens/focuses its app window. Icon hit geometry must be represented in `sourceHitModel.js` so CRT-on pointer coordinates match the warped visible icon.

### TaskBar and TaskBar Button

The taskbar is always bottom-aligned inside the source screen. Closed apps are not shown as running buttons. Open or minimized windows appear as taskbar buttons; clicking a button focuses/restores or minimizes consistently.

### Start Menu

The Start menu is intentionally minimal for the framework demo. It contains only `CRT ON/OFF` and `Full Screen`. Do not add sound, logout, language, title-screen, or other RPG-product actions to the framework Start menu.

### Dialog / Alert Box

Dialogs use Radix semantics and must remain keyboard accessible. CRT rendering must not remove modal role, focus trapping, Escape close, or button activation.

### CRT Display Host

The display host presents the source UI. CRT-on adds WebGL/CRT curvature, scanlines, chroma, bloom, vignette, and shader cursor. CRT-off removes the shader but keeps the same logical source screen.

### Input Bridge

Pointer events are converted to source coordinates when the visible screen is warped. The hit model must come from shared source layout data, not from a canvas renderer or unrelated hidden DOM rectangles.

## Do's and Don'ts

### Do

- Develop feature UI as React-authored compiler input under `src/apps/**`; use `src/ui/**` only for shared non-app utilities if needed.
- Keep CRT code in `src/display/crt/**` and display adapters in `src/display/**`.
- Keep hit geometry in shared source layout/input models.
- Verify with build, architecture guard, design.md lint, CRT profile checks, and CRT smoke tests.
- Preserve React semantics and accessibility even when the visible output is canvas/WebGL.
- Use Tweaks to find good CRT values, then export and commit the profile JSON.

### Don't

- Do not import Three.js or CRT shader modules from `src/ui/**`.
- Do not make `canvasSourceRenderer` own click/hit descriptors.
- Do not reintroduce live DOM screenshot capture for drag, pointermove, popup, or steady-state CRT rendering.
- Do not use radial/radar rings, water-like displacement, or decorative 3D meshes as the CRT effect.
- Do not let CRT-on and CRT-off become different source layouts.
- Do not hide severe readability problems behind “retro” pixelation.

## Primitive Framework Binding Rules

- Application UI is authored as React DOM-like or CRT-compatible React source that compiles to SceneNodes.
- SceneNodes are the only shared contract between app state, DOM Renderer, CRT Canvas Renderer, and source-coordinate hit testing.
- Each interactive SceneNode must include an action descriptor with stable `actionId` and serializable `payload`.
- Renderers may switch on registered primitive types only; they must not branch on app ids such as Internet, Doom, Notepad, or Folder.
- `CrtTextInput` owns focus/caret/keyboard semantics at the primitive level. DOM Renderer may use native inputs internally, but app code should not depend on arbitrary raw inputs for CRT parity.
- `CrtCanvasSlot` is the approved bridge for frame buffers and custom raster content such as a game frame. The slot remains a primitive node with stable bounds and hit behavior.
- CRT Tweaks remains a sidecar devtool. It may use raw HTML because it is not part of the app SceneNode tree and does not need CRT ON/OFF parity.
- Any temporary raw DOM or imperative bridge must be listed in `src/framework/framework-debt.js` with removal criteria.


## AI Agent Implementation Rules

These rules are mandatory for future AI-assisted changes so the project does not drift back into two UI implementations:

1. **One app source only:** add or change UI behavior in state/actions and React-authored compiler input, not separately in DOM and CRT code.
2. **Renderer parity:** every new primitive must have both DOM and CRT renderer support before it is considered complete.
3. **Action descriptors:** clickable, draggable, focusable, or editable nodes must expose stable `actionId` + serializable `payload`; do not infer behavior from element ids in renderer code.
4. **No app-specific canvas branches:** `canvasSourceRenderer` and CRT renderer code may branch on primitive type, not on apps like Doom, Internet, Folder, or Notepad. Use `CrtCanvasSlot` for custom raster surfaces.
5. **No silent arbitrary DOM CRT promise:** public users may author React DOM-like source only inside the supported compiler subset. Unsupported DOM must fail with diagnostics; raw uncompiled DOM is allowed only for dev-only sidecars such as Tweaks.
6. **Tweaks exception:** Tweaks may use normal form controls because it sits outside the CRT output and changes only profile/display values.
7. **Debt must be explicit:** any temporary imperative bridge must be listed in `src/framework/framework-debt.js` with owner, reason, and removal acceptance criteria.
8. **Browser evidence required:** changes to UI, input, CRT geometry, profiles, or renderer behavior require Playwright-backed verification via `npm run verify:crt` plus the relevant static guards.

## CRT-Compatible React Design Subset

Design source should use compiler-supported tokens rather than arbitrary CSS.

Supported examples:
- primitives/components: Desktop, Window, Titlebar, Panel, Frame, Button, Text, TextInput, Icon, Taskbar, Menu, MenuItem, Dialog, CanvasSlot, Image, Rect, Divider.
- intrinsic aliases: div, section, button, span, p, img, input, textarea, ul, li.
- token classes: `text-amber`, `text-cyan`, `text-green`, `text-dim`, `font-bold`, `font-black`, `hover:border-green`, deterministic spacing/size tokens such as `p-2`, `w-32`.
- interactions: action descriptors (`{ actionId, payload }`) instead of function-only event handlers.

Unsupported in public/demo UI:
- arbitrary Tailwind values, CSS selectors, media queries, animations, uncontrolled third-party widgets, arbitrary inline style objects, portals, and `domOnly/devOnly` props.

CRT Tweaks and debug overlays may be DOM-only only when listed in `.crt/dev-only-allowlist.json`.

## React DOM Transform Design Guardrail

Design tokens may be expressed in static Tailwind-like classes only when those classes are mapped by the CRT compiler. Unsupported visual tokens are not ignored; they become `CRT_TRANSFORM_UNSUPPORTED_CLASS` diagnostics so the design system and CRT renderer stay in parity. Tweaks/Debug UI is the only accepted DOM-only exception.

## CRT compiler authoring guardrail

Every CRT-targeted React element must declare a stable id, explicit bounds, and required semantic content such as labels, titles, icons, image sources, or actions. Do not rely on renderer defaults. If a new UI construct is needed, add a compiler mapping, primitive, renderer coverage, and parity/browser tests before using it in app code.
