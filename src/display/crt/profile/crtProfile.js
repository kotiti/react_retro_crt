import defaultProfileJson from '../profiles/default.crt-profile.json';
import debugFlatJson from '../profiles/debug-flat.crt-profile.json';
import classic4x3Json from '../profiles/classic-4x3.crt-profile.json';
import wide2x1Json from '../profiles/wide-2x1.crt-profile.json';

export const CRT_PROFILE_SCHEMA_ID = 'cli-ux.crt-profile.v1';
export const DEFAULT_PROFILE_ID = defaultProfileJson.id;

export const PRESET_PROFILES = Object.freeze([
  defaultProfileJson,
  debugFlatJson,
  classic4x3Json,
  wide2x1Json,
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const DEFAULT_PROFILE = clone(defaultProfileJson);

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function mergeDeep(base, patch) {
  const output = clone(base);
  if (!isObject(patch)) return output;
  for (const [key, value] of Object.entries(patch)) {
    if (isObject(value) && isObject(output[key])) output[key] = mergeDeep(output[key], value);
    else output[key] = clone(value);
  }
  return output;
}

function clamp(value, min, max, defaultValue) {
  const number = Number(value);
  if (!Number.isFinite(number)) return defaultValue;
  return Math.max(min, Math.min(max, number));
}

function normalizeHex(value, defaultValue = '#000000') {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())) return value.trim();
  return defaultValue;
}

function aspectDimensions(screen) {
  const baseHeight = clamp(screen.baseHeight, 360, 2160, DEFAULT_PROFILE.screen.baseHeight);
  const aspect = String(screen.aspect || '16:9');
  if (aspect === '4:3') return { width: Math.round(baseHeight * 4 / 3), height: baseHeight };
  if (aspect === '2:1') return { width: Math.round(baseHeight * 2), height: baseHeight };
  if (aspect === 'custom') return {
    width: clamp(screen.baseWidth, 640, 3840, DEFAULT_PROFILE.screen.baseWidth),
    height: baseHeight,
  };
  return { width: Math.round(baseHeight * 16 / 9), height: baseHeight };
}

