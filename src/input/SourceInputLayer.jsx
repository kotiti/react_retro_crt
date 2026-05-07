import { useEffect, useRef } from 'react';
import { sourcePointToViewport, viewportToSourcePoint } from '../display/crt/warpMath.js';
import { collectHitDescriptors, descriptorCenter, findDescriptor, hitTestDescriptor } from './hitRegistry.js';
import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, useOsStore } from '../state/osStore.js';
import { getCrtRuntimeGeometry } from '../display/crt/profile/crtProfileStore.js';
import { stageDeltaToCanonical } from '../ui/layout/sourceStageTransform.js';
import { dispatchSceneTargetActivation, focusSceneInputElement } from '../framework/interaction/sceneActions.js';

const DRAG_MIN_W = 320;
const DRAG_MIN_H = 220;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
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

export function SourceInputLayer({ screenRef, sourceRef, enabled, alertOpen = false, warped = true, runtime, scene }) {
  const geometry = runtime || getCrtRuntimeGeometry();
  const crtConfig = geometry.crtConfig;
  const dragRef = useRef(null);
  const focusedInputRef = useRef(null);
  const lastClickRef = useRef({ id: null, at: 0 });
  const lastHoverRef = useRef(null);

  useEffect(() => {
    const isCanvasPresentationVisible = () => {
      const canvas = sourceRef.current?.querySelector?.('[data-testid="game-source-canvas"]');
      if (!canvas) return false;
      return getComputedStyle(canvas).display !== 'none' && canvas.getBoundingClientRect().width > 0;
    };
    const debugApi = {
      collectControls: () => collectHitDescriptors(sourceRef.current, { alertOpen, scene }).map(({ element, ...descriptor }) => ({
        ...descriptor,
        testId: element?.dataset?.testid || null,
      })),
      findControl: (id) => {
        const descriptor = findDescriptor(sourceRef.current, id, { alertOpen, scene });
        if (!descriptor) return null;
        const { element, ...rest } = descriptor;
        return { ...rest, testId: element?.dataset?.testid || null };
      },
      sourceToClient: (x, y) => {
        const rect = screenRef.current?.getBoundingClientRect();
        if (!rect) return null;
        const useWarpedMapping = warped && isCanvasPresentationVisible();
        return useWarpedMapping
          ? sourcePointToViewport(rect, { x, y }, crtConfig)
          : sourcePointToDirectViewport(rect, { x, y }, crtConfig);
      },
      centerToClient: (id) => {
        const descriptor = findDescriptor(sourceRef.current, id, { alertOpen, scene });
        const rect = screenRef.current?.getBoundingClientRect();
        if (!descriptor || !rect) return null;
        const useWarpedMapping = warped && isCanvasPresentationVisible();
        if (!useWarpedMapping && descriptor.element?.getBoundingClientRect) {
          const elementRect = descriptor.element.getBoundingClientRect();
          return {
            x: elementRect.left + elementRect.width / 2,
            y: elementRect.top + elementRect.height / 2,
            uv: {
              x: (elementRect.left + elementRect.width / 2 - rect.left) / rect.width,
              y: (elementRect.top + elementRect.height / 2 - rect.top) / rect.height,
            },
          };
        }
        const center = descriptorCenter(descriptor);
        return useWarpedMapping ? sourcePointToViewport(rect, center, crtConfig) : sourcePointToDirectViewport(rect, center, crtConfig);
      },
    };
    window.__sourceInputDebug = debugApi;
    return () => {
      if (window.__sourceInputDebug === debugApi) delete window.__sourceInputDebug;
    };
  }, [screenRef, sourceRef, alertOpen, warped, scene, crtConfig.stageWidth, crtConfig.stageHeight, crtConfig.curvature, crtConfig.frameSize, crtConfig.matteX, crtConfig.matteY]);

  const setPointer = useOsStore.getState().setSourcePointer;
  const setHoverTarget = useOsStore.getState().setHoverTarget;
  const updateWindow = useOsStore.getState().updateWindow;
  const updateDesktopIcon = useOsStore.getState().updateDesktopIcon;
  const moveVfsItem = useOsStore.getState().moveVfsItem;
  const showContextMenu = useOsStore.getState().showContextMenu;

  useEffect(() => {
    if (!enabled) return undefined;
    const commitValue = (target, value) => {
      const changeAction = target?.changeAction || target?.action;
      if (changeAction) dispatchSceneTargetActivation({ ...target, action: { ...changeAction, payload: { ...(changeAction.payload || {}), value } } }, useOsStore);
    };
    const focusInputTarget = (target) => {
      if (!target) return null;
      const next = { ...target, currentValue: String(target.value || ''), selectAll: false };
      focusedInputRef.current = next;
      window.__REACT_RETRO_CRT_FOCUSED_INPUT = { id: target.id, fileId: target.fileId || null };
      focusSceneInputElement(target);
      return next;
    };
    const onKeyDown = (event) => {
      let target = focusedInputRef.current;
      if (!target) {
        const state = useOsStore.getState();
        if (state.activeId === 'chatgpt' && state.windows?.chatgpt?.open && !state.windows?.chatgpt?.minimized) {
          target = focusInputTarget(findDescriptor(sourceRef.current, 'chatgpt-input', { alertOpen, scene }));
        }
      }
      if (!target) return;
      if (event.key === 'Escape') {
        focusedInputRef.current = null;
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        focusedInputRef.current = { ...target, selectAll: true };
        focusSceneInputElement(target, { select: true });
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      let value = target.currentValue || '';
      const replaceAll = focusedInputRef.current?.selectAll;
      let handled = true;
      if (event.key === 'Backspace') {
        value = replaceAll ? '' : value.slice(0, -1);
      } else if (event.key === 'Delete') {
        value = replaceAll ? '' : value;
      } else if (event.key === 'Enter') {
        if (target.multiline) {
          value = replaceAll ? '\n' : `${value}\n`;
        } else if (target.submitAction) {
          event.preventDefault();
          focusedInputRef.current = { ...focusedInputRef.current, currentValue: value, selectAll: false };
          dispatchSceneTargetActivation({ ...target, action: target.submitAction }, useOsStore);
          return;
        } else {
          handled = false;
        }
      } else if (event.key?.length === 1) {
        value = replaceAll ? event.key : `${value}${event.key}`;
      } else {
        handled = false;
      }
      if (!handled) return;
      event.preventDefault();
      focusedInputRef.current = { ...focusedInputRef.current, currentValue: value, selectAll: false };
      if (event.key !== 'Enter' || target.multiline) commitValue(target, value);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled]);

  if (!enabled) return null;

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
    const target = source.inside ? hitTestDescriptor(sourceRef.current, source, { alertOpen, scene }) : null;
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
      const iconId = target.iconId || target.appId || target.fileId || target.folderId;
      const icon = state.desktopIcons[iconId];
      if (!icon) return false;
      state.selectDesktopIcon(iconId);
      dragRef.current = {
        mode: 'icon',
        pointerId: event.pointerId,
        iconId,
        fileId: icon.fileId,
        folderId: icon.folderId,
        iconKind: icon.kind,
        start: source,
        initial: { ...icon },
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return true;
    }
    if (target.kind === 'folder-item') {
      const itemId = target.fileId || target.folderId || target.iconId;
      const item = state.vfs?.items?.[itemId];
      if (!item) return false;
      dragRef.current = {
        mode: 'vfs-icon',
        pointerId: event.pointerId,
        itemId,
        fileId: item.type === 'text' ? itemId : undefined,
        folderId: item.type === 'folder' ? itemId : undefined,
        parentFolderId: target.parentFolderId || item.parentId || null,
        start: source,
        initial: { x: target.rect?.x || source.x - 48, y: target.rect?.y || source.y - 43 },
      };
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
    const { dx, dy } = stageDeltaToCanonical({
      dx: source.x - drag.start.x,
      dy: source.y - drag.start.y,
    }, geometry);
    const stageW = geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH;
    const stageH = geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT;
    const taskbarH = geometry.taskbarHeight || 46;
    if (drag.mode === 'move') {
      updateWindow(drag.windowId, {
        x: clamp(drag.initial.x + dx, 0, stageW - drag.initial.w),
        y: clamp(drag.initial.y + dy, 0, stageH - taskbarH - drag.initial.h),
      });
    } else if (drag.mode === 'resize') {
      const nextW = clamp(drag.initial.w + dx, DRAG_MIN_W, stageW - drag.initial.x);
      const nextH = clamp(drag.initial.h + dy, DRAG_MIN_H, stageH - taskbarH - drag.initial.y);
      updateWindow(drag.windowId, { w: nextW, h: nextH });
    } else if (drag.mode === 'icon') {
      updateDesktopIcon(drag.iconId, {
        x: drag.initial.x + dx,
        y: drag.initial.y + dy,
      });
    }
  };

  const focusInputTarget = (target) => {
    if (!target) return null;
    const next = { ...target, currentValue: String(target.value || ''), selectAll: !target.multiline };
    focusedInputRef.current = next;
    window.__REACT_RETRO_CRT_FOCUSED_INPUT = { id: target.id, fileId: target.fileId || null };
    focusSceneInputElement(target, { select: true });
    return next;
  };

  const activate = (target) => {
    if (!target || target.disabled) return;
    if (target.kind === 'input') {
      focusInputTarget(target);
    } else if (target.action?.actionId === 'chatgpt.focus') {
      focusInputTarget(findDescriptor(sourceRef.current, 'chatgpt-input', { alertOpen, scene }));
    } else {
      focusedInputRef.current = null;
      if (window.__REACT_RETRO_CRT_FOCUSED_INPUT) delete window.__REACT_RETRO_CRT_FOCUSED_INPUT;
    }
    const result = dispatchSceneTargetActivation(target, useOsStore, {
      lastClick: lastClickRef.current,
      now: performance.now(),
      doubleClickMs: 430,
    });
    if (result?.lastClick) lastClickRef.current = result.lastClick;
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
    if (event.button === 2) {
      const targetItemId = result.target?.kind === 'folder-drop'
        ? null
        : (result.target?.fileId || result.target?.folderId || null);
      const parentId = result.target?.kind === 'folder-drop'
        ? result.target.folderId
        : (result.target?.parentFolderId || null);
      showContextMenu(result.source.x, result.source.y, parentId, targetItemId);
      return;
    }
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
    if (drag?.mode === 'icon' && result?.source) {
      const { dx, dy } = stageDeltaToCanonical({ dx: result.source.x - drag.start.x, dy: result.source.y - drag.start.y }, geometry);
      const movedItemId = drag.fileId || drag.folderId;
      const dropFolderId = result.target?.kind === 'folder-drop' || result.target?.kind === 'desktop-icon'
        ? result.target?.folderId
        : null;
      if (movedItemId && dropFolderId && movedItemId !== dropFolderId) {
        moveVfsItem(movedItemId, dropFolderId);
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        return;
      }
      updateDesktopIcon(drag.iconId, { x: drag.initial.x + dx, y: drag.initial.y + dy, snapToGrid: true });
      if (result.target?.id === `desktop-icon-${drag.iconId}` && Math.hypot(result.source.x - drag.start.x, result.source.y - drag.start.y) < 6) activate(result.target);
    }
    if (drag?.mode === 'vfs-icon' && result?.source) {
      const moved = Math.hypot(result.source.x - drag.start.x, result.source.y - drag.start.y) >= 6;
      const dropFolderId = result.target?.kind === 'folder-drop' || result.target?.kind === 'desktop-icon'
        ? result.target?.folderId
        : null;
      if (moved) {
        if (dropFolderId && dropFolderId !== drag.itemId) {
          moveVfsItem(drag.itemId, dropFolderId);
        } else if (dropFolderId !== drag.parentFolderId) {
          moveVfsItem(drag.itemId, null, result.source.x - 48, result.source.y - 43);
        }
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        return;
      }
      if (result.target?.id === drag.targetId || result.target?.id === `folder-item-${drag.itemId}`) {
        activate(result.target);
      }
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
      onContextMenu={(event) => event.preventDefault()}
      style={{ cursor: warped && geometry.profile?.cursor?.hideNativeInsideScreen ? 'none' : 'auto' }}
    />
  );
}
