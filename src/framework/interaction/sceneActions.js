export function focusSceneInputElement(descriptor, { select = false } = {}) {
  const element = descriptor?.element;
  element?.focus?.();
  if (select) element?.select?.();
}

export function dispatchSceneAction(action, storeApi, descriptor = null) {
  if (!action?.actionId || !storeApi) return false;
  if (typeof window !== 'undefined') {
    window.__CRT_ACTION_LOG = window.__CRT_ACTION_LOG || [];
    window.__CRT_ACTION_LOG.push({
      actionId: action.actionId,
      descriptorId: descriptor?.id || null,
      at: performance.now?.() ?? Date.now(),
    });
  }
  const state = storeApi.getState ? storeApi.getState() : storeApi;
  const payload = action.payload || {};
  switch (action.actionId) {
    case 'start.toggle':
      state.setStartOpen?.(!state.startOpen);
      return true;
    case 'crt.toggle':
      state.toggleCrt?.();
      state.setStartOpen?.(false);
      return true;
    case 'fullscreen.toggle':
      state.toggleFullscreen?.();
      state.setStartOpen?.(false);
      return true;
    case 'window.toggle':
      state.toggleWindow?.(payload.windowId);
      return true;
    case 'window.focus':
    case 'window.drag':
    case 'window.resize':
      state.focusWindow?.(payload.windowId);
      return true;
    case 'window.minimize':
      state.minimizeWindow?.(payload.windowId);
      return true;
    case 'window.maximize':
      state.maximizeWindow?.(payload.windowId);
      return true;
    case 'window.close':
      state.closeWindow?.(payload.windowId);
      return true;
    case 'choice.pick':
      state.setPickedChoice?.(Number(payload.index));
      return true;
    case 'hover.set':
      state.setHoverTarget?.(payload.targetId);
      return true;
    case 'hover.clear':
      if (!payload.targetId || state.hoverTargetId === payload.targetId) state.setHoverTarget?.(null);
      return true;
    case 'vfs.createText':
      state.createTextFile?.(state.contextMenu?.parentId ?? payload.parentId, state.contextMenu?.x, state.contextMenu?.y);
      return true;
    case 'vfs.createFolder':
      state.createFolder?.(state.contextMenu?.parentId ?? payload.parentId, state.contextMenu?.x, state.contextMenu?.y);
      return true;
    case 'vfs.delete':
      state.deleteVfsItem?.(payload.itemId || state.contextMenu?.targetId);
      return true;
    case 'context.cancel':
      state.hideContextMenu?.();
      return true;
    case 'file.open':
      state.openTextFile?.(payload.fileId);
      return true;
    case 'folder.open':
      state.openFolder?.(payload.folderId);
      return true;
    case 'desktopIcon.select':
      state.selectDesktopIcon?.(payload.iconId);
      return true;
    case 'desktopIcon.activate': {
      if (payload.fileId) state.openTextFile?.(payload.fileId);
      else if (payload.folderId) state.openFolder?.(payload.folderId);
      else if (payload.appId) state.openWindow?.(payload.appId);
      return true;
    }
    case 'internet.focusAddress':
      focusSceneInputElement(descriptor, { select: true });
      return true;
    case 'internet.input':
      state.updateInternetDraft?.(payload.value ?? '');
      return true;
    case 'internet.search':
      state.searchInternet?.(state.windows?.internet?.draft || state.windows?.internet?.searchQuery || '');
      return true;
    case 'internet.load':
      state.updateInternetUrl?.(state.windows?.internet?.draft || state.windows?.internet?.url || 'https://example.com');
      return true;
    case 'notepad.focus':
      focusSceneInputElement(descriptor);
      return true;
    case 'notepad.change':
      state.saveTextFile?.(payload.fileId, payload.value ?? '');
      return true;
    case 'chatgpt.focus':
      focusSceneInputElement(descriptor);
      return true;
    case 'chatgpt.input':
      state.updateChatGptDraft?.(payload.value ?? '');
      return true;
    case 'chatgpt.submit':
      state.submitChatGptPrompt?.();
      return true;
    case 'notepad.save':
      state.saveTextFile?.(payload.fileId, payload.value ?? state.vfs?.items?.[payload.fileId]?.content ?? '');
      return true;
    case 'notepad.export': {
      const file = state.vfs?.items?.[payload.fileId];
      if (!file || typeof document === 'undefined') return true;
      const blob = new Blob([file.content || ''], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.name?.endsWith?.('.txt') ? file.name : `${file.name || 'note'}.txt`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      return true;
    }
    case 'folder.drop':
      return true;
    case 'doom.start':
      window.__REACT_RETRO_CRT_DOOM_START?.();
      return true;
    case 'dialog.close':
    case 'dialog.cancel':
    case 'dialog.confirm':
      descriptor?.element?.click?.();
      return true;
    case 'noop':
      return true;
    default:
      return false;
  }
}

export function dispatchSceneTargetActivation(descriptor, storeApi, clickContext = {}) {
  if (!descriptor || descriptor.disabled) return { handled: false };

  if (descriptor.kind === 'desktop-icon') {
    const state = storeApi.getState ? storeApi.getState() : storeApi;
    const payload = descriptor.action?.payload || {};
    const iconId = payload.iconId || descriptor.iconId || descriptor.appId || descriptor.fileId || descriptor.folderId;
    state.selectDesktopIcon?.(iconId);

    const now = clickContext.now ?? performance.now?.() ?? Date.now();
    const lastClick = clickContext.lastClick || { id: null, at: 0 };
    const threshold = clickContext.doubleClickMs ?? 430;
    if (lastClick.id === descriptor.id && now - lastClick.at < threshold) {
      dispatchSceneAction(descriptor.action, storeApi, descriptor);
      return { handled: true, lastClick: { id: null, at: 0 } };
    }
    return { handled: true, lastClick: { id: descriptor.id, at: now } };
  }

  if (descriptor.action) {
    return { handled: dispatchSceneAction(descriptor.action, storeApi, descriptor) };
  }

  return { handled: false };
}

