import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../../state/osStore.js';
import { getSourceStageTransform } from '../../../ui/layout/sourceStageTransform.js';
import { validateScene } from '../../scene/validateScene.js';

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
  meter: '#bde7cb',
};
export const CRT_RENDERED_NODE_TYPES = Object.freeze([
  'CrtDesktop',
  'CrtWallpaper',
  'CrtWindow',
  'CrtTitlebar',
  'CrtPanel',
  'CrtFrame',
  'CrtButton',
  'CrtText',
  'CrtTextInput',
  'CrtIcon',
  'CrtMenu',
  'CrtMenuItem',
  'CrtTaskbar',
  'CrtTaskButton',
  'CrtList',
  'CrtListItem',
  'CrtImage',
  'CrtCanvasSlot',
  'CrtRect',
  'CrtDivider',
  'CrtDialog',
]);
export const CRT_RENDERER_DOCUMENTED_NOOP_NODE_TYPES = Object.freeze(['CrtDesktop', 'CrtPanel', 'CrtList']);
const FONT = "'IBM Plex Mono', Consolas, monospace";
const DISPLAY = "'Tiny5', 'IBM Plex Mono', monospace";
const DEFAULT_GEOMETRY = {
  sourceWidth: CRT_STAGE_WIDTH,
  sourceHeight: CRT_STAGE_HEIGHT,
  stageWidth: CRT_STAGE_WIDTH,
  stageHeight: CRT_STAGE_HEIGHT,
  taskbarHeight: TASKBAR_HEIGHT,
};
let slotCanvas;
let slotContext;

