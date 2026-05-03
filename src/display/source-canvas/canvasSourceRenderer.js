import { appCatalog, CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../state/osStore.js';
import { choices, inventory, logLines, messages, quests } from '../../content/gameData.js';

const C = {
  bg: '#050c0a',
  panel: '#09120f',
  panel2: '#111a16',
  border: '#c3cbbf',
  borderDim: '#7f8b82',
  title: '#0b254f',
  titleHi: '#173a70',
  text: '#d8e0d5',
  dim: '#829083',
  amber: '#e0c36f',
  cyan: '#18c7d5',
  green: '#7be034',
  black: '#020302',
  task: '#aeb8ae',
};

const FONT = "'IBM Plex Mono', Consolas, monospace";
const DISPLAY = "'Tiny5', 'IBM Plex Mono', monospace";
const PLAYER_PROFILE_SRC = '/assets/player-profile.png?v=example-profile-picture';
const SCREEN_BACKGROUND_SRC = '/assets/screen-background.png?v=screen-background';

let profileImage;
let profileImageStatus = { ready: false, reason: 'not-started', src: PLAYER_PROFILE_SRC };
let profileImagePromise;
let screenBackgroundImage;
let screenBackgroundStatus = { ready: false, reason: 'not-started', src: SCREEN_BACKGROUND_SRC };
let screenBackgroundPromise;

function loadProfileImage() {
  if (profileImageStatus.ready || profileImagePromise) return profileImagePromise || Promise.resolve(profileImageStatus);
  profileImagePromise = new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      profileImage = image;
      profileImageStatus = { ready: true, reason: 'loaded', src: PLAYER_PROFILE_SRC, width: image.naturalWidth, height: image.naturalHeight };
      resolve(profileImageStatus);
    };
    image.onerror = () => {
      profileImageStatus = { ready: false, reason: 'error', src: PLAYER_PROFILE_SRC };
      resolve(profileImageStatus);
    };
    image.src = PLAYER_PROFILE_SRC;
  });
  return profileImagePromise;
}

function loadScreenBackgroundImage() {
  if (screenBackgroundStatus.ready || screenBackgroundPromise) return screenBackgroundPromise || Promise.resolve(screenBackgroundStatus);
  screenBackgroundPromise = new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      screenBackgroundImage = image;
      screenBackgroundStatus = { ready: true, reason: 'loaded', src: SCREEN_BACKGROUND_SRC, width: image.naturalWidth, height: image.naturalHeight };
      resolve(screenBackgroundStatus);
    };
    image.onerror = () => {
      screenBackgroundStatus = { ready: false, reason: 'missing-or-error', src: SCREEN_BACKGROUND_SRC };
      resolve(screenBackgroundStatus);
    };
    image.src = SCREEN_BACKGROUND_SRC;
  });
  return screenBackgroundPromise;
}

export function preloadCanvasAssets() {
  if (typeof window === 'undefined') {
    return Promise.resolve({
      ready: false,
      reason: 'server',
      src: PLAYER_PROFILE_SRC,
      profile: profileImageStatus,
      screenBackground: screenBackgroundStatus,
    });
  }

  return Promise.all([loadProfileImage(), loadScreenBackgroundImage()]).then(([profile, screenBackground]) => ({
    ...profile,
    profile,
    screenBackground,
  }));
}

const DEFAULT_GEOMETRY = { sourceWidth: CRT_STAGE_WIDTH, sourceHeight: CRT_STAGE_HEIGHT, stageWidth: CRT_STAGE_WIDTH, stageHeight: CRT_STAGE_HEIGHT, taskbarHeight: TASKBAR_HEIGHT };

function geometryValues(geometry = DEFAULT_GEOMETRY) {
  return {
    stageW: geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH,
    stageH: geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT,
    taskbarH: geometry.taskbarHeight || TASKBAR_HEIGHT,
  };
}

