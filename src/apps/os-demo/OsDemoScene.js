import { appCatalog, CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../state/osStore.js';
import { choices, inventory, logLines, messages } from '../../content/gameData.js';
import { createCrtElement } from '../../framework/compiler/compileReactScene.js';

const TITLEBAR_HEIGHT = 26;
const DEFAULT_GEOMETRY = { sourceWidth: CRT_STAGE_WIDTH, sourceHeight: CRT_STAGE_HEIGHT, stageWidth: CRT_STAGE_WIDTH, stageHeight: CRT_STAGE_HEIGHT, taskbarHeight: TASKBAR_HEIGHT };

function geometryDims(geometry = DEFAULT_GEOMETRY) {
  return {
    stageW: geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH,
    stageH: geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT,
    taskbarH: geometry.taskbarHeight || TASKBAR_HEIGHT,
  };
}

function childArray(children) {
  if (children == null || children === false || children === true) return [];
  return Array.isArray(children) ? children.flat(Infinity).filter(Boolean) : [children].filter(Boolean);
}

function node(type, id, bounds, props = {}, children = []) {
  return createCrtElement(type, { id, bounds, ...props }, ...childArray(children));
}

function action(actionId, payload = {}) {
  return { actionId, payload };
}

function frame(id, bounds, title, right = '', children = []) {
  return node('CrtFrame', id, bounds, { title, right }, children);
}

function text(id, x, y, value, props = {}) {
  return node('CrtText', id, { x, y, w: props.w || 360, h: props.h || 22 }, { text: value, ...props });
}

function button(id, bounds, label, actionId, payload = {}, props = {}) {
  return node('CrtButton', id, bounds, { label, active: props.active, action: action(actionId, payload), ...props });
}

function applyHoverState(element, hoverTargetId) {
  if (!hoverTargetId || !element?.props) return element;
  const children = childArray(element.props.children).map((child) => applyHoverState(child, hoverTargetId));
  return createCrtElement(element.type, {
    ...element.props,
    hovered: element.props.id === hoverTargetId,
  }, ...children);
}

function fitWindowToGeometry(win, geometry = DEFAULT_GEOMETRY) {
  const { stageW, stageH, taskbarH } = geometryDims(geometry);
  const maxW = Math.max(320, stageW - 32);
  const maxH = Math.max(240, stageH - taskbarH - 32);
  const w = Math.min(win.w, maxW);
  const h = Math.min(win.h, maxH);
  return {
    ...win,
    w,
    h,
    x: Math.max(8, Math.min(win.x, Math.max(8, stageW - w - 8))),
    y: Math.max(8, Math.min(win.y, Math.max(8, stageH - taskbarH - h - 8))),
  };
}

function bodyForWindow(win) {
  return { x: win.x + 10, y: win.y + TITLEBAR_HEIGHT + 11, w: win.w - 20, h: win.h - TITLEBAR_HEIGHT - 21 };
}

function isFrameBlockedUrl(url) {
  try {
    const { hostname } = new URL(url);
    return /(^|\.)google\./i.test(hostname)
      || /(^|\.)youtube\.com$/i.test(hostname)
      || /(^|\.)x\.com$/i.test(hostname)
      || /(^|\.)twitter\.com$/i.test(hostname)
      || /(^|\.)github\.com$/i.test(hostname);
  } catch {
    return false;
  }
}

function buildProfileContent(body) {
  const portrait = { x: body.x + 12, y: body.y + 12, w: 150, h: 150 };
  return [
    frame('character-profile-frame', { x: body.x, y: body.y, w: body.w, h: 196 }, '', '', [
      node('CrtImage', 'player-profile-image', portrait, { src: '/assets/player-profile.png?v=example-profile-picture', fit: 'cover', label: 'Player profile' }),
      text('character-name', body.x + 180, body.y + 35, 'CYBERPUNK', { size: 23, color: 'amber', weight: 900, w: 210 }),
      text('character-level', body.x + 180, body.y + 72, 'Level 23', { size: 14, color: 'cyan', w: 180 }),
      text('character-exp', body.x + 180, body.y + 100, 'EXP 7,458 / 12,000', { size: 14, color: 'cyan', w: 220 }),
      node('CrtRect', 'character-exp-bar', { x: body.x + 180, y: body.y + 132, w: Math.max(80, body.w - 205), h: 10 }, { fill: 'meter', value: 0.62 }),
    ]),
    frame('character-hp-frame', { x: body.x, y: body.y + 206, w: body.w, h: 186 }, 'HP [ 320/320 ]', '', [
      node('CrtCanvasSlot', 'character-body-ascii', { x: body.x + 32, y: body.y + 250, w: 140, h: 112 }, { slot: 'body-status' }),
      ...['HEAD 100%', 'TORSO 100%', 'L.ARM 100%', 'R.ARM 100%', 'L.LEG 100%', 'HARM 0%'].map((item, i) => text(`character-limb-${i}`, body.x + 214, body.y + 246 + i * 24, item, { size: 14, color: i === 5 ? 'green' : 'text', weight: 800, w: 120 })),
    ]),
    frame('character-traits-frame', { x: body.x, y: body.y + 402, w: body.w, h: 100 }, 'TRAITS', '', ['Streetwise', 'Data Scanner', 'Calm Under Pressure'].map((item, i) => text(`trait-${i}`, body.x + 18, body.y + 438 + i * 22, `? ${item}`, { size: 14, w: body.w - 36 }))),
    frame('character-gear-frame', { x: body.x, y: body.y + 512, w: body.w, h: 96 }, 'EQUIPPED GEAR', '', inventory.slice(0, 3).map((item, i) => text(`gear-${i}`, body.x + 18, body.y + 548 + i * 21, `? ${item}`, { size: 14, w: body.w - 36 }))),
    frame('character-cyberware-frame', { x: body.x, y: body.y + 618, w: body.w, h: Math.max(80, body.h - 618) }, 'EQUIPPED CYBERWARE', 'CREDITS : 12,450', inventory.slice(3).map((item, i) => text(`cyberware-${i}`, body.x + 18, body.y + 654 + i * 21, `? ${item}`, { size: 14, w: body.w - 36 }))),
  ];
}

function buildDialogueContent(body, state) {
  const leftW = body.w * 0.58;
  const rightX = body.x + leftW + 8;
  const rightW = body.w * 0.42 - 8;
  const dialogueItems = [
    text('dialogue-intro', body.x + 9, body.y + 37, 'You step into the narrow alley, neon lights flickering above. A faint hum of traffic and distant chatter fills the air.', { size: 14, color: 'amber', wrap: true, w: leftW - 18, lineHeight: 20 }),
    ...messages.map((m, index) => [
      node('CrtDivider', `dialogue-divider-${index}`, { x: body.x + 9, y: body.y + 92 + index * 58, w: leftW - 18, h: 1 }, {}),
      text(`dialogue-who-${index}`, body.x + 9, body.y + 106 + index * 58, `[${m.who}]`, { size: 14, color: m.system ? 'green' : 'cyan', weight: 900, w: 140 }),
      text(`dialogue-line-${index}`, body.x + 165, body.y + 106 + index * 58, m.text, { size: 14, color: m.system ? 'green' : 'text', wrap: true, w: leftW - 176, lineHeight: 19 }),
    ]).flat(),
    text('dialogue-choose', body.x + 9, body.y + body.h - 142, '> Choose your response.', { size: 15, color: 'amber', w: leftW - 18 }),
    ...choices.map((choice, i) => button(`choice-${i}`, { x: body.x + 9, y: body.y + body.h - 116 + i * 30, w: leftW - 18, h: 25 }, `${i + 1}. ${choice}`, 'choice.pick', { index: i }, { active: state.pickedChoice === i })),
  ];

  const mapFrameH = body.h * 0.52;
  return [
    frame('main-dialogue-frame', { x: body.x, y: body.y, w: leftW, h: body.h }, 'PLAY LOG / DIALOGUE', 'SESSION : ACTIVE', dialogueItems),
    frame('main-map-frame', { x: rightX, y: body.y, w: rightW, h: mapFrameH }, 'MAP : NIGHT CITY', '', [
      node('CrtCanvasSlot', 'night-city-map', { x: rightX + 9, y: body.y + 37, w: rightW - 18, h: mapFrameH - 84 }, { slot: 'night-city-map' }),
      ...['[1] ANALYZE', '[2] TALK', '[3] DEAL', '[4] MOVE'].map((label, i) => button(`map-action-${i}`, { x: rightX + 9 + i * ((rightW - 18) / 4), y: body.y + mapFrameH - 36, w: (rightW - 18) / 4 - 8, h: 28 }, label, 'noop', { id: `map-action-${i}` })),
    ]),
    frame('main-npc-frame', { x: rightX, y: body.y + mapFrameH + 8, w: rightW * 0.47, h: body.h * 0.48 - 8 }, 'NPC INFO', '', ['DEX', 'TYPE : INTEL', 'TRAIT : COLD', 'LOC : DEX OFFICE', '', 'ARIA', 'TYPE : MERCHANT', 'LOC : CITY PLAZA'].map((line, i) => text(`npc-info-${i}`, rightX + 9, body.y + mapFrameH + 45 + i * 23, line, { size: 14, w: rightW * 0.47 - 18 }))),
    frame('main-log-frame', { x: rightX + rightW * 0.49, y: body.y + mapFrameH + 8, w: rightW * 0.51, h: body.h * 0.48 - 8 }, 'LOG', '', logLines.map((line, i) => text(`log-line-${i}`, rightX + rightW * 0.49 + 9, body.y + mapFrameH + 45 + i * 23, `? ${line}`, { size: 14, color: i === 0 ? 'amber' : 'text', w: rightW * 0.51 - 18 }))),
  ];
}

function buildInternetContent(body, win) {
  const draft = win.draft ?? (win.viewMode === 'search' ? win.searchQuery : win.url) ?? 'https://example.com';
  const isSearch = win.viewMode === 'search';
  const blocked = !isSearch && isFrameBlockedUrl(win.url || 'https://example.com');
  const children = [
    node('CrtTextInput', 'internet-url', { x: body.x + 9, y: body.y + 37, w: Math.max(140, body.w - 218), h: 32 }, { value: draft, placeholder: 'Search or URL', action: action('internet.focusAddress'), changeAction: action('internet.input') }),
    button('internet-search', { x: body.x + body.w - 200, y: body.y + 37, w: 86, h: 32 }, 'Search', 'internet.search'),
    button('internet-load', { x: body.x + body.w - 104, y: body.y + 37, w: 96, h: 32 }, 'Load URL', 'internet.load'),
  ];
  if (isSearch) {
    children.push(text('internet-search-title', body.x + 9, body.y + 98, `Search results for "${win.searchQuery || 'empty query'}"`, { size: 23, color: 'amber', weight: 900, w: body.w - 18 }));
    [['DOOM source port notes', 'https://github.com/id-Software/DOOM'], ['Retro CRT UI shader references', 'https://github.com/topics/crt'], ['Search the old web', 'https://duckduckgo.com']].forEach(([title, url], index) => {
      children.push(frame(`internet-result-${index}`, { x: body.x + 9, y: body.y + 142 + index * 82, w: body.w - 18, h: 66 }, '', '', [
        text(`internet-result-title-${index}`, body.x + 21, body.y + 152 + index * 82, title, { size: 16, color: 'cyan', weight: 900, w: body.w - 42 }),
        text(`internet-result-url-${index}`, body.x + 21, body.y + 176 + index * 82, url, { size: 13, color: 'green', w: body.w - 42 }),
      ]));
    });
  } else if (blocked) {
    children.push(
      text('internet-blocked-title', body.x + 9, body.y + 98, 'This site blocks embedded frames', { size: 24, color: 'amber', weight: 900, w: body.w - 18 }),
      text('internet-blocked-body', body.x + 9, body.y + 140, `${win.url} uses browser frame protection headers. A frontend-only app cannot render it inside an iframe; open it in a real tab or use Search mode.`, { size: 15, wrap: true, lineHeight: 25, w: body.w - 18 }),
      frame('internet-open-external', { x: body.x + 9, y: body.y + body.h - 112, w: body.w - 18, h: 96 }, '', '', [
        text('internet-open-external-label', body.x + 23, body.y + body.h - 84, 'Open in browser tab', { size: 18, color: 'cyan', weight: 900, w: body.w - 46 }),
        text('internet-open-external-url', body.x + 23, body.y + body.h - 52, win.url || 'https://example.com', { size: 14, color: 'green', w: body.w - 46 }),
      ]),
    );
  } else {
    children.push(
      text('internet-page-title', body.x + 9, body.y + 98, 'Virtual browser page', { size: 24, color: 'amber', weight: 900, w: body.w - 18 }),
      text('internet-page-copy', body.x + 9, body.y + 140, 'External pages are loaded in the live React iframe when allowed by the target site. Search mode is rendered by the OS itself so it remains testable and visible under CRT.', { size: 15, wrap: true, lineHeight: 24, w: body.w - 18 }),
      frame('internet-current-url', { x: body.x + 9, y: body.y + body.h - 96, w: body.w - 18, h: 96 }, '', '', [text('internet-current-url-text', body.x + 23, body.y + body.h - 62, win.url || 'https://example.com', { size: 16, color: 'green', w: body.w - 46 })]),
    );
  }
  return [frame('internet-frame', body, 'INTERNET', isSearch ? `SEARCH : ${win.searchQuery || ''}` : (win.url || 'https://example.com'), children)];
}

function buildDoomContent(body) {
  return [frame('doom-frame', body, 'DOOM', 'SINGLE PLAYER', [
    button('doom-start', { x: body.x + 76, y: body.y + 37, w: 96, h: 32 }, 'START', 'doom.start'),
    node('CrtCanvasSlot', 'doom-frame-slot', { x: body.x + 9, y: body.y + 78, w: body.w - 18, h: Math.max(180, body.h - 130) }, { slot: 'doom-frame' }),
    text('doom-help', body.x + 9, body.y + body.h - 38, 'Keyboard focus: CRT OFF gives direct DOM control. CRT ON mirrors the game frame through the CRT compositor.', { size: 13, color: 'dim', wrap: true, lineHeight: 18, w: body.w - 18 }),
  ])];
}

function buildChatGptContent(body, state) {
  const screen = { x: body.x + 10, y: body.y + 10, w: body.w - 20, h: body.h - 20 };
  const cliFont = "'Tiny5', 'IBM Plex Mono', Consolas, monospace";
  const logoSrc = '/assets/CHATGPT.png';
  const chat = state.chatgpt || {};
  const titleSize = 78;
  const cliSize = 50;
  const lineH = 64;
  const startX = screen.x + 34;
  const startY = screen.y + 224;
  const maxLines = Math.max(1, Math.floor((screen.h - 258) / lineH));
  const lines = Array.isArray(chat.lines) ? chat.lines.slice(-maxLines) : [];
  const inputY = startY + lines.length * lineH;
  const transcript = lines.flatMap((line, index) => {
    const y = startY + index * lineH;
    const isUser = line.role === 'you';
    const label = isUser ? 'You:' : 'ChatGPT:';
    const valueX = startX + (isUser ? 124 : 224);
    return [
      text(`chatgpt-line-label-${index}`, startX, y, label, { size: cliSize, color: 'green', weight: 900, family: cliFont, w: 220, h: lineH }),
      text(`chatgpt-line-text-${index}`, valueX, y, line.text || '', { size: cliSize, color: line.thinking ? 'dim' : (isUser ? 'text' : 'amber'), weight: 900, family: cliFont, w: screen.w - (valueX - screen.x) - 36, h: lineH }),
    ];
  });

  return [
    node('CrtRect', 'chatgpt-screen', screen, { fill: '#020403', stroke: '#1f2a24', strokeWidth: 1, action: action('chatgpt.focus') }),
    node('CrtImage', 'chatgpt-logo-image', { x: screen.x + 34, y: screen.y + 34, w: 158, h: 158 }, { src: logoSrc, label: 'ChatGPT logo image' }),
    text('chatgpt-heading', screen.x + 220, screen.y + 40, 'CHAT GPT CLI', { size: titleSize, color: 'text', weight: 900, family: cliFont, w: 560, h: 96 }),
    ...transcript,
    text('chatgpt-prompt-label', startX, inputY, 'You:', { size: cliSize, color: 'green', weight: 900, family: cliFont, w: 120, h: lineH }),
    node('CrtTextInput', 'chatgpt-input', { x: startX + 124, y: inputY - 14, w: Math.max(300, screen.w - 202), h: 62 }, { value: chat.draft || '', placeholder: '', fill: '#020403', stroke: '#020403', strokeWidth: 0, color: 'text', size: cliSize, weight: 900, family: cliFont, action: action('chatgpt.focus'), changeAction: action('chatgpt.input'), submitAction: action('chatgpt.submit') }),
  ];
}

function buildNotepadContent(body, state, win) {
  const file = state.vfs?.items?.[win.fileId];
  return [frame(`notepad-frame-${win.fileId}`, body, file?.name || 'Notepad', 'Saved in OS VFS', [
    button(`notepad-save-${win.fileId}`, { x: body.x + 9, y: body.y + 37, w: 92, h: 28 }, 'Save', 'notepad.save', { fileId: win.fileId }),
    button(`notepad-export-${win.fileId}`, { x: body.x + 111, y: body.y + 37, w: 118, h: 28 }, 'Export .txt', 'notepad.export', { fileId: win.fileId }),
    node('CrtTextInput', `notepad-editor-${win.fileId}`, { x: body.x + 9, y: body.y + 76, w: body.w - 18, h: body.h - 111 }, { value: file?.content || '', multiline: true, action: action('notepad.focus', { fileId: win.fileId }), changeAction: action('notepad.change', { fileId: win.fileId }) }),
  ])];
}

function buildFolderContent(body, state, win) {
  const folder = state.vfs?.items?.[win.folderId];
  const items = Object.values(state.vfs?.items || {}).filter((item) => item.parentId === win.folderId);
  const usableW = Math.max(96, body.w - 36);
  const columns = Math.max(1, Math.floor(usableW / 112));
  const icons = items.length ? items.map((item, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const isFolder = item.type === 'folder';
    return node('CrtIcon', `folder-item-${item.id}`, {
      x: body.x + 18 + col * 112,
      y: body.y + 44 + row * 98,
      w: 96,
      h: 86,
    }, {
      label: item.name,
      icon: isFolder ? 'DIR' : 'TXT',
      iconSrc: isFolder ? '/assets/icons/folder.svg' : '/assets/icons/text-file.svg',
      fileId: isFolder ? undefined : item.id,
      folderId: isFolder ? item.id : undefined,
      iconId: item.id,
      parentFolderId: win.folderId,
      kind: 'folder-item',
      zIndex: 120,
      action: action(isFolder ? 'folder.open' : 'file.open', isFolder ? { folderId: item.id } : { fileId: item.id }),
    });
  }) : [text(`folder-empty-${win.folderId}`, body.x + 18, body.y + 54, 'This folder is empty.', { size: 16, color: 'dim', w: body.w - 36 })];
  return [frame(`folder-frame-${win.folderId}`, body, folder?.name || 'Folder', `${items.length} items`, [
    ...icons,
  ])];
}

function renderWindowContent(win, state) {
  const body = bodyForWindow(win);
  if (win.id === 'character' || win.id === 'player' || win.id === 'player-status') return buildProfileContent(body, state);
  if (win.id === 'main' || win.id === 'main-terminal') return buildDialogueContent(body, state);
  if (win.appType === 'internet' || win.id === 'internet') return buildInternetContent(body, win);
  if (win.appType === 'doom' || win.id === 'doom') return buildDoomContent(body, win);
  if (win.appType === 'chatgpt' || win.id === 'chatgpt') return buildChatGptContent(body, state);
  if (win.appType === 'notepad') return buildNotepadContent(body, state, win);
  if (win.appType === 'folder') return buildFolderContent(body, state, win);
  return [frame(`generic-frame-${win.id}`, body, win.title || 'WINDOW', '', [text(`generic-text-${win.id}`, body.x + 9, body.y + 37, 'No primitive content registered.', { size: 15, color: 'dim', w: body.w - 18 })])];
}

function buildWindow(win, state, zIndex) {
  if (!win?.open || win.minimized) return null;
  const titlebarBounds = { x: win.x + 2, y: win.y + 2, w: win.w - 4, h: TITLEBAR_HEIGHT };
  const controls = [
    button(`minimize-${win.id}`, { x: win.x + win.w - 82, y: win.y + 5, w: 22, h: 20 }, '_', 'window.minimize', { windowId: win.id }, { zIndex: 310 }),
    button(`maximize-${win.id}`, { x: win.x + win.w - 58, y: win.y + 5, w: 22, h: 20 }, win.maximized ? '?' : '□', 'window.maximize', { windowId: win.id }, { zIndex: 311 }),
    button(`close-${win.id}`, { x: win.x + win.w - 34, y: win.y + 5, w: 22, h: 20 }, 'X', 'window.close', { windowId: win.id }, { zIndex: 312 }),
  ];
  const resize = win.maximized ? [] : [node('CrtButton', `resize-${win.id}`, { x: win.x + win.w - 24, y: win.y + win.h - 24, w: 24, h: 24 }, { label: 'resize', kind: 'resize', zIndex: 400, action: action('window.resize', { windowId: win.id }) })];
  return node('CrtWindow', `window-${win.id}`, { x: win.x, y: win.y, w: win.w, h: win.h }, {
    title: win.title,
    windowId: win.id,
    zIndex,
    active: state.activeId === win.id,
    action: action('window.focus', { windowId: win.id }),
  }, [
    node('CrtTitlebar', `titlebar-${win.id}`, titlebarBounds, { title: win.title, windowId: win.id, zIndex: 200, action: action('window.drag', { windowId: win.id }) }, controls),
    ...renderWindowContent(win, state),
    ...resize,
    ...(win.appType === 'folder' && win.folderId ? [node('CrtPanel', `folder-drop-${win.folderId}`, bodyForWindow(win), { windowId: win.id, folderId: win.folderId, kind: 'folder-drop', zIndex: -40, action: action('folder.drop', { folderId: win.folderId }) })] : []),
  ]);
}

function buildTaskbar(state, geometry = DEFAULT_GEOMETRY) {
  const { stageW, stageH, taskbarH } = geometryDims(geometry);
  const barH = Math.max(34, Math.min(taskbarH, Math.round(taskbarH * 0.82)));
  const y = stageH - barH - 8;
  let x = 118;
  const appMeta = Object.fromEntries(appCatalog.map((app) => [app.id, app]));
  const taskButtons = Object.values(state.windows || {}).filter((win) => win.open).map((win) => {
    const app = appMeta[win.id] || { label: win.title, icon: win.appType === 'folder' ? 'DIR' : 'TXT' };
    const width = Math.max(132, Math.min(190, 70 + String(app.label).length * 8));
    const item = node('CrtTaskButton', `task-${win.id}`, { x, y: y + 5, w: width, h: 28 }, { label: `${app.icon || ''} ${app.label}`, active: state.activeId === win.id && !win.minimized, windowId: win.id, action: action('window.toggle', { windowId: win.id }) });
    x += width + 10;
    return item;
  });
  return node('CrtTaskbar', 'taskbar', { x: 0, y, w: stageW, h: barH }, { zIndex: 850 }, [
    node('CrtTaskButton', 'start-button', { x: 8, y: y + 5, w: 98, h: 28 }, { label: 'START', action: action('start.toggle') }),
    ...taskButtons,
    node('CrtText', 'taskbar-clock', { x: Math.max(120, stageW - 260), y: y + 5, w: 250, h: 28 }, { text: state.gameTime, align: 'right', color: 'black', weight: 900 }),
  ]);
}

function buildStartMenu(state, geometry = DEFAULT_GEOMETRY) {
  if (!state.startOpen) return null;
  const { stageH, taskbarH } = geometryDims(geometry);
  const x = 8;
  const y = stageH - taskbarH - 116;
  return node('CrtMenu', 'start-menu', { x, y, w: 260, h: 116 }, { zIndex: 900 }, [
    text('start-menu-title', x + 18, y + 17, 'RETRO CRT OS', { size: 14, color: 'amber', weight: 900, w: 220, zIndex: 901 }),
    node('CrtMenuItem', 'menu-crt-toggle', { x: x + 12, y: y + 50, w: 236, h: 26 }, { label: `CRT ${state.crtEnabled ? 'ON' : 'OFF'}`, zIndex: 902, action: action('crt.toggle') }),
    node('CrtMenuItem', 'menu-fullscreen', { x: x + 12, y: y + 78, w: 236, h: 26 }, { label: 'Full Screen', zIndex: 903, action: action('fullscreen.toggle') }),
  ]);
}

function buildContextMenu(state, geometry = DEFAULT_GEOMETRY) {
  if (!state.contextMenu?.open) return null;
  const { stageW, stageH, taskbarH } = geometryDims(geometry);
  const x = Math.max(8, Math.min(stageW - 198, state.contextMenu.x));
  const hasTarget = !!state.contextMenu.targetId;
  const canCreateHere = !state.contextMenu.parentId;
  const baseItems = [
    ...(hasTarget ? [node('CrtMenuItem', 'context-delete', { x, y: 0, w: 190, h: 27 }, { label: 'Delete', zIndex: 921, action: action('vfs.delete', { itemId: state.contextMenu.targetId }) })] : []),
    ...(canCreateHere ? [
      node('CrtMenuItem', 'context-create-text', { x, y: 0, w: 190, h: 27 }, { label: 'Create Text File', zIndex: 922, action: action('vfs.createText', { parentId: state.contextMenu.parentId }) }),
      node('CrtMenuItem', 'context-create-folder', { x, y: 0, w: 190, h: 27 }, { label: 'Create Folder', zIndex: 923, action: action('vfs.createFolder', { parentId: state.contextMenu.parentId }) }),
    ] : []),
    node('CrtMenuItem', 'context-cancel', { x, y: 0, w: 190, h: 27 }, { label: 'Cancel', zIndex: 924, action: action('context.cancel') }),
  ];
  const h = 15 + baseItems.length * 27;
  const safeY = Math.max(8, Math.min(stageH - taskbarH - h - 8, state.contextMenu.y));
  const adjustedItems = baseItems.map((item, index) => createCrtElement(item.type, {
    ...item.props,
    bounds: { ...item.props.bounds, y: safeY + 6 + index * 27 },
  }, ...childArray(item.props.children)));
  return node('CrtMenu', 'context-menu', { x, y: safeY, w: 190, h }, { zIndex: 920 }, adjustedItems);
}

function renderDesktopIcons(state) {
  return Object.values(state.desktopIcons || {}).map((icon) => node('CrtIcon', `desktop-icon-${icon.id}`, { x: icon.x, y: icon.y, w: 96, h: 86 }, {
    label: icon.label,
    icon: icon.icon,
    iconSrc: icon.iconSrc,
    selected: !!icon.selected,
    appId: icon.appId,
    fileId: icon.fileId,
    folderId: icon.folderId,
    iconId: icon.id,
    kind: 'desktop-icon',
    selectAction: action('desktopIcon.select', { iconId: icon.id }),
    action: action('desktopIcon.activate', { iconId: icon.id, appId: icon.appId, fileId: icon.fileId, folderId: icon.folderId }),
  }));
}

function buildAlert(state, geometry = DEFAULT_GEOMETRY) {
  if (!state.alertOpen) return null;
  const { stageW, stageH } = geometryDims(geometry);
  const w = Math.min(520, stageW - 80);
  const h = 188;
  const x = (stageW - w) / 2;
  const y = Math.max(80, (stageH - h) / 2);
  return node('CrtDialog', 'system-alert-dialog', { x, y, w, h }, { title: 'SYSTEM ALERT' }, [
    text('dialog-copy', x + 18, y + 55, 'Connection to North Gate relay is unstable. Continue current route?', { size: 15, wrap: true, lineHeight: 22, w: w - 36 }),
    button('dialog-close', { x: x + w - 40, y: y + 5, w: 34, h: 28 }, 'X', 'dialog.close'),
    button('dialog-cancel', { x: x + w - 210, y: y + h - 48, w: 92, h: 30 }, 'CANCEL', 'dialog.cancel'),
    button('dialog-confirm', { x: x + w - 108, y: y + h - 48, w: 92, h: 30 }, 'CONFIRM', 'dialog.confirm'),
  ]);
}

export function OsDemoScene({ state, geometry = DEFAULT_GEOMETRY }) {
  const { stageW, stageH, taskbarH } = geometryDims(geometry);
  const windows = Object.values(state.windows || {}).filter((win) => win.open && !win.minimized);
  windows.sort((a, b) => (a.id === state.activeId ? 1 : 0) - (b.id === state.activeId ? 1 : 0));
  const windowNodes = windows.map((win, index) => buildWindow(fitWindowToGeometry(win, geometry), state, (win.id === state.activeId ? 120 : 80) + index));
  const scene = node('CrtDesktop', 'crt-desktop-root', { x: 0, y: 0, w: stageW, h: stageH }, { geometry }, [
    node('CrtWallpaper', 'desktop-wallpaper', { x: 0, y: 0, w: stageW, h: stageH - taskbarH }, { src: '/assets/screen-background.png?v=screen-background' }),
    ...renderDesktopIcons(state),
    ...windowNodes,
    buildTaskbar(state, geometry),
    buildStartMenu(state, geometry),
    buildContextMenu(state, geometry),
    buildAlert(state, geometry),
  ].filter(Boolean));
  return applyHoverState(scene, state.hoverTargetId);
}