function color(token) {
  if (token == null || token === '') throw new Error('CRT renderer received an empty color token');
  if (C[token]) return C[token];
  if (/^(#|rgb\(|rgba\(|hsl\(|hsla\()/.test(String(token))) return token;
  throw new Error(`Unknown CRT color token: ${token}`);
}

function text(
  ctx,
  value,
  x,
  y,
  { size = 15, color: colorToken = 'text', weight = 600, family = FONT, align = 'left', baseline = 'top', maxWidth } = {},
) {
  ctx.fillStyle = color(colorToken);
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(String(value ?? ''), x, y, maxWidth);
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, options = {}) {
  const words = String(value ?? '').split(/\s+/).filter(Boolean);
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

function line(ctx, x1, y1, x2, y2, stroke = C.borderDim, width = 1) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rect(ctx, x, y, w, h, fill, stroke = C.borderDim, width = 2) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (stroke && width > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
  }
}

function drawCoverImage(ctx, image, x, y, w, h) {
  const sw = image.naturalWidth || image.width;
  const sh = image.naturalHeight || image.height;
  if (!sw || !sh) return;
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function getImage(options, src) {
  return options?.images?.get?.(src) || options?.images?.[src] || null;
}

function drawWallpaper(ctx, node, options) {
  if (!node.src) throw new Error(`CrtWallpaper ${node.id} requires src`);
  const image = getImage(options, node.src);
  if (image) {
    drawCoverImage(ctx, image, node.bounds.x, node.bounds.y, node.bounds.w, node.bounds.h);
    ctx.fillStyle = 'rgba(2, 8, 7, 0.42)';
    ctx.fillRect(node.bounds.x, node.bounds.y, node.bounds.w, node.bounds.h);
    const vignette = ctx.createRadialGradient(
      node.bounds.x + node.bounds.w * 0.5,
      node.bounds.h * 0.45,
      120,
      node.bounds.x + node.bounds.w * 0.5,
      node.bounds.h * 0.45,
      node.bounds.w * 0.72,
    );
    vignette.addColorStop(0, 'rgba(5, 16, 12, 0.06)');
    vignette.addColorStop(0.62, 'rgba(5, 16, 12, 0.30)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
    ctx.fillStyle = vignette;
    ctx.fillRect(node.bounds.x, node.bounds.y, node.bounds.w, node.bounds.h);
    return;
  }
  ctx.fillStyle = C.bg;
  ctx.fillRect(node.bounds.x, node.bounds.y, node.bounds.w, node.bounds.h);
}

function drawIcon(ctx, node, options) {
  const { x, y } = node.bounds;
  const hot = node.selected || node.hovered;
  if (hot) rect(ctx, x, y, 96, 86, 'rgba(11,37,79,.62)', node.selected ? C.amber : C.green, 1.5);
  ctx.shadowColor = C.black;
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 4;
  rect(ctx, x + 27, y + 6, 42, 38, '#13241f', hot ? C.amber : C.borderDim, 2);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  const image = getImage(options, node.iconSrc);
  if (image) {
    ctx.drawImage(image, x + 35, y + 13, 26, 26);
  } else if (node.icon) {
    text(ctx, node.icon, x + 48, y + 25, { size: 17, color: 'amber', align: 'center', baseline: 'middle', weight: 900 });
  } else {
    throw new Error(`CrtIcon ${node.id} requires loaded iconSrc or icon`);
  }
  if (node.selected) rect(ctx, x + 5, y + 50, 86, 32, '#0a2247', null, 0);
  ctx.fillStyle = C.black;
  wrapText(ctx, node.label, x + 50, y + 55, 88, 13, {
    size: 11,
    color: C.black,
    align: 'center',
    weight: 900,
  });
  wrapText(ctx, node.label, x + 48, y + 53, 88, 13, {
    size: 11,
    color: node.selected ? '#f4e7a2' : 'text',
    align: 'center',
    weight: 900,
  });
}

function drawWindowShell(ctx, node) {
  const b = node.bounds;
  ctx.shadowColor = C.black;
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = node.active ? 6 : 5;
  ctx.shadowOffsetY = node.active ? 6 : 5;
  rect(ctx, b.x, b.y, b.w, b.h, C.panel, node.active ? C.amber : C.border, 2.5);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawTitlebar(ctx, node) {
  const b = node.bounds;
  const gradient = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  gradient.addColorStop(0, C.titleHi);
  gradient.addColorStop(1, C.title);
  ctx.fillStyle = gradient;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  line(ctx, b.x - 2, b.y + b.h, b.x + b.w + 2, b.y + b.h, C.border, 2);
  text(ctx, '[]', b.x + 8, b.y + 5, { size: 13, color: 'border' });
  text(ctx, node.title, b.x + 33, b.y + 3, { size: 16, color: 'amber', weight: 800, maxWidth: b.w - 128 });
}

function drawButtonNode(ctx, node) {
  const b = node.bounds;
  const label = node.label;
  if (node.id?.startsWith?.('minimize-') || node.id?.startsWith?.('maximize-') || node.id?.startsWith?.('close-')) {
    rect(ctx, b.x, b.y, b.w, b.h, '#142018', C.border, 1.5);
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2, { size: label === '_' ? 14 : 12, color: 'amber', align: 'center', baseline: 'middle', weight: 900 });
    return;
  }
  if (node.kind === 'resize') return;
  const hot = node.active || node.hovered;
  rect(ctx, b.x, b.y, b.w, b.h, '#08110d', hot ? C.green : C.borderDim, hot ? 2.5 : 1.5);
  text(ctx, label, b.x + 10, b.y + b.h / 2, {
    size: 14,
    color: hot ? 'amber' : (node.color || 'text'),
    baseline: 'middle',
    maxWidth: b.w - 20,
  });
  text(ctx, '›', b.x + b.w - 14, b.y + b.h / 2, { size: 18, color: hot ? 'green' : 'dim', align: 'center', baseline: 'middle' });
}

function drawFrameNode(ctx, node) {
  const b = node.bounds;
  rect(ctx, b.x, b.y, b.w, b.h, 'rgba(2,8,7,.84)', C.borderDim, 2);
  if (node.title) {
    line(ctx, b.x, b.y + 28, b.x + b.w, b.y + 28, C.borderDim, 1);
    text(ctx, node.title, b.x + 9, b.y + 7, { size: 15, color: 'amber', weight: 800, maxWidth: b.w - 18 });
    if (node.right) text(ctx, node.right, b.x + b.w - 9, b.y + 7, { size: 14, color: 'green', weight: 800, align: 'right', maxWidth: b.w / 2 });
  }
}

function drawInputNode(ctx, node) {
  const b = node.bounds;
  const fill = node.fill ? color(node.fill) : (node.multiline ? '#f1edd1' : '#d2dbd0');
  const textColor = node.color ? color(node.color) : '#07100d';
  rect(ctx, b.x, b.y, b.w, b.h, fill, node.stroke ? color(node.stroke) : C.borderDim, node.strokeWidth ?? 2);
  const value = node.value.length > 0 ? node.value : (node.placeholder ?? '');
  const options = { size: node.size || 14, color: textColor, weight: node.weight || 900, family: node.family, baseline: 'middle', maxWidth: b.w - 20 };
  if (node.multiline) wrapText(ctx, value, b.x + 12, b.y + 12, b.w - 24, node.lineHeight || 22, { ...options, baseline: 'top' });
  else text(ctx, value, b.x + 10, b.y + b.h / 2, options);
}

function drawRectNode(ctx, node) {
  const b = node.bounds;
  rect(ctx, b.x, b.y, b.w, b.h, node.fill ? color(node.fill) : C.panel2, node.stroke ? color(node.stroke) : C.borderDim, node.strokeWidth ?? 1);
  if (node.value != null) {
    ctx.fillStyle = C.meter;
    ctx.fillRect(b.x + 1, b.y + 1, Math.max(0, b.w - 2) * Number(node.value), Math.max(0, b.h - 2));
  }
}

function drawBodyStatusSlot(ctx, b) {
  ctx.fillStyle = C.green;
  const blocks = [[2,0,3], [1,1,5], [0,2,7], [2,3,3], [1,4,1], [5,4,1], [0,5,2], [5,5,2]];
  for (const [bx, by, bw] of blocks) ctx.fillRect(b.x + bx * 15, b.y + by * 18, bw * 14, 16);
}

function drawMapSlot(ctx, b) {
  rect(ctx, b.x, b.y, b.w, b.h, '#050b0a', C.borderDim, 2);
  for (let gx = 0; gx < 12; gx += 1) {
    for (let gy = 0; gy < 6; gy += 1) {
      rect(ctx, b.x + 8 + gx * ((b.w - 18) / 12), b.y + 8 + gy * ((b.h - 18) / 6), (b.w - 24) / 12, (b.h - 24) / 6, 'rgba(156,255,87,.025)', '#38443d', 1);
    }
  }
  line(ctx, b.x + b.w * 0.2, b.y, b.x + b.w * 0.76, b.y + b.h, '#8a9689', 7);
  line(ctx, b.x + b.w * 0.46, b.y, b.x + b.w * 0.26, b.y + b.h, '#4c5850', 6);
  [['NORTH GATE', .21, .12], ['ECLIPSE CAFE', .73, .18], ['YOU', .50, .42], ['DEX', .11, .55], ['DATA STORE', .75, .42]].forEach(([label, mx, my]) => {
    const tx = b.x + b.w * mx; const ty = b.y + b.h * my;
    rect(ctx, tx, ty, label === 'YOU' ? 54 : 112, 28, C.panel2, C.border, 2);
    text(ctx, label, tx + 8, ty + 7, { size: 12, color: label === 'YOU' ? '#fff' : 'amber', weight: 900 });
  });
}

function drawFrameSlot(ctx, b, frame) {
  rect(ctx, b.x, b.y, b.w, b.h, '#000', C.borderDim, 2);
  if (frame?.screen?.length) {
    if (!slotCanvas) {
      slotCanvas = document.createElement('canvas');
      slotContext = slotCanvas.getContext('2d', { alpha: false });
    }
    if (slotCanvas.width !== frame.width || slotCanvas.height !== frame.height) {
      slotCanvas.width = frame.width;
      slotCanvas.height = frame.height;
    }
    slotContext.putImageData(new ImageData(frame.screen, frame.width, frame.height), 0, 0);
    const scale = Math.min((b.w - 8) / frame.width, (b.h - 8) / frame.height);
    const dw = frame.width * scale;
    const dh = frame.height * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(slotCanvas, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = true;
  } else {
    text(ctx, 'DOOM', b.x + 16, b.y + 20, { size: 34, color: 'amber', weight: 900 });
    wrapText(
      ctx,
      'Embedded wasm-doom is ready. Press START in the live window to boot single-player DOOM.',
      b.x + 16,
      b.y + 76,
      b.w - 32,
      24,
      { size: 15 },
    );
  }
}

function drawCanvasSlot(ctx, node, options) {
  const b = node.bounds;
  if (node.slot === 'body-status') drawBodyStatusSlot(ctx, b);
  else if (node.slot === 'night-city-map') drawMapSlot(ctx, b);
  else if (node.slot === 'doom-frame') drawFrameSlot(ctx, b, options?.slots?.doomFrame);
}

function drawTaskbarNode(ctx, node) {
  const b = node.bounds;
  const gradient = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  gradient.addColorStop(0, '#b8c3b8');
  gradient.addColorStop(.52, '#879487');
  gradient.addColorStop(1, '#536057');
  ctx.fillStyle = gradient;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  line(ctx, b.x, b.y + 1, b.x + b.w, b.y + 1, '#cbd8cb', 1);
}

function drawTaskButton(ctx, node) {
  const b = node.bounds;
  const hot = node.active || node.hovered;
  rect(ctx, b.x, b.y, b.w, b.h, hot ? C.title : C.task, '#111', hot ? 2.5 : 2);
  text(ctx, node.label, b.x + 14, b.y + 7, { size: 13, color: hot ? 'amber' : '#07100d', weight: 900, maxWidth: b.w - 20 });
}

function drawMenuNode(ctx, node) {
  const b = node.bounds;
  rect(ctx, b.x, b.y, b.w, b.h, C.task, '#111', 2);
  if (node.id === 'start-menu') {
    rect(ctx, b.x + 8, b.y + 8, b.w - 16, 34, C.title, C.title, 1);
  }
}

function drawMenuItem(ctx, node) {
  const b = node.bounds;
  if (node.hovered) rect(ctx, b.x + 3, b.y + 2, b.w - 6, b.h - 4, 'rgba(11,37,79,.38)', C.green, 1.5);
  text(ctx, node.label, b.x + 10, b.y + 6, { size: 14, color: node.hovered ? 'amber' : '#07100d', weight: 900, maxWidth: b.w - 20 });
}

function drawImageNode(ctx, node, options) {
  const image = getImage(options, node.src);
  const b = node.bounds;
  rect(ctx, b.x, b.y, b.w, b.h, '#08232c', '#284c54', 2);
  if (image) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    ctx.clip();
    drawCoverImage(ctx, image, b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    ctx.restore();
  } else {
    throw new Error(`CrtImage ${node.id} requires loaded src ${node.src}`);
  }
}

function drawDialog(ctx, node, options) {
  const geometry = options?.geometry || DEFAULT_GEOMETRY;
  const stageW = geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH;
  const stageH = geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, stageW, stageH);
  const b = node.bounds;
  rect(ctx, b.x, b.y, b.w, b.h, '#0b1712', C.border, 3);
  rect(ctx, b.x + 3, b.y + 3, b.w - 6, 32, C.title, C.title, 1);
  text(ctx, node.title, b.x + 14, b.y + 11, { size: 15, color: 'amber', weight: 900 });
}

function drawNodeSelf(ctx, node, options) {
  switch (node.type) {
    case 'CrtDesktop':
    case 'CrtPanel':
    case 'CrtList':
      break;
    case 'CrtWallpaper':
      drawWallpaper(ctx, node, options);
      break;
    case 'CrtIcon':
      drawIcon(ctx, node, options);
      break;
    case 'CrtWindow':
      drawWindowShell(ctx, node);
      break;
    case 'CrtTitlebar':
      drawTitlebar(ctx, node);
      break;
    case 'CrtButton':
      drawButtonNode(ctx, node);
      break;
    case 'CrtTaskButton':
      drawTaskButton(ctx, node);
      break;
    case 'CrtTaskbar':
      drawTaskbarNode(ctx, node);
      break;
    case 'CrtFrame':
      drawFrameNode(ctx, node);
      break;
    case 'CrtText':
      if (node.wrap) {
        wrapText(ctx, node.text, node.bounds.x, node.bounds.y, node.bounds.w, node.lineHeight || Math.round((node.size || 15) * 1.35), node);
      } else {
        const anchorX = node.align === 'right'
          ? node.bounds.x + node.bounds.w
          : node.align === 'center'
            ? node.bounds.x + node.bounds.w / 2
            : node.bounds.x;
        text(ctx, node.text, anchorX, node.bounds.y, node);
      }
      break;
    case 'CrtTextInput':
      drawInputNode(ctx, node);
      break;
    case 'CrtCanvasSlot':
      drawCanvasSlot(ctx, node, options);
      break;
    case 'CrtRect':
      drawRectNode(ctx, node);
      break;
    case 'CrtDivider':
      line(ctx, node.bounds.x, node.bounds.y, node.bounds.x + node.bounds.w, node.bounds.y, node.stroke ? color(node.stroke) : C.borderDim, node.strokeWidth || 1);
      break;
    case 'CrtMenu':
      drawMenuNode(ctx, node);
      break;
    case 'CrtMenuItem':
      drawMenuItem(ctx, node);
      break;
    case 'CrtImage':
      drawImageNode(ctx, node, options);
      break;
    case 'CrtListItem':
      text(ctx, node.label, node.bounds.x, node.bounds.y + 3, { size: 15, color: 'text', weight: 800, maxWidth: node.bounds.w });
      break;
    case 'CrtDialog':
      drawDialog(ctx, node, options);
      break;
    default:
      throw new Error(`CRT renderer has no renderer for ${node.type}`);
  }
}

function renderNode(ctx, node, options) {
  if (!node || node.hidden) return;
  drawNodeSelf(ctx, node, options);
  const children = [...(node.children || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
  if (node.type === 'CrtWindow') {
    const body = { x: node.bounds.x + 10, y: node.bounds.y + 37, w: node.bounds.w - 20, h: node.bounds.h - 47 };
    const nonShell = children.filter((child) => !['CrtTitlebar'].includes(child.type) && !child.id?.startsWith('resize-'));
    const shell = children.filter((child) => ['CrtTitlebar'].includes(child.type) || child.id?.startsWith('resize-'));
    ctx.save();
    ctx.beginPath();
    ctx.rect(body.x, body.y, body.w, body.h);
    ctx.clip();
    nonShell.forEach((child) => renderNode(ctx, child, options));
    ctx.restore();
    shell.forEach((child) => renderNode(ctx, child, options));
    return;
  }
  children.forEach((child) => renderNode(ctx, child, options));
}

export function drawSceneToCanvas(ctx, scene, options = {}) {
  const geometry = options.geometry || DEFAULT_GEOMETRY;
  const stageW = geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH;
  const stageH = geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT;
  const transform = getSourceStageTransform(geometry);
  const validation = options.validate === false ? { passed: true } : validateScene(scene);
  if (!validation.passed) {
    throw new Error(`Invalid CRT scene: ${validation.errors.map((e) => `${e.id || '?'} ${e.message}`).join('; ')}`);
  }
  ctx.save();
  ctx.clearRect(0, 0, stageW, stageH);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, stageW, stageH);
  ctx.translate(transform.offsetX, transform.offsetY);
  ctx.scale(transform.scale, transform.scale);
  renderNode(ctx, scene, options);
  ctx.restore();
}
