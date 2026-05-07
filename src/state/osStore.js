import { create } from 'zustand';

export const CRT_STAGE_WIDTH = 1600;
export const CRT_STAGE_HEIGHT = 900;
export const TASKBAR_HEIGHT = 46;
export const TITLEBAR_HEIGHT = 26;

const VFS_STORAGE_KEY = 'cli-ux.os-vfs.v1';
const ICON_STORAGE_KEY = 'cli-ux.desktop-icons.v1';
const CHATGPT_REPLY = 'fuck you';
const CHATGPT_THINKING_FRAMES = ['.', '..', '...', '. ..', '. .. ...', '. .. ... .', '. .. ... . ..', '. .. ... . .. ...'];
let chatGptTimers = [];
const initialChatGptState = { draft: '', lines: [], status: 'idle' };

const ICON_GRID = { originX: 48, originY: 58, cellW: 112, cellH: 104, w: 96, h: 86 };
export const DESKTOP_APP_IDS = ['internet', 'doom', 'chatgpt'];
export const ICONS = {
  internet: '/assets/icons/internet.svg',
  doom: '/assets/icons/doom.svg',
  chatgpt: '/assets/CHATGPT.png',
  text: '/assets/icons/text-file.svg',
  folder: '/assets/icons/folder.svg',
  window: '/assets/icons/window.svg',
};

const defaultWindows = {
  internet: { id: 'internet', title: 'INTERNET', kind: 'app', appType: 'internet', open: false, minimized: false, maximized: false, focused: false, x: 414, y: 110, w: 760, h: 540, restore: null, url: 'https://example.com', draft: 'https://example.com', searchQuery: '', viewMode: 'page' },
  doom: { id: 'doom', title: 'DOOM', kind: 'app', appType: 'doom', open: false, minimized: false, maximized: false, focused: false, x: 500, y: 92, w: 720, h: 560, restore: null },
  chatgpt: { id: 'chatgpt', title: 'ChatGPT - AI Assistant', kind: 'app', appType: 'chatgpt', open: false, minimized: false, maximized: false, focused: false, x: 330, y: 92, w: 860, h: 590, restore: null },
};

export const appCatalog = [
  { id: 'internet', label: 'INTERNET', icon: 'NET', iconSrc: ICONS.internet },
  { id: 'doom', label: 'DOOM', icon: 'DM', iconSrc: ICONS.doom },
  { id: 'chatgpt', label: 'ChatGPT', icon: 'AI', iconSrc: ICONS.chatgpt },
];

function gridPosition(column, row) {
  return { x: ICON_GRID.originX + column * ICON_GRID.cellW, y: ICON_GRID.originY + row * ICON_GRID.cellH };
}

function gridIcon(id, appId, label, icon, iconSrc, column, row) {
  return { id, appId, label, icon, iconSrc, kind: 'app', ...gridPosition(column, row), selected: false };
}

const defaultDesktopIcons = {
  internet: gridIcon('internet', 'internet', 'INTERNET', 'NET', ICONS.internet, 0, 0),
  doom: gridIcon('doom', 'doom', 'DOOM', 'DM', ICONS.doom, 0, 1),
  chatgpt: gridIcon('chatgpt', 'chatgpt', 'ChatGPT', 'AI', ICONS.chatgpt, 0, 2),
};

function snapDesktopPosition(x, y, icons = {}, currentId = null) {
  const maxCol = Math.max(0, Math.floor((CRT_STAGE_WIDTH - ICON_GRID.originX - ICON_GRID.w) / ICON_GRID.cellW));
  const maxRow = Math.max(0, Math.floor((CRT_STAGE_HEIGHT - TASKBAR_HEIGHT - ICON_GRID.originY - ICON_GRID.h) / ICON_GRID.cellH));
  const desiredCol = Math.max(0, Math.min(maxCol, Math.round((x - ICON_GRID.originX) / ICON_GRID.cellW)));
  const desiredRow = Math.max(0, Math.min(maxRow, Math.round((y - ICON_GRID.originY) / ICON_GRID.cellH)));
  const occupied = new Set(Object.values(icons)
    .filter((icon) => icon.id !== currentId)
    .map((icon) => `${Math.round((icon.x - ICON_GRID.originX) / ICON_GRID.cellW)},${Math.round((icon.y - ICON_GRID.originY) / ICON_GRID.cellH)}`));
  let best = { col: desiredCol, row: desiredRow, distance: Number.POSITIVE_INFINITY };
  for (let row = 0; row <= maxRow; row += 1) {
    for (let col = 0; col <= maxCol; col += 1) {
      if (occupied.has(`${col},${row}`)) continue;
      const distance = Math.abs(col - desiredCol) + Math.abs(row - desiredRow) * 1.4;
      if (distance < best.distance) best = { col, row, distance };
    }
  }
  return gridPosition(best.col, best.row);
}

