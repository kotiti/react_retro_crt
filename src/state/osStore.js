import { create } from 'zustand';

export const CRT_STAGE_WIDTH = 1600;
export const CRT_STAGE_HEIGHT = 900;
export const TASKBAR_HEIGHT = 46;
export const TITLEBAR_HEIGHT = 26;

const defaultWindows = {
  character: { id: 'character', title: 'PLAYER STATUS', kind: 'app', open: false, minimized: false, maximized: false, focused: false, x: 48, y: 44, w: 390, h: 782, restore: null },
  main: { id: 'main', title: 'MAIN TERMINAL', kind: 'app', open: false, minimized: false, maximized: false, focused: false, x: 462, y: 44, w: 1086, h: 782, restore: null },
  journal: { id: 'journal', title: 'JOURNAL', kind: 'app', open: false, minimized: false, maximized: false, focused: false, x: 536, y: 100, w: 520, h: 430, restore: null },
  inventory: { id: 'inventory', title: 'INVENTORY', kind: 'app', open: false, minimized: false, maximized: false, focused: false, x: 600, y: 124, w: 500, h: 420, restore: null },
  signal: { id: 'signal', title: 'SIGNAL TRACE', kind: 'app', open: false, minimized: false, maximized: false, focused: false, x: 1080, y: 96, w: 450, h: 340, restore: null },
};

export const appCatalog = [
  { id: 'character', label: 'PLAYER STATUS', icon: '◉' },
  { id: 'main', label: 'MAIN TERMINAL', icon: '▸' },
  { id: 'journal', label: 'JOURNAL', icon: '▤' },
  { id: 'inventory', label: 'INVENTORY', icon: '▣' },
  { id: 'signal', label: 'SIGNAL TRACE', icon: '⌁' },
];

const defaultDesktopIcons = {
  character: { id: 'character', appId: 'character', label: 'PLAYER STATUS', icon: '◉', x: 64, y: 70, selected: false },
  main: { id: 'main', appId: 'main', label: 'MAIN TERMINAL', icon: '▸', x: 64, y: 182, selected: false },
  journal: { id: 'journal', appId: 'journal', label: 'JOURNAL', icon: '▤', x: 64, y: 294, selected: false },
  inventory: { id: 'inventory', appId: 'inventory', label: 'INVENTORY', icon: '▣', x: 64, y: 406, selected: false },
  signal: { id: 'signal', appId: 'signal', label: 'SIGNAL TRACE', icon: '⌁', x: 64, y: 518, selected: false },
};

export function formatSystemClock(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function focusWindows(windows, id) {
  return Object.fromEntries(Object.entries(windows).map(([key, win]) => [key, { ...win, focused: key === id }]));
}

function safeBoundsFor(win) {
  return {
    x: 16,
    y: 16,
    w: CRT_STAGE_WIDTH - 32,
    h: CRT_STAGE_HEIGHT - TASKBAR_HEIGHT - 32,
    restore: { x: win.x, y: win.y, w: win.w, h: win.h },
  };
}

export const useOsStore = create((set, get) => ({
  crtEnabled: true,
  startOpen: false,
  activeId: null,
  gameTime: formatSystemClock(),
  windows: defaultWindows,
  desktopIcons: defaultDesktopIcons,
  pickedChoice: 0,
  sourcePointer: { x: 0, y: 0, outputX: 0, outputY: 0, visible: false, down: false, targetId: null },
  hoverTargetId: null,
  toggleCrt: () => set((s) => ({ crtEnabled: !s.crtEnabled })),
  setStartOpen: (value) => set({ startOpen: value }),
  tickClock: () => set({ gameTime: formatSystemClock() }),
  setPickedChoice: (pickedChoice) => set({ pickedChoice }),
  setSourcePointer: (patch) => set((s) => ({ sourcePointer: { ...s.sourcePointer, ...patch } })),
  setHoverTarget: (id) => set({ hoverTargetId: id }),
  selectDesktopIcon: (id) => set((s) => ({
    desktopIcons: Object.fromEntries(Object.entries(s.desktopIcons).map(([key, icon]) => [key, { ...icon, selected: key === id }]))
  })),
  updateDesktopIcon: (id, patch) => set((s) => {
    const icon = s.desktopIcons[id];
    if (!icon) return s;
    const nextX = patch.x == null ? icon.x : Math.max(8, Math.min(CRT_STAGE_WIDTH - 112, patch.x));
    const nextY = patch.y == null ? icon.y : Math.max(8, Math.min(CRT_STAGE_HEIGHT - TASKBAR_HEIGHT - 104, patch.y));
    return { desktopIcons: { ...s.desktopIcons, [id]: { ...icon, ...patch, x: nextX, y: nextY } } };
  }),
  focusWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return {
      activeId: id,
      startOpen: false,
      windows: {
        ...focusWindows(s.windows, id),
        [id]: { ...win, open: true, minimized: false, focused: true },
      },
    };
  }),
  openWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return {
      activeId: id,
      startOpen: false,
      desktopIcons: Object.fromEntries(Object.entries(s.desktopIcons).map(([key, icon]) => [key, { ...icon, selected: key === id }])),
      windows: {
        ...focusWindows(s.windows, id),
        [id]: { ...win, open: true, minimized: false, focused: true },
      },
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
    return {
      activeId: s.activeId === id ? null : s.activeId,
      windows: { ...s.windows, [id]: { ...win, minimized: true, focused: false } },
    };
  }),
  maximizeWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    if (win.maximized) {
      const restore = win.restore || defaultWindows[id];
      return {
        activeId: id,
        windows: {
          ...focusWindows(s.windows, id),
          [id]: { ...win, ...restore, maximized: false, minimized: false, focused: true, restore: null },
        },
      };
    }
    return {
      activeId: id,
      windows: {
        ...focusWindows(s.windows, id),
        [id]: { ...win, ...safeBoundsFor(win), maximized: true, minimized: false, focused: true },
      },
    };
  }),
  restoreWindow: (id) => {
    const win = get().windows[id];
    if (!win) return;
    if (win.maximized) get().maximizeWindow(id);
    else get().focusWindow(id);
  },
  closeWindow: (id) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return {
      activeId: s.activeId === id ? null : s.activeId,
      windows: { ...s.windows, [id]: { ...win, open: false, minimized: false, maximized: false, focused: false, restore: null } },
    };
  }),
  updateWindow: (id, patch) => set((s) => {
    const win = s.windows[id];
    if (!win) return s;
    return { windows: { ...s.windows, [id]: { ...win, ...patch } } };
  }),
  toggleFullscreen: async () => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen?.();
      else await document.documentElement.requestFullscreen?.();
    } catch (error) {
      console.warn('Fullscreen request failed', error);
    }
  },
  resetDesktop: () => set({
    activeId: null,
    startOpen: false,
    windows: defaultWindows,
    desktopIcons: defaultDesktopIcons,
  }),
}));

if (typeof window !== 'undefined') {
  window.__OS_STORE = useOsStore;
  window.__getOsState = () => useOsStore.getState();
}
