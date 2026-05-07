import { useRef } from 'react';
import { useOsStore } from '../../state/osStore.js';
import { stageDeltaToCanonical } from '../../ui/layout/sourceStageTransform.js';

function isDragHandle(node) {
  return node.type === 'CrtTitlebar' || node.kind === 'resize' || node.type === 'CrtIcon';
}

export function useDomPrimitiveInteraction(geometry) {
  const dragRef = useRef(null);
  const updateWindow = useOsStore((state) => state.updateWindow);
  const updateDesktopIcon = useOsStore((state) => state.updateDesktopIcon);
  const moveVfsItem = useOsStore((state) => state.moveVfsItem);
  const focusWindow = useOsStore((state) => state.focusWindow);
  const selectDesktopIcon = useOsStore((state) => state.selectDesktopIcon);
  const showContextMenu = useOsStore((state) => state.showContextMenu);

  const toStageDelta = (event, drag) => {
    const scale = geometry?.scale || 1;
    return stageDeltaToCanonical({
      dx: (event.clientX - drag.startX) / scale,
      dy: (event.clientY - drag.startY) / scale,
    }, geometry);
  };

  return {
    selectIcon(node) {
      selectDesktopIcon(node.iconId || node.action?.payload?.iconId);
    },
    focusWindow(node) {
      focusWindow(node.windowId || node.action?.payload?.windowId);
    },
    showContextMenu(event, node) {
      event.preventDefault();
      event.stopPropagation();
      const targetItemId = node.kind === 'folder-drop' ? null : (node.fileId || node.folderId || null);
      const parentId = node.kind === 'folder-drop' ? node.folderId : (node.parentFolderId || null);
      showContextMenu(node.bounds.x + 12, node.bounds.y + 12, parentId, targetItemId);
    },
    showDesktopContextMenu(event) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      const scale = geometry?.scale || 1;
      showContextMenu((event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale);
    },
    beginDrag(event, node) {
      if (!isDragHandle(node)) return false;
      const state = useOsStore.getState();
      if (node.type === 'CrtIcon') {
        const iconId = node.iconId || node.action?.payload?.iconId;
        const icon = state.desktopIcons?.[iconId];
        const itemId = node.fileId || node.folderId || iconId;
        const item = state.vfs?.items?.[itemId];
        if (!icon && !item) return false;
        if (icon) selectDesktopIcon(iconId);
        dragRef.current = {
          mode: icon ? 'icon' : 'vfs-icon',
          id: icon ? iconId : itemId,
          fileId: icon?.fileId || (item?.type === 'text' ? itemId : undefined),
          folderId: icon?.folderId || (item?.type === 'folder' ? itemId : undefined),
          parentFolderId: node.parentFolderId || item?.parentId || null,
          startX: event.clientX,
          startY: event.clientY,
          initial: icon ? { ...icon } : { x: node.bounds.x, y: node.bounds.y },
          moved: false,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return true;
      }
      const windowId = node.windowId || node.action?.payload?.windowId;
      const win = state.windows?.[windowId];
      if (!win) return false;
      focusWindow(windowId);
      if (node.type === 'CrtTitlebar' && !win.maximized) {
        dragRef.current = { mode: 'window', id: windowId, startX: event.clientX, startY: event.clientY, initial: { ...win }, moved: false };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return true;
      }
      if (node.kind === 'resize' && !win.maximized) {
        dragRef.current = { mode: 'resize', id: windowId, startX: event.clientX, startY: event.clientY, initial: { ...win }, moved: false };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return true;
      }
      return false;
    },
    moveDrag(event) {
      const drag = dragRef.current;
      if (!drag) return;
      const { dx, dy } = toStageDelta(event, drag);
      drag.moved = drag.moved || Math.hypot(dx, dy) > 3;
      if (drag.mode === 'window') updateWindow(drag.id, { x: drag.initial.x + dx, y: drag.initial.y + dy });
      if (drag.mode === 'resize') updateWindow(drag.id, { w: Math.max(320, drag.initial.w + dx), h: Math.max(220, drag.initial.h + dy) });
      if (drag.mode === 'icon') updateDesktopIcon(drag.id, { x: drag.initial.x + dx, y: drag.initial.y + dy });
    },
    endDrag(event) {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag) return { moved: false };
      if (drag.mode === 'icon' || drag.mode === 'vfs-icon') {
        const { dx, dy } = toStageDelta(event, drag);
        const next = { x: drag.initial.x + dx, y: drag.initial.y + dy };
        const pointer = { x: next.x + 48, y: next.y + 43 };
        const movedItemId = drag.fileId || drag.folderId;
        const dropFolder = Object.values(useOsStore.getState().desktopIcons || {}).find((icon) => (
          icon.kind === 'folder'
          && icon.folderId
          && icon.id !== drag.id
          && pointer.x >= icon.x
          && pointer.x <= icon.x + 96
          && pointer.y >= icon.y
          && pointer.y <= icon.y + 86
        ));
        if (movedItemId && dropFolder?.folderId && dropFolder.folderId !== movedItemId) {
          moveVfsItem(movedItemId, dropFolder.folderId);
        } else if (drag.mode === 'vfs-icon' && drag.moved && dropFolder?.folderId !== drag.parentFolderId) {
          moveVfsItem(movedItemId, null, next.x, next.y);
        } else if (drag.mode === 'icon') {
          updateDesktopIcon(drag.id, { x: next.x, y: next.y, snapToGrid: true });
        }
      }
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      return { moved: drag.moved };
    },
  };
}