function normalizeIcon(icon) {
  if (!icon || typeof icon !== 'object') return null;
  if (icon.kind === 'app') {
    if (icon.appId === 'luden') icon = { ...icon, id: 'internet', appId: 'internet', label: 'INTERNET' };
    if (!DESKTOP_APP_IDS.includes(icon.appId)) return null;
    const app = appCatalog.find((item) => item.id === icon.appId);
    return { ...icon, id: app.id, label: app.label, icon: app.icon, iconSrc: app.iconSrc, kind: 'app' };
  }
  if (icon.kind === 'text') return { ...icon, icon: 'TXT', iconSrc: ICONS.text };
  if (icon.kind === 'folder') return { ...icon, icon: 'DIR', iconSrc: ICONS.folder };
  return null;
}

function normalizeDesktopIcons(raw = {}) {
  const merged = { ...defaultDesktopIcons };
  Object.values(raw || {}).forEach((icon) => {
    const normalized = normalizeIcon(icon);
    if (normalized) merged[normalized.id] = normalized;
  });
  return Object.fromEntries(Object.values(merged).map((icon) => [icon.id, icon]));
}

const emptyVfs = { schemaVersion: 1, items: {} };

function readJson(key, defaultValue) {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const raw = window.localStorage?.getItem(key);
    if (!raw) return defaultValue;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : defaultValue;
  } catch { return defaultValue; }
}

function persistJson(key, value) {
  if (typeof window === 'undefined') return;
  try { window.localStorage?.setItem(key, JSON.stringify(value)); } catch {}
}

function readVfs() {
  const parsed = readJson(VFS_STORAGE_KEY, emptyVfs);
  return parsed?.schemaVersion === 1 && parsed.items ? parsed : emptyVfs;
}