function line(ctx, x1, y1, x2, y2, color = C.borderDim, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rect(ctx, x, y, w, h, fill, stroke = C.borderDim, width = 2) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
}

function drawCoverImage(ctx, image, x, y, w, h) {
  const sw = image.naturalWidth || image.width;
  const sh = image.naturalHeight || image.height;
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawDesktopBackground(ctx) {
  const desktopH = CRT_STAGE_HEIGHT - TASKBAR_HEIGHT;
  if (screenBackgroundStatus.ready && screenBackgroundImage) {
    ctx.save();
    drawCoverImage(ctx, screenBackgroundImage, 0, 0, CRT_STAGE_WIDTH, desktopH);
    ctx.fillStyle = 'rgba(2, 8, 7, 0.42)';
    ctx.fillRect(0, 0, CRT_STAGE_WIDTH, desktopH);
    const vignette = ctx.createRadialGradient(CRT_STAGE_WIDTH * 0.5, desktopH * 0.45, 120, CRT_STAGE_WIDTH * 0.5, desktopH * 0.45, CRT_STAGE_WIDTH * 0.72);
    vignette.addColorStop(0, 'rgba(5, 16, 12, 0.06)');
    vignette.addColorStop(0.62, 'rgba(5, 16, 12, 0.30)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, CRT_STAGE_WIDTH, desktopH);
    ctx.restore();
    return;
  }

  const desktop = ctx.createLinearGradient(0, 0, 0, CRT_STAGE_HEIGHT);
  desktop.addColorStop(0, '#0c1412');
  desktop.addColorStop(1, '#050c0a');
  ctx.fillStyle = desktop;
  ctx.fillRect(0, 0, CRT_STAGE_WIDTH, desktopH);
}


function drawDesktopIcons(ctx, state) {
  const icons = Object.values(state.desktopIcons || {});
  icons.forEach((icon) => {
    const selected = !!icon.selected;
    const x = icon.x;
    const y = icon.y;
    if (selected) rect(ctx, x, y, 96, 86, 'rgba(11,37,79,.62)', C.amber, 1.5);
    rect(ctx, x + 27, y + 6, 42, 38, '#13241f', selected ? C.amber : C.borderDim, 2);
    text(ctx, icon.icon || '?', x + 48, y + 25, { size: 22, color: C.amber, align: 'center', baseline: 'middle', weight: 900 });
    const label = String(icon.label || icon.id).split(' ');
    label.forEach((part, index) => text(ctx, part, x + 48, y + 53 + index * 13, { size: 11, color: selected ? '#f4e7a2' : C.text, align: 'center', weight: 900, maxWidth: 90 }));
  });
}

function text(ctx, value, x, y, {
  size = 15,
  color = C.text,
  weight = 600,
  family = FONT,
  align = 'left',
  baseline = 'top',
  maxWidth,
} = {}) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(String(value), x, y, maxWidth);
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, options = {}) {
  const words = String(value).split(/\s+/);
  let lineText = '';
  let cursorY = y;
  for (const word of words) {
    const trial = lineText ? `${lineText} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && lineText) {
      text(ctx, lineText, x, cursorY, options);
      lineText = word;
      cursorY += lineHeight;
    } else {
      lineText = trial;
    }
  }
  if (lineText) text(ctx, lineText, x, cursorY, options);
  return cursorY + lineHeight;
}

function drawButton(ctx, x, y, w, h, label, { active = false, color = C.text } = {}) {
  rect(ctx, x, y, w, h, '#08110d', active ? C.green : C.borderDim, active ? 2.5 : 1.5);
  text(ctx, label, x + 10, y + h / 2, { size: 14, color: active ? C.amber : color, baseline: 'middle', maxWidth: w - 20 });
  text(ctx, '›', x + w - 14, y + h / 2, { size: 18, color: active ? C.green : C.dim, align: 'center', baseline: 'middle' });
}

function drawFrame(ctx, x, y, w, h, title, right, drawBody) {
  rect(ctx, x, y, w, h, 'rgba(2,8,7,.84)', C.borderDim, 2);
  const headH = title ? 28 : 0;
  if (headH) {
    line(ctx, x, y + headH, x + w, y + headH, C.borderDim, 1);
    text(ctx, title, x + 9, y + 7, { size: 15, color: C.amber, weight: 800 });
    if (right) text(ctx, right, x + w - 9, y + 7, { size: 14, color: C.green, weight: 800, align: 'right' });
  }
  if (drawBody) drawBody({ x: x + 9, y: y + headH + 9, w: w - 18, h: h - headH - 18 });
}

function drawWindow(ctx, win, state, drawContent) {
  if (!win?.open || win.minimized) return;
  const active = state.activeId === win.id;
  ctx.shadowColor = C.black;
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = active ? 6 : 5;
  ctx.shadowOffsetY = active ? 6 : 5;
  rect(ctx, win.x, win.y, win.w, win.h, C.panel, active ? C.amber : C.border, 2.5);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  const titleH = 26;
  const gradient = ctx.createLinearGradient(0, win.y, 0, win.y + titleH);
  gradient.addColorStop(0, C.titleHi);
  gradient.addColorStop(1, C.title);
  ctx.fillStyle = gradient;
  ctx.fillRect(win.x + 2, win.y + 2, win.w - 4, titleH);
  line(ctx, win.x, win.y + titleH + 2, win.x + win.w, win.y + titleH + 2, C.border, 2);
  text(ctx, '[]', win.x + 10, win.y + 7, { size: 13, color: C.border });
  text(ctx, win.title, win.x + 35, win.y + 5, { size: 16, color: C.amber, weight: 800, maxWidth: win.w - 128 });
  const controls = ['_', win.maximized ? '?' : '?', 'X'];
  controls.forEach((label, index) => {
    const x = win.x + win.w - 82 + index * 24;
    rect(ctx, x, win.y + 5, 20, 18, '#142018', C.border, 1.5);
    text(ctx, label, x + 10, win.y + 14, { size: label === '_' ? 14 : 12, color: C.amber, align: 'center', baseline: 'middle', weight: 900 });
  });
  const body = { x: win.x + 10, y: win.y + titleH + 11, w: win.w - 20, h: win.h - titleH - 21 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();
  drawContent?.(body);
  ctx.restore();
}

function drawCharacter(ctx, body) {
  const portraitH = 196;
  rect(ctx, body.x, body.y, body.w, portraitH, '#07100d', C.borderDim, 2);
  rect(ctx, body.x + 12, body.y + 12, 150, 150, '#08232c', '#284c54', 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x + 14, body.y + 14, 146, 146);
  ctx.clip();
  if (profileImageStatus.ready && profileImage) {
    drawCoverImage(ctx, profileImage, body.x + 14, body.y + 14, 146, 146);
  } else {
    rect(ctx, body.x + 14, body.y + 14, 146, 146, '#06100d', 'rgba(24,199,213,.18)', 1);
    text(ctx, 'PROFILE', body.x + 87, body.y + 76, { family: DISPLAY, size: 20, color: C.dim, align: 'center', baseline: 'middle' });
  }
  ctx.restore();
  line(ctx, body.x + 12, body.y + 88, body.x + 162, body.y + 88, 'rgba(255,255,255,.08)', 1);
  text(ctx, 'CYBERPUNK', body.x + 180, body.y + 35, { size: 23, color: C.amber, weight: 900 });
  text(ctx, 'Level 23', body.x + 180, body.y + 72, { size: 14, color: C.cyan });
  text(ctx, 'EXP 7,458 / 12,000', body.x + 180, body.y + 100, { size: 14, color: C.cyan });
  rect(ctx, body.x + 180, body.y + 132, body.w - 205, 10, '#28312c', '#45564d', 1);
  ctx.fillStyle = '#bde7cb';
  ctx.fillRect(body.x + 181, body.y + 133, (body.w - 207) * 0.62, 8);

  const hpY = body.y + portraitH + 10;
  drawFrame(ctx, body.x, hpY, body.w, 186, 'HP [ 320/320 ]', '', ({ x, y }) => {
    ctx.fillStyle = C.green;
    const blocks = [[2,0,3], [1,1,5], [0,2,7], [2,3,3], [1,4,1], [5,4,1], [0,5,2], [5,5,2]];
    for (const [bx, by, bw] of blocks) ctx.fillRect(x + 23 + bx * 15, y + by * 18, bw * 14, 16);
    ['HEAD 100%', 'TORSO 100%', 'L.ARM 100%', 'R.ARM 100%', 'L.LEG 100%', 'HARM 0%'].forEach((item, i) => {
      text(ctx, item, x + 205, y + i * 24, { size: 14, color: i === 5 ? C.green : C.text, weight: 800 });
    });
  });
  drawFrame(ctx, body.x, hpY + 196, body.w, 100, 'TRAITS', '', ({ x, y }) => {
    ['Streetwise', 'Data Scanner', 'Calm Under Pressure'].forEach((item, i) => text(ctx, `› ${item}`, x, y + i * 22, { size: 14 }));
  });
  drawFrame(ctx, body.x, hpY + 306, body.w, 96, 'EQUIPPED GEAR', '', ({ x, y }) => {
    inventory.slice(0, 3).forEach((item, i) => text(ctx, `› ${item}`, x, y + i * 21, { size: 14 }));
  });
  drawFrame(ctx, body.x, hpY + 412, body.w, body.h - hpY + body.y - 412, 'EQUIPPED CYBERWARE', 'CREDITS : 12,450', ({ x, y }) => {
    inventory.slice(3).forEach((item, i) => text(ctx, `› ${item}`, x, y + i * 21, { size: 14 }));
  });
}

function drawDialogue(ctx, b, state) {
  drawFrame(ctx, b.x, b.y, b.w * 0.58, b.h, 'PLAY LOG / DIALOGUE', 'SESSION : ACTIVE', ({ x, y, w, h }) => {
    let cy = wrapText(ctx, 'You step into the narrow alley, neon lights flickering above. A faint hum of traffic and distant chatter fills the air.', x, y, w, 20, { size: 14, color: C.amber, weight: 500 });
    messages.forEach((m) => {
      line(ctx, x, cy + 6, x + w, cy + 6, '#667267', 1);
      cy += 15;
      text(ctx, `[${m.who}]`, x, cy, { size: 14, color: m.system ? C.green : C.cyan, weight: 900 });
      cy = wrapText(ctx, m.text, x + 156, cy, w - 168, 19, { size: 14, color: m.system ? C.green : C.text, weight: 600 });
      cy += 4;
    });
    text(ctx, '› Choose your response.', x, Math.min(cy + 10, y + h - 142), { size: 15, color: C.amber });
    const baseY = y + h - 116;
    choices.forEach((choice, i) => drawButton(ctx, x, baseY + i * 30, w, 25, `${i + 1}. ${choice}`, { active: state.pickedChoice === i }));
  });
}

function drawMap(ctx, x, y, w, h) {
  drawFrame(ctx, x, y, w, h * 0.52, 'MAP : NIGHT CITY', '', ({ x: bx, y: by, w: bw, h: bh }) => {
    const mapH = bh - 38;
    rect(ctx, bx, by, bw, mapH, '#050b0a', C.borderDim, 2);
    for (let gx = 0; gx < 12; gx += 1) for (let gy = 0; gy < 6; gy += 1) rect(ctx, bx + 8 + gx * ((bw - 18) / 12), by + 8 + gy * ((mapH - 18) / 6), (bw - 24) / 12, (mapH - 24) / 6, 'rgba(156,255,87,.025)', '#38443d', 1);
    line(ctx, bx + bw * 0.2, by, bx + bw * 0.76, by + mapH, '#8a9689', 7);
    line(ctx, bx + bw * 0.46, by, bx + bw * 0.26, by + mapH, '#4c5850', 6);
    [
      ['NORTH GATE', .21, .12], ['ECLIPSE CAFE', .73, .18], ['YOU', .50, .42], ['DEX', .11, .55], ['DATA STORE', .75, .42],
    ].forEach(([label, mx, my]) => {
      const tx = bx + bw * mx; const ty = by + mapH * my;
      rect(ctx, tx, ty, label === 'YOU' ? 54 : 112, 28, C.panel2, C.border, 2);
      text(ctx, label, tx + 8, ty + 7, { size: 12, color: label === 'YOU' ? '#fff' : C.amber, weight: 900 });
    });
    const actionsY = by + mapH + 10;
    ['[1] ANALYZE', '[2] TALK', '[3] DEAL', '[4] MOVE'].forEach((label, i) => drawButton(ctx, bx + i * (bw / 4), actionsY, bw / 4 - 8, 28, label));
  });
  drawFrame(ctx, x, y + h * 0.52 + 8, w * 0.47, h * 0.48 - 8, 'NPC INFO', '', ({ x: bx, y: by }) => {
    ['DEX', 'TYPE : INTEL', 'TRAIT : COLD', 'LOC : DEX OFFICE', '', 'ARIA', 'TYPE : MERCHANT', 'LOC : CITY PLAZA'].forEach((lineText, i) => text(ctx, lineText, bx, by + i * 23, { size: 14 }));
  });
  drawFrame(ctx, x + w * 0.49, y + h * 0.52 + 8, w * 0.51, h * 0.48 - 8, 'LOG', '', ({ x: bx, y: by }) => {
    logLines.forEach((item, i) => text(ctx, `• ${item}`, bx, by + i * 23, { size: 14, color: i === 0 ? C.amber : C.text }));
  });
}

function drawMain(ctx, body, state) {
  drawDialogue(ctx, body, state);
  drawMap(ctx, body.x + body.w * 0.58 + 8, body.y, body.w * 0.42 - 8, body.h);
}

function drawListWindow(ctx, body, title, items) {
  text(ctx, title, body.x + 8, body.y + 8, { size: 24, color: C.amber, weight: 900 });
  items.forEach((item, i) => drawButton(ctx, body.x + 8, body.y + 52 + i * 36, body.w - 16, 28, `${String(i + 1).padStart(2, '0')}  ${item}`));
}

function drawTaskbar(ctx, state, geometry = DEFAULT_GEOMETRY) {
  const { stageW, stageH, taskbarH } = geometryValues(geometry);
  const barH = Math.max(34, Math.min(taskbarH, Math.round(taskbarH * 0.82)));
  const y = stageH - barH - 8;
  const gradient = ctx.createLinearGradient(0, y, 0, y + barH);
  gradient.addColorStop(0, '#b8c3b8');
  gradient.addColorStop(.52, '#879487');
  gradient.addColorStop(1, '#536057');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, y, stageW, barH);
  line(ctx, 0, y + 1, stageW, y + 1, '#cbd8cb', 1);
  const button = (x, w, label, active = false) => {
    rect(ctx, x, y + 5, w, 28, active ? C.title : C.task, '#111', 2);
    text(ctx, label, x + 14, y + 12, { size: 13, color: active ? C.amber : '#07100d', weight: 900, maxWidth: w - 20 });
  };
  button(8, 98, 'START');
  let x = 118;
  appCatalog.filter((app) => state.windows?.[app.id]?.open).forEach((app) => {
    const width = app.id === 'character' ? 170 : 150;
    const win = state.windows[app.id];
    button(x, width, `${app.icon} ${app.label}`, state.activeId === app.id && !win.minimized);
    x += width + 10;
  });
  rect(ctx, stageW - 260, y + 5, 250, 28, C.task, '#111', 2);
  text(ctx, state.gameTime, stageW - 16, y + 12, { size: 12, color: '#07100d', align: 'right', weight: 900 });
}



function drawStartMenu(ctx, state, geometry = DEFAULT_GEOMETRY) {
  if (!state.startOpen) return;
  const { stageH, taskbarH } = geometryValues(geometry);
  const x = 8;
  const y = stageH - taskbarH - 116;
  rect(ctx, x, y, 260, 116, C.task, '#111', 3);
  rect(ctx, x + 8, y + 8, 244, 34, C.title, C.title, 1);
  text(ctx, 'RETRO CRT OS', x + 18, y + 17, { size: 14, color: C.amber, weight: 900 });
  [`CRT ${state.crtEnabled ? 'ON' : 'OFF'}`, 'Full Screen'].forEach((item, i) => {
    text(ctx, item, x + 20, y + 56 + i * 28, { size: 14, color: '#07100d', weight: 800 });
  });
}


function drawAlert(ctx, state, geometry = DEFAULT_GEOMETRY) {
  if (!state.alertOpen) return;
  const { stageW, stageH } = geometryValues(geometry);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, stageW, stageH);
  const w = Math.min(520, stageW - 80); const h = 188; const x = (stageW - w) / 2; const y = Math.max(80, (stageH - h) / 2);
  rect(ctx, x, y, w, h, '#0b1712', C.border, 3);
  rect(ctx, x + 3, y + 3, w - 6, 32, C.title, C.title, 1);
  text(ctx, 'SYSTEM ALERT', x + 14, y + 11, { size: 15, color: C.amber, weight: 900 });
  text(ctx, 'X', x + w - 18, y + 10, { size: 14, color: C.amber, align: 'right' });
  wrapText(ctx, 'Connection to North Gate relay is unstable. Continue current route?', x + 18, y + 55, w - 36, 22, { size: 15 });
  drawButton(ctx, x + w - 210, y + h - 48, 92, 30, 'CANCEL');
  drawButton(ctx, x + w - 108, y + h - 48, 92, 30, 'CONFIRM');
}

export function drawOsCanvas(ctx, state, geometry = DEFAULT_GEOMETRY) {
  const { stageW, stageH } = geometryValues(geometry);
  const scaleX = stageW / CRT_STAGE_WIDTH;
  const scaleY = stageH / CRT_STAGE_HEIGHT;

  ctx.save();
  ctx.clearRect(0, 0, stageW, stageH);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, stageW, stageH);

  // Keep the OS layout authored once in the canonical 1600x900 source grid,
  // then scale that source grid into the selected CRT profile size. This avoids
  // 4:3 / 2:1 presets clipping windows or diverging from source hit geometry.
  ctx.scale(scaleX, scaleY);

  drawDesktopBackground(ctx);
  drawDesktopIcons(ctx, state);

  const windows = Object.values(state.windows).filter((win) => win.open && !win.minimized);
  windows.sort((a, b) => (a.id === state.activeId ? 1 : 0) - (b.id === state.activeId ? 1 : 0));
  windows.forEach((win) => drawWindow(ctx, win, state, (body) => {
    if (win.id === 'character') drawCharacter(ctx, body);
    else if (win.id === 'main') drawMain(ctx, body, state);
    else if (win.id === 'journal') drawListWindow(ctx, body, 'QUEST JOURNAL', quests);
    else if (win.id === 'inventory') drawListWindow(ctx, body, 'INVENTORY CACHE', inventory);
    else if (win.id === 'signal') drawListWindow(ctx, body, 'SIGNAL TRACE', ['North Gate relay']);
  }));
  drawTaskbar(ctx, state, DEFAULT_GEOMETRY);
  drawStartMenu(ctx, state, DEFAULT_GEOMETRY);
  drawAlert(ctx, state, DEFAULT_GEOMETRY);
  ctx.restore();
}
