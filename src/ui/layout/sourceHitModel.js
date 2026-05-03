import { appCatalog, CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../state/osStore.js';
import { choices } from '../../content/gameData.js';

const DEFAULT_GEOMETRY = { sourceWidth: CRT_STAGE_WIDTH, sourceHeight: CRT_STAGE_HEIGHT, stageWidth: CRT_STAGE_WIDTH, stageHeight: CRT_STAGE_HEIGHT, taskbarHeight: TASKBAR_HEIGHT };

function geometryValues(geometry = DEFAULT_GEOMETRY) {
  return {
    stageW: geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH,
    stageH: geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT,
    taskbarH: geometry.taskbarHeight || TASKBAR_HEIGHT,
  };
}

function makeDescriptor(surfaceElement, { id, kind = 'button', rect, zIndex = 0, order = 0, windowId = null, appId = null, label = id }) {
  const element = surfaceElement?.querySelector?.(`[data-testid="${id}"]`) || null;
  return {
    id,
    kind,
    role: kind === 'button' ? 'button' : kind,
    label,
    rect,
    zIndex,
    order,
    windowId,
    appId,
    element,
    disabled: element?.disabled || element?.getAttribute?.('aria-disabled') === 'true',
  };
}

function windowBody(win) {
  const titleH = 26;
  return { x: win.x + 10, y: win.y + titleH + 11, w: win.w - 20, h: win.h - titleH - 21 };
}

function addDesktopIconDescriptors(items, surfaceElement, state, orderRef) {
  Object.values(state.desktopIcons || {}).forEach((icon) => {
    items.push(makeDescriptor(surfaceElement, {
      id: `desktop-icon-${icon.id}`,
      kind: 'desktop-icon',
      rect: { x: icon.x, y: icon.y, w: 96, h: 86 },
      zIndex: 40,
      order: orderRef.value++,
      appId: icon.appId,
      label: icon.label,
    }));
  });
}

function addWindowDescriptors(items, surfaceElement, win, zIndex, orderRef) {
  if (!win?.open || win.minimized) return;
  items.push(makeDescriptor(surfaceElement, {
    id: `window-${win.id}`,
    kind: 'window',
    rect: { x: win.x, y: win.y, w: win.w, h: win.h },
    zIndex,
    order: orderRef.value++,
    windowId: win.id,
    label: win.title,
  }));
  items.push(makeDescriptor(surfaceElement, {
    id: `titlebar-${win.id}`,
    kind: 'titlebar',
    rect: { x: win.x + 2, y: win.y + 2, w: win.w - 4, h: 26 },
    zIndex: zIndex + 200,
    order: orderRef.value++,
    windowId: win.id,
    label: `${win.title} titlebar`,
  }));
  [
    [`minimize-${win.id}`, win.x + win.w - 82, `${win.title} minimize`],
    [`maximize-${win.id}`, win.x + win.w - 58, `${win.title} maximize`],
    [`close-${win.id}`, win.x + win.w - 34, `${win.title} close`],
  ].forEach(([id, x, label], index) => {
    items.push(makeDescriptor(surfaceElement, {
      id,
      kind: 'button',
      rect: { x, y: win.y + 5, w: 22, h: 20 },
      zIndex: zIndex + 310 + index,
      order: orderRef.value++,
      windowId: win.id,
      label,
    }));
  });
  if (!win.maximized) {
    items.push(makeDescriptor(surfaceElement, {
      id: `resize-${win.id}`,
      kind: 'resize',
      rect: { x: win.x + win.w - 24, y: win.y + win.h - 24, w: 24, h: 24 },
      zIndex: zIndex + 400,
      order: orderRef.value++,
      windowId: win.id,
      label: `${win.title} resize`,
    }));
  }
}


function addMainContentDescriptors(items, surfaceElement, mainWin, orderRef) {
  if (!mainWin?.open) return;
  const body = windowBody(mainWin);
  const dialogueFrame = { x: body.x, y: body.y, w: body.w * 0.58, h: body.h };
  const dialogueInner = {
    x: dialogueFrame.x + 9,
    y: dialogueFrame.y + 37,
    w: dialogueFrame.w - 18,
    h: dialogueFrame.h - 46,
  };
  const choiceY = dialogueInner.y + dialogueInner.h - 116;
  choices.forEach((_, index) => {
    items.push(makeDescriptor(surfaceElement, {
      id: `choice-${index}`,
      rect: { x: dialogueInner.x, y: choiceY + index * 30, w: dialogueInner.w, h: 25 },
      zIndex: 360,
      order: orderRef.value++,
      windowId: 'main',
      label: `choice ${index + 1}`,
    }));
  });

  const mapFrame = { x: body.x + body.w * 0.58 + 8, y: body.y, w: body.w * 0.42 - 8, h: body.h * 0.52 };
  const mapInner = { x: mapFrame.x + 9, y: mapFrame.y + 37, w: mapFrame.w - 18, h: mapFrame.h - 46 };
  const mapH = mapInner.h - 38;
  const actionsY = mapInner.y + mapH + 10;
  for (let index = 0; index < 4; index += 1) {
    items.push(makeDescriptor(surfaceElement, {
      id: `map-action-${index + 1}`,
      rect: { x: mapInner.x + index * (mapInner.w / 4), y: actionsY, w: mapInner.w / 4 - 8, h: 28 },
      zIndex: 360,
      order: orderRef.value++,
      windowId: 'main',
      label: `map action ${index + 1}`,
    }));
  }
}

function addTaskbarDescriptors(items, surfaceElement, state, orderRef, geometry = DEFAULT_GEOMETRY) {
  const { stageH, taskbarH } = geometryValues(geometry);
  const barH = Math.max(34, Math.min(taskbarH, Math.round(taskbarH * 0.82)));
  const y = stageH - barH - 8;
  items.push(makeDescriptor(surfaceElement, {
    id: 'start-button',
    rect: { x: 8, y: y + 5, w: 98, h: 28 },
    zIndex: 600,
    order: orderRef.value++,
    label: 'Start',
  }));
  let x = 118;
  appCatalog.filter((app) => state.windows?.[app.id]?.open).forEach((app) => {
    const width = app.id === 'character' ? 170 : 150;
    items.push(makeDescriptor(surfaceElement, {
      id: `task-${app.id}`,
      rect: { x, y: y + 5, w: width, h: 28 },
      zIndex: 600,
      order: orderRef.value++,
      windowId: app.id,
      label: app.label,
    }));
    x += width + 10;
  });

  if (state.startOpen) {
    const menuX = 8;
    const menuY = stageH - taskbarH - 116;
    ['menu-crt-toggle', 'menu-fullscreen'].forEach((id, index) => {
      items.push(makeDescriptor(surfaceElement, {
        id,
        rect: { x: menuX + 12, y: menuY + 50 + index * 28, w: 236, h: 26 },
        zIndex: 700,
        order: orderRef.value++,
        label: id,
      }));
    });
  }
}


function addDialogDescriptors(items, surfaceElement, alertOpen, orderRef, geometry = DEFAULT_GEOMETRY) {
  if (!alertOpen) return;
  const { stageW, stageH } = geometryValues(geometry);
  const w = Math.min(520, stageW - 80); const h = 188; const x = (stageW - w) / 2; const y = Math.max(80, (stageH - h) / 2);
  [
    ['dialog-close', x + w - 40, y + 5, 34, 28],
    ['dialog-cancel', x + w - 210, y + h - 48, 92, 30],
    ['dialog-confirm', x + w - 108, y + h - 48, 92, 30],
  ].forEach(([id, rx, ry, rw, rh]) => {
    items.push(makeDescriptor(surfaceElement, {
      id,
      rect: { x: rx, y: ry, w: rw, h: rh },
      zIndex: 900,
      order: orderRef.value++,
      label: id,
    }));
  });
}

function scaleDescriptor(descriptor, scaleX, scaleY) {
  if (scaleX === 1 && scaleY === 1) return descriptor;
  const rect = descriptor.rect;
  return {
    ...descriptor,
    rect: {
      x: rect.x * scaleX,
      y: rect.y * scaleY,
      w: rect.w * scaleX,
      h: rect.h * scaleY,
    },
  };
}

export function collectSourceHitDescriptors(state, surfaceElement, { alertOpen = false, geometry = DEFAULT_GEOMETRY } = {}) {
  const items = [];
  const orderRef = { value: 0 };
  addDesktopIconDescriptors(items, surfaceElement, state, orderRef);
  const windows = Object.values(state.windows).filter((win) => win.open && !win.minimized);
  windows.sort((a, b) => (a.id === state.activeId ? 1 : 0) - (b.id === state.activeId ? 1 : 0));
  windows.forEach((win, index) => {
    const zIndex = (win.id === state.activeId ? 120 : 80) + index;
    addWindowDescriptors(items, surfaceElement, win, zIndex, orderRef);
  });
  addMainContentDescriptors(items, surfaceElement, state.windows.main, orderRef);
  addTaskbarDescriptors(items, surfaceElement, state, orderRef, DEFAULT_GEOMETRY);
  addDialogDescriptors(items, surfaceElement, alertOpen, orderRef, DEFAULT_GEOMETRY);

  const { stageW, stageH } = geometryValues(geometry);
  const scaleX = stageW / CRT_STAGE_WIDTH;
  const scaleY = stageH / CRT_STAGE_HEIGHT;
  return items.map((item) => scaleDescriptor(item, scaleX, scaleY)).sort((a, b) => {
    if (a.zIndex !== b.zIndex) return b.zIndex - a.zIndex;
    const areaA = a.rect.w * a.rect.h;
    const areaB = b.rect.w * b.rect.h;
    if (Math.abs(areaA - areaB) > 0.01) return areaA - areaB;
    return b.order - a.order;
  });
}


