import { useEffect, useRef } from 'react';
import { sourcePointToViewport, viewportToSourcePoint } from '../display/crt/warpMath.js';
import { collectHitDescriptors, descriptorCenter, findDescriptor, hitTestDescriptor } from './hitRegistry.js';
import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, useOsStore } from '../state/osStore.js';
import { getCrtRuntimeGeometry } from '../display/crt/profile/crtProfileStore.js';

const DRAG_MIN_W = 320;
const DRAG_MIN_H = 220;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isButtonLike(target) {
  return target?.kind === 'button' || target?.element?.matches?.('button,[role="button"]');
}

function sourcePointToDirectViewport(screenRect, point, config) {
  return {
    x: screenRect.left + (point.x / config.stageWidth) * screenRect.width,
    y: screenRect.top + (point.y / config.stageHeight) * screenRect.height,
    uv: { x: point.x / config.stageWidth, y: point.y / config.stageHeight },
  };
}

function directViewportToSourcePoint(screenRect, clientX, clientY, config) {
  const x = ((clientX - screenRect.left) / screenRect.width) * config.stageWidth;
  const y = ((clientY - screenRect.top) / screenRect.height) * config.stageHeight;
  return {
    x,
    y,
    uv: { x: x / config.stageWidth, y: y / config.stageHeight },
    outputUv: { x: x / config.stageWidth, y: y / config.stageHeight },
    inside: x >= 0 && x <= config.stageWidth && y >= 0 && y <= config.stageHeight,
  };
}