export function normalizeCrtProfile(input = {}) {
  const merged = mergeDeep(DEFAULT_PROFILE, input);
  const dims = aspectDimensions(merged.screen);
  const normalized = {
    ...merged,
    schemaId: CRT_PROFILE_SCHEMA_ID,
    schemaVersion: 1,
    id: String(merged.id || DEFAULT_PROFILE.id),
    label: String(merged.label || merged.id || DEFAULT_PROFILE.label),
    screen: {
      ...merged.screen,
      aspect: ['16:9', '4:3', '2:1', 'custom'].includes(merged.screen.aspect) ? merged.screen.aspect : '16:9',
      baseWidth: dims.width,
      baseHeight: dims.height,
      sizingMode: ['fixed', 'fluid'].includes(merged.screen.sizingMode) ? merged.screen.sizingMode : 'fixed',
      fit: ['contain', 'cover-height', 'cover-width', 'stretch-debug'].includes(merged.screen.fit) ? merged.screen.fit : 'contain',
      safePadding: {
        x: clamp(merged.screen.safePadding?.x, 0, 240, DEFAULT_PROFILE.screen.safePadding.x),
        y: clamp(merged.screen.safePadding?.y, 0, 240, DEFAULT_PROFILE.screen.safePadding.y),
      },
      overscan: clamp(merged.screen.overscan, 0, 0.18, DEFAULT_PROFILE.screen.overscan),
      zoom: clamp(merged.screen.zoom, 0.75, 1.25, DEFAULT_PROFILE.screen.zoom),
      fillHeight: Boolean(merged.screen.fillHeight),
      taskbarHeight: clamp(merged.screen.taskbarHeight, 32, 96, DEFAULT_PROFILE.screen.taskbarHeight),
    },
    distortion: {
      enabled: merged.distortion.enabled !== false,
      curvature: clamp(merged.distortion.curvature, 0, 0.55, DEFAULT_PROFILE.distortion.curvature),
      frameSize: clamp(merged.distortion.frameSize, 0, 0.09, DEFAULT_PROFILE.distortion.frameSize),
      edgeRoundness: clamp(merged.distortion.edgeRoundness, 0, 0.12, DEFAULT_PROFILE.distortion.edgeRoundness),
      edgeSoftness: clamp(merged.distortion.edgeSoftness, 0, 0.4, DEFAULT_PROFILE.distortion.edgeSoftness),
    },
    phosphor: {
      scanline: clamp(merged.phosphor.scanline, 0, 0.45, DEFAULT_PROFILE.phosphor.scanline),
      mask: clamp(merged.phosphor.mask, 0, 0.35, DEFAULT_PROFILE.phosphor.mask),
      maskType: ['none', 'slot', 'shadow', 'aperture'].includes(merged.phosphor.maskType) ? merged.phosphor.maskType : 'slot',
      pixelSharpness: clamp(merged.phosphor.pixelSharpness, 0, 1, DEFAULT_PROFILE.phosphor.pixelSharpness),
      rasterization: clamp(merged.phosphor.rasterization, 0, 0.35, DEFAULT_PROFILE.phosphor.rasterization),
    },
    color: {
      brightness: clamp(merged.color.brightness, 0.4, 1.8, DEFAULT_PROFILE.color.brightness),
      contrast: clamp(merged.color.contrast, 0.4, 1.8, DEFAULT_PROFILE.color.contrast),
      saturation: clamp(merged.color.saturation, 0, 1.8, DEFAULT_PROFILE.color.saturation),
      temperature: clamp(merged.color.temperature, -1, 1, DEFAULT_PROFILE.color.temperature),
      overlay: normalizeHex(merged.color.overlay, DEFAULT_PROFILE.color.overlay),
      overlayOpacity: clamp(merged.color.overlayOpacity, 0, 0.6, DEFAULT_PROFILE.color.overlayOpacity),
      gamma: clamp(merged.color.gamma, 0.55, 1.8, DEFAULT_PROFILE.color.gamma),
    },
    optics: {
      bloom: clamp(merged.optics.bloom, 0, 0.65, DEFAULT_PROFILE.optics.bloom),
      chroma: clamp(merged.optics.chroma, 0, 0.006, DEFAULT_PROFILE.optics.chroma),
      vignette: clamp(merged.optics.vignette, 0, 1, DEFAULT_PROFILE.optics.vignette),
      glare: clamp(merged.optics.glare, 0, 0.5, DEFAULT_PROFILE.optics.glare),
      frameShininess: clamp(merged.optics.frameShininess, 0, 0.5, DEFAULT_PROFILE.optics.frameShininess),
      glowingLine: clamp(merged.optics.glowingLine, 0, 0.12, DEFAULT_PROFILE.optics.glowingLine),
    },
    motion: {
      staticNoise: clamp(merged.motion.staticNoise, 0, 0.5, DEFAULT_PROFILE.motion.staticNoise),
      jitter: clamp(merged.motion.jitter, 0, 0.25, DEFAULT_PROFILE.motion.jitter),
      jitterX: clamp(merged.motion.jitterX, 0, 3, DEFAULT_PROFILE.motion.jitterX),
      jitterY: clamp(merged.motion.jitterY, 0, 3, DEFAULT_PROFILE.motion.jitterY),
      flicker: clamp(merged.motion.flicker, 0, 0.2, DEFAULT_PROFILE.motion.flicker),
      lag: clamp(merged.motion.lag, 0, 0.85, DEFAULT_PROFILE.motion.lag),
      effectsFpsCap: clamp(merged.motion.effectsFpsCap, 15, 60, DEFAULT_PROFILE.motion.effectsFpsCap),
    },
    cursor: {
      mode: ['native', 'crt-shader'].includes(merged.cursor.mode) ? merged.cursor.mode : 'crt-shader',
      style: ['native', 'old-win-arrow', 'crosshair', 'block'].includes(merged.cursor.style) ? merged.cursor.style : 'old-win-arrow',
      scale: clamp(merged.cursor.scale, 0.5, 2.5, DEFAULT_PROFILE.cursor.scale),
      hideNativeInsideScreen: Boolean(merged.cursor.hideNativeInsideScreen),
    },
    cabinet: {
      enabled: Boolean(merged.cabinet.enabled),
      type: ['none', 'simple-three'].includes(merged.cabinet.type) ? merged.cabinet.type : 'simple-three',
      bezelSize: clamp(merged.cabinet.bezelSize, 0, 0.18, DEFAULT_PROFILE.cabinet.bezelSize),
      depth: clamp(merged.cabinet.depth, 0, 0.5, DEFAULT_PROFILE.cabinet.depth),
      roundness: clamp(merged.cabinet.roundness, 0, 0.16, DEFAULT_PROFILE.cabinet.roundness),
      material: String(merged.cabinet.material || DEFAULT_PROFILE.cabinet.material),
    },
  };
  return normalized;
}