function readIcons() {
  const parsed = readJson(ICON_STORAGE_KEY, {});
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function persistDesktopIcons(icons) { persistJson(ICON_STORAGE_KEY, icons); }
function persistVfs(vfs) { persistJson(VFS_STORAGE_KEY, vfs); }

function clearChatGptTimers() {
  chatGptTimers.forEach((timer) => window.clearTimeout?.(timer));
  chatGptTimers = [];
}

export function formatSystemClock(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function normalizeBrowserUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'https://example.com';
  if (/^[a-z][a-z\d+\-.]*:\/\//i.test(trimmed)) return trimmed;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) return `http://${trimmed}`;
  if (/^[\w-]+(\.[\w-]+)+([/:?#].*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function focusWindows(windows, id) {
  return Object.fromEntries(Object.entries(windows).map(([key, win]) => [key, { ...win, focused: key === id }]));
}

function safeBoundsFor(win) {
  return { x: 16, y: 16, w: CRT_STAGE_WIDTH - 32, h: CRT_STAGE_HEIGHT - TASKBAR_HEIGHT - 32, restore: { x: win.x, y: win.y, w: win.w, h: win.h } };
}

function nextId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function fileWindow(file) {
  return { id: `notepad-${file.id}`, title: `${file.name} - Notepad`, kind: 'document', appType: 'notepad', fileId: file.id, open: true, minimized: false, maximized: false, focused: true, x: 370, y: 150, w: 640, h: 460, restore: null };
}

function folderWindow(folder) {
  return { id: `folder-${folder.id}`, title: folder.name, kind: 'folder', appType: 'folder', folderId: folder.id, open: true, minimized: false, maximized: false, focused: true, x: 310, y: 130, w: 620, h: 440, restore: null };
}

const initialVfs = readVfs();
const initialIcons = normalizeDesktopIcons(readIcons());

export const useOsStore = create((set, get) => ({
  crtEnabled: true,
  startOpen: false,
  activeId: null,
  gameTime: formatSystemClock(),
  windows: defaultWindows,
  desktopIcons: initialIcons,
  chatgpt: initialChatGptState,
  vfs: initialVfs,
  contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null },
  pickedChoice: 0,
  sourcePointer: { x: 0, y: 0, outputX: 0, outputY: 0, visible: false, down: false, targetId: null },
  hoverTargetId: null,
  updateChatGptDraft: (draft) => set((s) => ({ chatgpt: { ...s.chatgpt, draft } })),
  submitChatGptPrompt: () => {
    if (typeof window === 'undefined') return;
    const draft = String(get().chatgpt?.draft || '').trim();
    if (!draft) return;
    clearChatGptTimers();
    const baseLines = Array.isArray(get().chatgpt?.lines) ? get().chatgpt.lines : [];
    set((s) => ({
      chatgpt: {
        ...s.chatgpt,
        draft: '',
        status: 'thinking',
        lines: [...baseLines, { role: 'you', text: draft }, { role: 'chatgpt', text: CHATGPT_THINKING_FRAMES[0], thinking: true }],
      },
    }));
    CHATGPT_THINKING_FRAMES.slice(1).forEach((frame, index) => {
      chatGptTimers.push(window.setTimeout(() => {
        set((s) => ({
          chatgpt: {
            ...s.chatgpt,
            status: 'thinking',
            lines: (s.chatgpt.lines || []).map((line, lineIndex, lines) => (lineIndex === lines.length - 1 ? { role: 'chatgpt', text: frame, thinking: true } : line)),
          },
        }));
      }, (index + 1) * 170));
    });
    const streamStart = CHATGPT_THINKING_FRAMES.length * 170 + 160;
    [...CHATGPT_REPLY].forEach((_, index) => {
      chatGptTimers.push(window.setTimeout(() => {
        set((s) => ({
          chatgpt: {
            ...s.chatgpt,
            status: index === CHATGPT_REPLY.length - 1 ? 'idle' : 'streaming',
            lines: (s.chatgpt.lines || []).map((line, lineIndex, lines) => (lineIndex === lines.length - 1 ? { role: 'chatgpt', text: CHATGPT_REPLY.slice(0, index + 1), thinking: false } : line)),
          },
        }));
      }, streamStart + index * 95));
    });
  },
  toggleCrt: () => set((s) => ({ crtEnabled: !s.crtEnabled })),
  setStartOpen: (value) => set({ startOpen: value }),
  tickClock: () => set({ gameTime: formatSystemClock() }),
  setPickedChoice: (pickedChoice) => set({ pickedChoice }),
  setSourcePointer: (patch) => set((s) => ({ sourcePointer: { ...s.sourcePointer, ...patch } })),
  setHoverTarget: (id) => set({ hoverTargetId: id }),
  hideContextMenu: () => set({ contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null } }),
  showContextMenu: (x, y, parentId = null, targetId = null) => set({ contextMenu: { open: true, x, y, parentId, targetId }, startOpen: false }),
  selectDesktopIcon: (id) => set((s) => ({
    desktopIcons: Object.fromEntries(Object.entries(s.desktopIcons).map(([key, icon]) => [key, { ...icon, selected: key === id }]))
  })),
  updateDesktopIcon: (id, patch) => set((s) => {
    const icon = s.desktopIcons[id];
    if (!icon) return s;
    const rawX = patch.x == null ? icon.x : patch.x;
    const rawY = patch.y == null ? icon.y : patch.y;
    const clampedX = Math.max(8, Math.min(CRT_STAGE_WIDTH - 112, rawX));
    const clampedY = Math.max(8, Math.min(CRT_STAGE_HEIGHT - TASKBAR_HEIGHT - 104, rawY));
    const snapped = patch.snapToGrid ? snapDesktopPosition(clampedX, clampedY, s.desktopIcons, id) : { x: clampedX, y: clampedY };
    const { snapToGrid, ...rest } = patch;
    const desktopIcons = { ...s.desktopIcons, [id]: { ...icon, ...rest, x: snapped.x, y: snapped.y } };
    persistDesktopIcons(desktopIcons);
    return { desktopIcons };
  }),
  focusWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return { activeId: id, startOpen: false, contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null }, windows: { ...focusWindows(s.windows, id), [id]: { ...win, open: true, minimized: false, focused: true } } };
  }),
  openWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return {
      activeId: id,
      startOpen: false,
      contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null },
      desktopIcons: Object.fromEntries(Object.entries(s.desktopIcons).map(([key, icon]) => [key, { ...icon, selected: key === id }])),
      windows: { ...focusWindows(s.windows, id), [id]: { ...win, open: true, minimized: false, focused: true } },
    };
  }),
  toggleWindow: (id) => {
    const win = get().windows[id];
    if (!win) return;
    if (!win.open) { get().openWindow(id); return; }
    if (win.minimized || get().activeId !== id) { get().focusWindow(id); return; }
    get().minimizeWindow(id);
  },
  minimizeWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return { activeId: s.activeId === id ? null : s.activeId, windows: { ...s.windows, [id]: { ...win, minimized: true, focused: false } } };
  }),
  maximizeWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    if (win.maximized) {
      const restore = win.restore || defaultWindows[id] || win;
      return { activeId: id, windows: { ...focusWindows(s.windows, id), [id]: { ...win, ...restore, maximized: false, minimized: false, focused: true, restore: null } } };
    }
    return { activeId: id, windows: { ...focusWindows(s.windows, id), [id]: { ...win, ...safeBoundsFor(win), maximized: true, minimized: false, focused: true } } };
  }),
  restoreWindow: (id) => { const win = get().windows[id]; if (!win) return; if (win.maximized) get().maximizeWindow(id); else get().focusWindow(id); },
  closeWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return { activeId: s.activeId === id ? null : s.activeId, windows: { ...s.windows, [id]: { ...win, open: false, minimized: false, maximized: false, focused: false, restore: null } } };
  }),
  updateWindow: (id, patch) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return { windows: { ...s.windows, [id]: { ...win, ...patch } } };
  }),
  updateInternetDraft: (draft) => set((s) => ({
    windows: { ...s.windows, internet: { ...s.windows.internet, draft: String(draft || '') } },
  })),
  updateInternetUrl: (url) => set((s) => {
    const normalized = normalizeBrowserUrl(url);
    if (!normalized) {
      const query = String(url || '').trim();
      return { windows: { ...s.windows, internet: { ...s.windows.internet, draft: query, searchQuery: query, viewMode: 'search' } } };
    }
    return { windows: { ...s.windows, internet: { ...s.windows.internet, url: normalized, draft: normalized, viewMode: 'page', searchQuery: '' } } };
  }),
  searchInternet: (query) => set((s) => ({
    windows: {
      ...s.windows,
      internet: {
        ...s.windows.internet,
        draft: String(query || '').trim(),
        searchQuery: String(query || '').trim(),
        viewMode: 'search',
      },
    },
  })),
  createTextFile: (parentId = null, x = 64, y = 64) => set((s) => {
    const id = nextId('txt');
    const name = `New Text ${Object.values(s.vfs.items).filter((item) => item.type === 'text').length + 1}.txt`;
    const item = { id, type: 'text', name, parentId, content: '', updatedAt: Date.now() };
    const vfs = { ...s.vfs, items: { ...s.vfs.items, [id]: item } };
    const pos = snapDesktopPosition(x, y, s.desktopIcons, id);
    const desktopIcons = parentId ? s.desktopIcons : { ...s.desktopIcons, [id]: { id, kind: 'text', fileId: id, label: name, icon: 'TXT', iconSrc: ICONS.text, x: pos.x, y: pos.y, selected: false } };
    persistVfs(vfs); persistDesktopIcons(desktopIcons);
    return { vfs, desktopIcons, contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null } };
  }),
  createFolder: (parentId = null, x = 64, y = 64) => set((s) => {
    const id = nextId('folder');
    const name = `New Folder ${Object.values(s.vfs.items).filter((item) => item.type === 'folder').length + 1}`;
    const item = { id, type: 'folder', name, parentId, updatedAt: Date.now() };
    const vfs = { ...s.vfs, items: { ...s.vfs.items, [id]: item } };
    const pos = snapDesktopPosition(x, y, s.desktopIcons, id);
    const desktopIcons = parentId ? s.desktopIcons : { ...s.desktopIcons, [id]: { id, kind: 'folder', folderId: id, label: name, icon: 'DIR', iconSrc: ICONS.folder, x: pos.x, y: pos.y, selected: false } };
    persistVfs(vfs); persistDesktopIcons(desktopIcons);
    return { vfs, desktopIcons, contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null } };
  }),
  deleteVfsItem: (itemId) => set((s) => {
    const root = s.vfs.items[itemId];
    if (!root) return { contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null } };
    const ids = new Set([itemId]);
    let changed = true;
    while (changed) {
      changed = false;
      Object.values(s.vfs.items).forEach((item) => {
        if (!ids.has(item.id) && ids.has(item.parentId)) {
          ids.add(item.id);
          changed = true;
        }
      });
    }
    const items = { ...s.vfs.items };
    ids.forEach((id) => { delete items[id]; });
    const vfs = { ...s.vfs, items };
    const desktopIcons = { ...s.desktopIcons };
    ids.forEach((id) => { delete desktopIcons[id]; });
    const windows = Object.fromEntries(Object.entries(s.windows).map(([id, win]) => {
      const ownsDeletedItem = ids.has(win.fileId) || ids.has(win.folderId);
      return [id, ownsDeletedItem ? { ...win, open: false, minimized: false, focused: false, maximized: false } : win];
    }));
    const activeId = windows[s.activeId]?.open ? s.activeId : null;
    persistVfs(vfs); persistDesktopIcons(desktopIcons);
    return { vfs, desktopIcons, windows, activeId, contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null } };
  }),
  openTextFile: (fileId) => set((s) => {
    const file = s.vfs.items[fileId];
    if (!file) return s;
    const win = s.windows[`notepad-${fileId}`] || fileWindow(file);
    return { activeId: win.id, windows: { ...focusWindows(s.windows, win.id), [win.id]: { ...win, title: `${file.name} - Notepad`, open: true, minimized: false, focused: true } } };
  }),
  openFolder: (folderId) => set((s) => {
    const folder = s.vfs.items[folderId];
    if (!folder) return s;
    const win = s.windows[`folder-${folderId}`] || folderWindow(folder);
    return { activeId: win.id, windows: { ...focusWindows(s.windows, win.id), [win.id]: { ...win, title: folder.name, open: true, minimized: false, focused: true } } };
  }),
  saveTextFile: (fileId, content) => set((s) => {
    const file = s.vfs.items[fileId];
    if (!file) return s;
    const vfs = { ...s.vfs, items: { ...s.vfs.items, [fileId]: { ...file, content, updatedAt: Date.now() } } };
    persistVfs(vfs);
    return { vfs };
  }),
  renameVfsItem: (id, name) => set((s) => {
    const item = s.vfs.items[id];
    if (!item) return s;
    const cleanName = String(name || item.name).trim() || item.name;
    const vfs = { ...s.vfs, items: { ...s.vfs.items, [id]: { ...item, name: cleanName, updatedAt: Date.now() } } };
    const icon = s.desktopIcons[id];
    const desktopIcons = icon ? { ...s.desktopIcons, [id]: { ...icon, label: cleanName } } : s.desktopIcons;
    persistVfs(vfs); persistDesktopIcons(desktopIcons);
    return { vfs, desktopIcons };
  }),
  moveVfsItem: (itemId, parentId = null, x = 64, y = 64) => set((s) => {
    const item = s.vfs.items[itemId];
    if (!item) return s;
    if (item.type === 'folder' && parentId === itemId) return s;
    let cursor = parentId;
    while (cursor) {
      if (cursor === itemId) return s;
      cursor = s.vfs.items[cursor]?.parentId || null;
    }
    const cleanParent = parentId && s.vfs.items[parentId]?.type === 'folder' ? parentId : null;
    const movedItem = { ...item, parentId: cleanParent, updatedAt: Date.now() };
    const vfs = { ...s.vfs, items: { ...s.vfs.items, [itemId]: movedItem } };
    let desktopIcons = { ...s.desktopIcons };
    if (cleanParent) {
      delete desktopIcons[itemId];
    } else if (!desktopIcons[itemId]) {
      const pos = snapDesktopPosition(x, y, desktopIcons, itemId);
      desktopIcons[itemId] = {
        id: itemId,
        kind: movedItem.type,
        fileId: movedItem.type === 'text' ? itemId : undefined,
        folderId: movedItem.type === 'folder' ? itemId : undefined,
        label: movedItem.name,
        icon: movedItem.type === 'folder' ? 'DIR' : 'TXT',
        iconSrc: movedItem.type === 'folder' ? ICONS.folder : ICONS.text,
        x: pos.x,
        y: pos.y,
        selected: false,
      };
    }
    persistVfs(vfs); persistDesktopIcons(desktopIcons);
    return { vfs, desktopIcons };
  }),
  toggleFullscreen: async () => {
    if (typeof document === 'undefined') return;
    try { if (document.fullscreenElement) await document.exitFullscreen?.(); else await document.documentElement.requestFullscreen?.(); }
    catch (error) { console.warn('Fullscreen request failed', error); }
  },
  resetDesktop: () => {
    const cleanIcons = normalizeDesktopIcons({});
    persistDesktopIcons(cleanIcons);
    persistVfs(emptyVfs);
    clearChatGptTimers();
    set({ activeId: null, startOpen: false, contextMenu: { open: false, x: 0, y: 0, parentId: null, targetId: null }, windows: defaultWindows, desktopIcons: cleanIcons, vfs: emptyVfs, chatgpt: initialChatGptState });
  },
}));

if (typeof window !== 'undefined') {
  window.__OS_STORE = useOsStore;
  window.__getOsState = () => useOsStore.getState();
}
