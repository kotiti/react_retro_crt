import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, ICONS, TASKBAR_HEIGHT } from '../../state/osStore.js';
import { drawSceneToCanvas } from '../../framework/renderers/crt/CrtCanvasRenderer.js';
import { getDoomFrame } from '../../runtime/doomFrameBuffer.js';

const PLAYER_PROFILE_SRC = '/assets/player-profile.png?v=example-profile-picture';
const SCREEN_BACKGROUND_SRC = '/assets/screen-background.png?v=screen-background';
const DEFAULT_GEOMETRY = {
  sourceWidth: CRT_STAGE_WIDTH,
  sourceHeight: CRT_STAGE_HEIGHT,
  stageWidth: CRT_STAGE_WIDTH,
  stageHeight: CRT_STAGE_HEIGHT,
  taskbarHeight: TASKBAR_HEIGHT,
};

const imageCache = new Map();
let lastAssetStatus = { ready: false, reason: 'not-started' };

function geometryValues(geometry = DEFAULT_GEOMETRY) {
  return {
    stageW: geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH,
    stageH: geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT,
    taskbarH: geometry.taskbarHeight || TASKBAR_HEIGHT,
  };
}

function loadImage(src) {
  if (!src) return Promise.resolve({ ready: false, src, reason: 'missing-src' });
  const cached = imageCache.get(src);
  if (cached?.promise) return cached.promise;
  const promise = new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      imageCache.set(src, { ready: true, image, promise: Promise.resolve({ ready: true, src, width: image.naturalWidth, height: image.naturalHeight }) });
      resolve({ ready: true, src, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      const status = { ready: false, src, reason: 'missing-or-error' };
      imageCache.set(src, { ready: false, promise: Promise.resolve(status) });
      resolve(status);
    };
    image.src = src;
  });
  imageCache.set(src, { ready: false, promise });
  return promise;
}

function getImage(src) {
  const cached = imageCache.get(src);
  return cached?.ready ? cached.image : null;
}

export function preloadCanvasAssets() {
  if (typeof window === 'undefined') {
    lastAssetStatus = { ready: false, reason: 'server' };
    return Promise.resolve(lastAssetStatus);
  }
  const sources = [PLAYER_PROFILE_SRC, SCREEN_BACKGROUND_SRC, ...Object.values(ICONS)];
  return Promise.all(sources.map(loadImage)).then((items) => {
    const failed = items.filter((item) => !item.ready);
    lastAssetStatus = { ready: failed.length === 0, reason: failed.length ? 'partial' : 'loaded', items, failed };
    return lastAssetStatus;
  });
}

export function getCanvasAssetStatus() {
  return lastAssetStatus;
}

export function drawSceneCanvas(ctx, scene, geometry = DEFAULT_GEOMETRY) {
  geometryValues(geometry);
  drawSceneToCanvas(ctx, scene, {
    geometry,
    images: { get: getImage },
    slots: { doomFrame: getDoomFrame() },
  });
}