export function profileToRuntimeGeometry(profile = DEFAULT_PROFILE, viewport = {}) {
  const normalized = normalizeCrtProfile(profile);
  const baseWidth = normalized.screen.baseWidth;
  const baseHeight = normalized.screen.baseHeight;
  const availableWidth = Math.max(1, (viewport.width ?? (typeof window !== 'undefined' ? window.innerWidth : baseWidth)) - normalized.screen.safePadding.x);
  const availableHeight = Math.max(1, (viewport.height ?? (typeof window !== 'undefined' ? window.innerHeight : baseHeight)) - normalized.screen.safePadding.y);
  const aspectRatio = baseWidth / baseHeight;
  let width = baseWidth;
  let height = baseHeight;

  if (normalized.screen.sizingMode === 'fluid') {
    const fitHeight = Math.min(availableHeight, availableWidth / aspectRatio);
    height = Math.round(clamp(fitHeight, 540, 1440, baseHeight));
    width = Math.round(height * aspectRatio);
  }

  const contain = Math.min(availableWidth / width, availableHeight / height);
  const coverHeight = availableHeight / height;
  const coverWidth = availableWidth / width;
  const baseScale = normalized.screen.fit === 'cover-height' || normalized.screen.fillHeight
    ? coverHeight
    : normalized.screen.fit === 'cover-width'
      ? coverWidth
      : contain;
  const scale = Math.max(0.1, baseScale * normalized.screen.zoom);
  const cssVars = {
    '--stage-w': `${width}px`,
    '--stage-h': `${height}px`,
    '--taskbar-h': `${normalized.screen.taskbarHeight}px`,
  };
  return {
    profile: normalized,
    sourceWidth: width,
    sourceHeight: height,
    stageWidth: width,
    stageHeight: height,
    taskbarHeight: normalized.screen.taskbarHeight,
    aspectRatio,
    scale,
    fit: normalized.screen.fit,
    cssVars,
    crtConfig: {
      stageWidth: width,
      stageHeight: height,
      sourceWidth: width,
      sourceHeight: height,
      curvature: normalized.distortion.enabled ? normalized.distortion.curvature : 0,
      frameSize: normalized.distortion.enabled ? normalized.distortion.frameSize + normalized.screen.overscan * 0.18 : 0,
      edgeRoundness: normalized.distortion.enabled ? normalized.distortion.edgeRoundness : 0,
      edgeSoftness: normalized.distortion.enabled ? normalized.distortion.edgeSoftness : 0,
      matteX: normalized.distortion.enabled ? clamp(normalized.screen.overscan + normalized.distortion.frameSize * 0.25, 0.018, 0.065, 0.04) : 0,
      matteY: normalized.distortion.enabled ? clamp(normalized.screen.overscan * 0.72 + normalized.distortion.frameSize * 0.18, 0.014, 0.05, 0.032) : 0,
      scanline: normalized.phosphor.scanline,
      mask: normalized.phosphor.mask,
      bloom: normalized.optics.bloom,
      chroma: normalized.optics.chroma,
      vignette: normalized.optics.vignette,
    },
  };
}

export function setPathValue(object, path, value) {
  const keys = Array.isArray(path) ? path : String(path).split('.');
  const output = clone(object);
  let cursor = output;
  keys.slice(0, -1).forEach((key) => {
    cursor[key] = isObject(cursor[key]) ? { ...cursor[key] } : {};
    cursor = cursor[key];
  });
  cursor[keys[keys.length - 1]] = value;
  return output;
}

export function parseProfileJson(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) throw new Error('CRT profile JSON is empty.');
    const parsed = JSON.parse(trimmed);
    return parsed?.profile && isObject(parsed.profile) ? parsed.profile : parsed;
  }
  return value?.profile && isObject(value.profile) ? value.profile : value;
}

export function defaultCrtProfile() {
  return normalizeCrtProfile(DEFAULT_PROFILE);
}
