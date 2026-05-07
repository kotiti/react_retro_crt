---
version: alpha
name: react_retro_crt Design System
description: Public design contract for React-authored UI rendered through a retro CRT scene pipeline.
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
  schema: "https://react-retro-crt.local/schemas/crt-profile.schema.json"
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

`react_retro_crt` should feel like a dense 1990s computer display while remaining a reusable React framework. The visible style is retro, but the implementation must stay structured and predictable.

- **UI layer:** React app state is authored once and compiled into CRT-compatible `SceneNode` primitives.
- **Display layer:** the same source scene is rendered by a flat DOM/debug renderer or a CRT canvas/WebGL renderer.
- **Input bridge:** pointer and keyboard events resolve against source-coordinate SceneNode hit/actions, not duplicated DOM-only geometry.

Design work should improve the source scene and shared tokens first. CRT effects are presentation tuning, not a second copy of the interface.

## Colors

Use a dark phosphor-first palette with a small set of strong accents:

- `primary` and `secondary` for app panels and desktop surfaces.
- `tertiary` for 90s-style title bars and active task buttons.
- `neutral` for primary text.
- `accent` for titles, borders, active labels, and OS chrome details.
- `success` for active selection and status signals.
- `info` for secondary status and identity markers.
- `void` for CRT matte, inactive glass, and empty display space.

Avoid soft modern gradients inside app content. Gradients belong to CRT glass, monitor/cabinet visuals, or background artwork.

## Typography

Use monospaced typography as the default interaction language.

- Titles: uppercase, compact, high weight, wide tracking.
- Body: readable mono text with enough line height to survive scanlines and curvature.
- Pixel/display text: only for icons, large symbols, or decorative OS moments.

Do not shrink body text to create density. If content does not fit, improve layout or split panes rather than reducing legibility.

## Layout

The default source surface is `1600x900`, but profiles may use `16:9`, `4:3`, `2:1`, or custom dimensions. Layout should be authored in source coordinates and then scaled by the runtime geometry.

- Keep interactive controls inside safe margins so curvature does not hide them.
- Use window/taskbar/icon primitives rather than ad-hoc absolutely positioned DOM branches.
- Desktop icons should snap to a predictable grid while still allowing OS-like repositioning.
- Windows should preserve their source bounds across CRT ON and CRT OFF.
- Folder, text, browser-like, and game-like app windows should share chrome and taskbar rules.

Changing aspect ratio must not vertically squash text. It should change the source surface geometry and trigger a redraw/reflow.

## Elevation & Depth

Depth comes from hard shadows, doubled borders, inset title bars, CRT bloom, and glass/cabinet layers.

- Window chrome uses square edges, hard offsets, and visible resize affordances.
- Active windows get stronger borders and taskbar highlights.
- CRT bloom should enhance bright pixels without making body text fuzzy.
- Cabinet/monitor visuals are optional presentation layers and must not move app hit geometry.

## Shapes

Inside the app UI, prefer square and rectangular shapes. Rounded shapes are reserved for the display surface, CRT glass, monitor aperture, and a few icon silhouettes.

- App windows: square corners.
- Buttons: square, bordered, and high contrast.
- CRT aperture: curved by shader/display geometry, not by per-component border radius.
- Cursor: use old desktop-style pointers or CRT-specific sprite cursors when the shader is active.

## Components

Canonical public components/primitives include:

- `CrtDesktop`
- `CrtIcon`
- `CrtWindow`
- `CrtTitlebar`
- `CrtPanel`
- `CrtButton`
- `CrtText`
- `CrtTextInput`
- `CrtMenu`
- `CrtTaskbar`
- `CrtFrame`
- `CrtList`
- `CrtImage`
- `CrtCanvasSlot`

Every interactive component needs a serializable action descriptor. A component is not complete until DOM/debug rendering, CRT/canvas rendering, hit/action mapping, and verification coverage exist.

## Do's and Don'ts

Do:

- Author UI once through React source patterns that the CRT compiler can analyze.
- Add explicit diagnostics for unsupported tags, classes, events, or dynamic layout patterns.
- Keep CRT Tweaks outside the CRT screen and limited to CRT/profile tuning.
- Verify both CRT ON and CRT OFF whenever changing app behavior.
- Keep documentation public-facing and reusable for downstream projects.

Don't:

- Add a separate CRT-only implementation for an app surface.
- Hide unsupported constructs behind silent defaults.
- Put app state or business logic inside shader, cabinet, or source-canvas adapter code.
- Use continuous DOM screenshot capture as the normal CRT runtime.
- Let CRT effects make text unreadable or make hit targets diverge from visible controls.