export function SourceInputLayer({ screenRef, sourceRef, enabled, alertOpen = false, warped = true, runtime }) {
  const geometry = runtime || getCrtRuntimeGeometry();
  const crtConfig = geometry.crtConfig;
  const dragRef = useRef(null);
  const lastClickRef = useRef({ id: null, at: 0 });
  const lastHoverRef = useRef(null);

  useEffect(() => {
    const debugApi = {
      collectControls: () => collectHitDescriptors(sourceRef.current, { alertOpen }).map(({ element, ...descriptor }) => ({
        ...descriptor,
        testId: element?.dataset?.testid || null,
      })),
      findControl: (id) => {
        const descriptor = findDescriptor(sourceRef.current, id, { alertOpen });
        if (!descriptor) return null;
        const { element, ...rest } = descriptor;
        return { ...rest, testId: element?.dataset?.testid || null };
      },
      sourceToClient: (x, y) => {
        const rect = screenRef.current?.getBoundingClientRect();
        if (!rect) return null;
        return warped
          ? sourcePointToViewport(rect, { x, y }, crtConfig)
          : sourcePointToDirectViewport(rect, { x, y }, crtConfig);
      },
      centerToClient: (id) => {
        const descriptor = findDescriptor(sourceRef.current, id, { alertOpen });
        const rect = screenRef.current?.getBoundingClientRect();
        if (!descriptor || !rect) return null;
        const center = descriptorCenter(descriptor);
        return warped ? sourcePointToViewport(rect, center, crtConfig) : sourcePointToDirectViewport(rect, center, crtConfig);
      },
    };
    window.__sourceInputDebug = debugApi;
    return () => {
      if (window.__sourceInputDebug === debugApi) delete window.__sourceInputDebug;
    };
  }, [screenRef, sourceRef, alertOpen, warped, crtConfig.stageWidth, crtConfig.stageHeight, crtConfig.curvature, crtConfig.frameSize, crtConfig.matteX, crtConfig.matteY]);

  if (!enabled) return null;

  const setPointer = useOsStore.getState().setSourcePointer;
  const setHoverTarget = useOsStore.getState().setHoverTarget;
  const focusWindow = useOsStore.getState().focusWindow;
  const updateWindow = useOsStore.getState().updateWindow;
  const openWindow = useOsStore.getState().openWindow;
  const selectDesktopIcon = useOsStore.getState().selectDesktopIcon;
  const updateDesktopIcon = useOsStore.getState().updateDesktopIcon;

  const sourceFromEvent = (event) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return warped
      ? viewportToSourcePoint(rect, event.clientX, event.clientY, crtConfig)
      : directViewportToSourcePoint(rect, event.clientX, event.clientY, crtConfig);
  };

  const updatePointer = (event, down = event.buttons > 0) => {
    const source = sourceFromEvent(event);
    if (!source) return null;
    if (window.__sourceInputDebug) window.__sourceInputDebug.lastPointerEventAt = performance.now();
    const target = source.inside ? hitTestDescriptor(sourceRef.current, source, { alertOpen }) : null;
    setPointer({
      x: source.x,
      y: source.y,
      outputX: event.clientX,
      outputY: event.clientY,
      visible: source.inside,
      down,
      targetId: target?.id || null,
    });
    if (target?.id !== lastHoverRef.current) {
      lastHoverRef.current = target?.id || null;
      setHoverTarget(lastHoverRef.current);
    }
    return { source, target };
  };

  const beginDrag = (event, target, source) => {
    const state = useOsStore.getState();
    if (target.kind === 'desktop-icon') {
      const icon = state.desktopIcons[target.appId];
      if (!icon) return false;
      state.selectDesktopIcon(target.appId);
      dragRef.current = { mode: 'icon', pointerId: event.pointerId, iconId: target.appId, start: source, initial: { ...icon } };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return true;
    }
    const windowId = target.windowId;
    const win = state.windows[windowId];
    if (!win) return false;
    if (target.kind === 'button') return false;
    state.focusWindow(windowId);
    if (target.kind === 'titlebar' && !win.maximized) {
      dragRef.current = { mode: 'move', pointerId: event.pointerId, windowId, start: source, initial: { ...win } };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return true;
    }
    if (target.kind === 'resize' && !win.maximized) {
      dragRef.current = { mode: 'resize', pointerId: event.pointerId, windowId, start: source, initial: { ...win } };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return true;
    }
    return false;
  };

  const updateDrag = (source) => {
    const drag = dragRef.current;
    if (!drag) return;
    const scaleX = crtConfig.stageWidth / CRT_STAGE_WIDTH;
    const scaleY = crtConfig.stageHeight / CRT_STAGE_HEIGHT;
    const dx = (source.x - drag.start.x) / scaleX;
    const dy = (source.y - drag.start.y) / scaleY;
    if (drag.mode === 'move') {
      updateWindow(drag.windowId, {
        x: clamp(drag.initial.x + dx, 0, CRT_STAGE_WIDTH - drag.initial.w),
        y: clamp(drag.initial.y + dy, 0, CRT_STAGE_HEIGHT - drag.initial.h),
      });
    } else if (drag.mode === 'resize') {
      const nextW = clamp(drag.initial.w + dx, DRAG_MIN_W, CRT_STAGE_WIDTH - drag.initial.x);
      const nextH = clamp(drag.initial.h + dy, DRAG_MIN_H, CRT_STAGE_HEIGHT - drag.initial.y);
      updateWindow(drag.windowId, { w: nextW, h: nextH });
    } else if (drag.mode === 'icon') {
      updateDesktopIcon(drag.iconId, {
        x: drag.initial.x + dx,
        y: drag.initial.y + dy,
      });
    }
  };

  const activate = (target) => {
    if (!target || target.disabled) return;
    if (target.kind === 'desktop-icon') {
      selectDesktopIcon(target.appId);
      const now = performance.now();
      if (lastClickRef.current.id === target.id && now - lastClickRef.current.at < 430) {
        openWindow(target.appId);
        lastClickRef.current = { id: null, at: 0 };
      } else {
        lastClickRef.current = { id: target.id, at: now };
      }
      return;
    }
    if (target.windowId && (target.kind === 'window' || target.kind === 'titlebar')) {
      focusWindow(target.windowId);
      return;
    }
    if (isButtonLike(target)) {
      const state = useOsStore.getState();
      if (target.id === 'start-button') {
        state.setStartOpen(!state.startOpen);
      } else if (target.id === 'menu-crt-toggle') {
        state.toggleCrt();
        state.setStartOpen(false);
      } else if (target.id === 'menu-fullscreen') {
        state.toggleFullscreen();
        state.setStartOpen(false);
      } else if (target.id?.startsWith('task-')) {
        state.toggleWindow(target.id.replace('task-', ''));
      } else if (target.id?.startsWith('minimize-')) {
        state.minimizeWindow(target.id.replace('minimize-', ''));
      } else if (target.id?.startsWith('maximize-')) {
        state.maximizeWindow(target.id.replace('maximize-', ''));
      } else if (target.id?.startsWith('close-')) {
        state.closeWindow(target.id.replace('close-', ''));
      } else if (target.id?.startsWith('choice-')) {
        state.setPickedChoice(Number(target.id.replace('choice-', '')));
      } else if (target.element) {
        target.element.click();
      }
    }
  };

  const onPointerMove = (event) => {
    event.preventDefault();
    const result = updatePointer(event);
    if (result?.source && dragRef.current) updateDrag(result.source);
  };

  const onPointerDown = (event) => {
    event.preventDefault();
    const result = updatePointer(event, true);
    if (!result?.source) return;
    if (result.target) {
      if (!beginDrag(event, result.target, result.source)) {
        dragRef.current = { mode: 'press', pointerId: event.pointerId, targetId: result.target.id, target: result.target };
      }
    }
  };

  const onPointerUp = (event) => {
    event.preventDefault();
    const result = updatePointer(event, false);
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === 'icon' && result?.target?.id === `desktop-icon-${drag.iconId}` && result?.source) {
      const dx = result.source.x - drag.start.x;
      const dy = result.source.y - drag.start.y;
      if (Math.hypot(dx, dy) < 6) activate(result.target);
    }
    if (drag?.mode === 'press' && result?.target?.id === drag.targetId) activate(result.target);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const onPointerLeave = () => {
    setPointer({ visible: false, down: false, targetId: null });
    lastHoverRef.current = null;
    setHoverTarget(null);
  };

  const onPointerCancel = (event) => {
    dragRef.current = null;
    updatePointer(event, false);
  };

  return (
    <div
      className="source-input-layer"
      data-testid="source-input-layer"
      aria-hidden="true"
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      style={{ cursor: warped && geometry.profile?.cursor?.hideNativeInsideScreen ? 'none' : 'auto' }}
    />
  );
}
