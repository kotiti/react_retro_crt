import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useOsStore } from '../../state/osStore.js';
import { getCrtRuntimeGeometry, useCrtProfileStore } from './profile/crtProfileStore.js';

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragmentShader = `
precision highp float;
uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform vec2 uSourceResolution;
uniform float uTime;
uniform float uCurvature;
uniform float uFrameSize;
uniform float uEdgeSoftness;
uniform vec2 uMatteInset;
uniform float uScanline;
uniform float uMask;
uniform float uBloom;
uniform float uChroma;
uniform float uVignette;
uniform float uBrightness;
uniform float uContrast;
uniform float uSaturation;
uniform float uGamma;
uniform vec3 uOverlayColor;
uniform float uOverlayOpacity;
uniform float uGlare;
uniform float uStaticNoise;
uniform float uJitter;
uniform vec2 uJitterDisplacement;
uniform float uFlicker;
uniform float uGlowingLine;
uniform float uCursorScale;
uniform float uCursorStyle;
uniform vec2 uCursorSource;
uniform float uCursorVisible;
uniform float uCursorDown;
uniform float uCursorHover;
uniform sampler2D uCursorArrowTexture;
uniform sampler2D uCursorHandTexture;
varying vec2 vUv;

float rand(vec2 co){
  return fract(sin(dot(co.xy, vec2(12.9898,78.233)) + uTime * 17.17) * 43758.5453);
}

vec2 distortCoordinates(vec2 uv) {
  vec2 jitterUv = uv;
  if (uJitter > 0.0001) {
    jitterUv += vec2(
      sin(uTime * 29.0 + uv.y * 61.0) * uJitterDisplacement.x,
      cos(uTime * 23.0 + uv.x * 47.0) * uJitterDisplacement.y
    ) * uJitter / max(uSourceResolution, vec2(1.0));
  }
  float coverCompensation = clamp(uCurvature * 0.3 + uFrameSize * 1.8, 0.0, 0.18);
  vec2 compensatedUv = (jitterUv - 0.5) * (1.0 - coverCompensation) + 0.5;
  vec2 padded = compensatedUv * (1.0 + uFrameSize * 2.0) - uFrameSize;
  vec2 cc = padded - 0.5;
  float distortion = dot(cc, cc) * uCurvature;
  return padded + cc * (1.0 + distortion) * distortion;
}

float contentBlend(vec2 sourceUv) {
  float softness = clamp(0.003 + uEdgeSoftness * 0.035, 0.003, 0.024);
  float xMask = smoothstep(0.0 - softness, 0.0 + softness, sourceUv.x)
    * (1.0 - smoothstep(1.0 - softness, 1.0 + softness, sourceUv.x));
  float yMask = smoothstep(0.0 - softness, 0.0 + softness, sourceUv.y)
    * (1.0 - smoothstep(1.0 - softness, 1.0 + softness, sourceUv.y));
  return clamp(xMask * yMask, 0.0, 1.0);
}

vec2 layerToSourceUv(vec2 layerUv) {
  vec2 contentSize = max(vec2(0.01), vec2(1.0) - uMatteInset * 2.0);
  return (layerUv - uMatteInset) / contentSize;
}


vec3 readCrt(vec2 uv) {
  vec2 safeUv = clamp(uv, 0.0, 1.0);
  float offset = uChroma;
  float r = texture2D(uTexture, clamp(safeUv + vec2(offset, 0.0), 0.0, 1.0)).r;
  float g = texture2D(uTexture, safeUv).g;
  float b = texture2D(uTexture, clamp(safeUv - vec2(offset, 0.0), 0.0, 1.0)).b;
  return vec3(r, g, b);
}

vec4 cursorPixel(vec2 sourceUv) {
  if (uCursorVisible < 0.5) return vec4(0.0);
  vec2 cursorSpace = vec2(sourceUv.x * uSourceResolution.x, (1.0 - sourceUv.y) * uSourceResolution.y);
  vec2 p = (cursorSpace - uCursorSource) / max(uCursorScale, 0.25);

  if (uCursorStyle < 1.5) {
    float isHand = step(0.5, uCursorHover);
    vec2 spriteSize = mix(vec2(48.0, 64.0), vec2(64.0, 64.0), isHand);
    vec2 hotspot = mix(vec2(9.0, 9.0), vec2(29.0, 4.0), isHand);
    vec2 local = p + hotspot;
    float inSprite = step(0.0, local.x) * step(0.0, local.y) * step(local.x, spriteSize.x) * step(local.y, spriteSize.y);
    vec2 uv = vec2(local.x / spriteSize.x, 1.0 - (local.y / spriteSize.y));
    vec4 arrow = texture2D(uCursorArrowTexture, clamp(uv, 0.0, 1.0));
    vec4 hand = texture2D(uCursorHandTexture, clamp(uv, 0.0, 1.0));
    vec4 sprite = mix(arrow, hand, isHand) * inSprite;
    float fillMask = step(0.2, sprite.g) * step(0.2, sprite.a);
    sprite.rgb = mix(sprite.rgb, max(sprite.rgb, vec3(0.72, 1.0, 0.5)), fillMask);
    return sprite;
  }

  float block = step(abs(p.x - 6.0), 6.0) * step(abs(p.y - 6.0), 6.0);
  float cross = max(step(abs(p.x), 1.25) * step(abs(p.y), 15.0), step(abs(p.y), 1.25) * step(abs(p.x), 15.0));
  float crossOutline = max(step(abs(p.x), 2.25) * step(abs(p.y), 17.0), step(abs(p.y), 2.25) * step(abs(p.x), 17.0));
  float proceduralCursor = uCursorStyle > 2.5 ? block : crossOutline;
  vec3 proceduralColor = mix(vec3(0.62, 1.0, 0.06), vec3(0.82, 1.0, 0.18), uCursorDown);
  return vec4(proceduralColor, clamp(proceduralCursor, 0.0, 1.0));
}

vec3 applyColor(vec3 color) {
  color = mix(vec3(dot(color, vec3(0.299, 0.587, 0.114))), color, uSaturation);
  color = (color - 0.5) * uContrast + 0.5;
  color *= uBrightness;
  color = mix(color, color * uOverlayColor, uOverlayOpacity);
  color = pow(max(color, vec3(0.0)), vec3(max(uGamma, 0.01)));
  return color;
}

void main() {
  vec2 uv = vUv;
  vec2 layerUv = distortCoordinates(uv);
  vec2 src = layerToSourceUv(layerUv);
  float inside = step(0.0, src.x) * step(0.0, src.y) * step(src.x, 1.0) * step(src.y, 1.0);
  float join = contentBlend(src);
  vec2 texUv = clamp(src, 0.0, 1.0);

  vec3 color = readCrt(texUv);
  vec2 texel = 1.0 / max(uSourceResolution, vec2(1.0));
  vec3 glow = (
    texture2D(uTexture, clamp(texUv + vec2(texel.x * 1.7, 0.0), 0.0, 1.0)).rgb +
    texture2D(uTexture, clamp(texUv - vec2(texel.x * 1.7, 0.0), 0.0, 1.0)).rgb +
    texture2D(uTexture, clamp(texUv + vec2(0.0, texel.y * 1.7), 0.0, 1.0)).rgb +
    texture2D(uTexture, clamp(texUv - vec2(0.0, texel.y * 1.7), 0.0, 1.0)).rgb
  ) * 0.25;
  color = mix(color, max(color, glow * 1.18), uBloom);

  float scanPhase = uv.y * uResolution.y * 3.14159265;
  color *= 1.0 - uScanline * (0.48 + 0.52 * sin(scanPhase));

  float maskIndex = mod(gl_FragCoord.x, 3.0);
  vec3 mask = vec3(
    maskIndex < 1.0 ? 1.0 : 1.0 - uMask,
    maskIndex >= 1.0 && maskIndex < 2.0 ? 1.0 : 1.0 - uMask,
    maskIndex >= 2.0 ? 1.0 : 1.0 - uMask
  );
  color *= mix(vec3(1.0), mask, inside);

  if (uStaticNoise > 0.0001) color += (rand(gl_FragCoord.xy) - 0.5) * uStaticNoise;
  color *= 1.0 + sin(uTime * 37.0) * uFlicker;

  vec2 center = (uv - 0.5) * vec2(1.04, 1.0);
  float radius = length(center);
  color *= 1.0 - smoothstep(0.38, 0.78, radius) * uVignette;
  color += smoothstep(0.16, 0.0, abs(uv.y - (0.5 + 0.42 * sin(uTime * 0.13)))) * uGlowingLine;
  color += smoothstep(0.0, 0.28, 1.0 - length((uv - vec2(0.28, 0.14)) * vec2(1.8, 1.0))) * uGlare;

  vec4 cursor = cursorPixel(texUv) * inside;

  vec3 finalColor = applyColor(color);
  finalColor = mix(finalColor, cursor.rgb, cursor.a);
  vec3 glassColor = vec3(0.0, 0.006, 0.004);
  vec3 composed = mix(glassColor, finalColor, join);
  gl_FragColor = vec4(composed, 1.0);
}
`;

function makeFallbackCanvas(runtime = getCrtRuntimeGeometry()) {
  const canvas = document.createElement('canvas');
  canvas.width = runtime.sourceWidth;
  canvas.height = runtime.sourceHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#06100d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function createDebug() {
  return {
    isWebglActive: false,
    captureOk: false,
    uploadCount: 0,
    captureDurationMs: 0,
    textureUploadDurationMs: 0,
    renderDurationMs: 0,
    clickToDomStateMs: 0,
    clickToCrtVisualMs: 0,
    lastVisualSyncMs: 0,
    sourceRenderDurationMs: 0,
    liveDomFallbackUsed: false,
    lastFallbackReason: null,
    activeFpsCap: 60,
    sourceMode: 'canvas',
  };
}

function hexToVector(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '10251e');
  const value = match ? match[1] : '10251e';
  const n = Number.parseInt(value, 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function makeTransparentTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

function configureCursorTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = true;
  return texture;
}

function applyRuntimeToUniforms(material, runtime) {
  const profile = runtime.profile;
  const config = runtime.crtConfig;
  material.uniforms.uSourceResolution.value.set(runtime.sourceWidth, runtime.sourceHeight);
  material.uniforms.uCurvature.value = config.curvature;
  material.uniforms.uFrameSize.value = config.frameSize;
  material.uniforms.uMatteInset.value.set(config.matteX ?? 0, config.matteY ?? 0);
  material.uniforms.uEdgeSoftness.value = profile.distortion.edgeSoftness;
  material.uniforms.uScanline.value = profile.phosphor.scanline;
  material.uniforms.uMask.value = profile.phosphor.mask;
  material.uniforms.uBloom.value = profile.optics.bloom;
  material.uniforms.uChroma.value = profile.optics.chroma;
  material.uniforms.uVignette.value = profile.optics.vignette;
  material.uniforms.uBrightness.value = profile.color.brightness;
  material.uniforms.uContrast.value = profile.color.contrast;
  material.uniforms.uSaturation.value = profile.color.saturation;
  material.uniforms.uGamma.value = profile.color.gamma;
  material.uniforms.uOverlayColor.value.copy(hexToVector(profile.color.overlay));
  material.uniforms.uOverlayOpacity.value = profile.color.overlayOpacity;
  material.uniforms.uGlare.value = profile.optics.glare;
  material.uniforms.uStaticNoise.value = profile.motion.staticNoise;
  material.uniforms.uJitter.value = profile.motion.jitter;
  material.uniforms.uJitterDisplacement.value.set(profile.motion.jitterX, profile.motion.jitterY);
  material.uniforms.uFlicker.value = profile.motion.flicker;
  material.uniforms.uGlowingLine.value = profile.optics.glowingLine;
  material.uniforms.uCursorScale.value = profile.cursor.scale;
  material.uniforms.uCursorStyle.value = profile.cursor.style === 'crosshair' ? 2 : profile.cursor.style === 'block' ? 3 : 1;
}

export function CrtCompositor({ sourceCanvasRef, enabled, sourceRuntime }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const sourceCanvas = sourceCanvasRef.current;
    if (!canvas || !sourceCanvas || !enabled) return undefined;

    const debug = window.__crtCompositorDebug || createDebug();
    window.__crtCompositorDebug = debug;
    let disposed = false;
    let renderHandle = 0;
    let cursorRenderHandle = 0;
    let lastCanvasWidth = 0;
    let lastCanvasHeight = 0;
    let runtime = sourceRuntime || getCrtRuntimeGeometry();

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x020705, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const texture = new THREE.CanvasTexture(sourceCanvas || makeFallbackCanvas(runtime));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uSourceResolution: { value: new THREE.Vector2(runtime.sourceWidth, runtime.sourceHeight) },
        uTime: { value: 0 },
        uCurvature: { value: runtime.crtConfig.curvature },
        uFrameSize: { value: runtime.crtConfig.frameSize },
        uMatteInset: { value: new THREE.Vector2(runtime.crtConfig.matteX ?? 0, runtime.crtConfig.matteY ?? 0) },
        uEdgeSoftness: { value: runtime.profile.distortion.edgeSoftness },
        uScanline: { value: runtime.profile.phosphor.scanline },
        uMask: { value: runtime.profile.phosphor.mask },
        uBloom: { value: runtime.profile.optics.bloom },
        uChroma: { value: runtime.profile.optics.chroma },
        uVignette: { value: runtime.profile.optics.vignette },
        uBrightness: { value: runtime.profile.color.brightness },
        uContrast: { value: runtime.profile.color.contrast },
        uSaturation: { value: runtime.profile.color.saturation },
        uGamma: { value: runtime.profile.color.gamma },
        uOverlayColor: { value: hexToVector(runtime.profile.color.overlay) },
        uOverlayOpacity: { value: runtime.profile.color.overlayOpacity },
        uGlare: { value: runtime.profile.optics.glare },
        uStaticNoise: { value: runtime.profile.motion.staticNoise },
        uJitter: { value: runtime.profile.motion.jitter },
        uJitterDisplacement: { value: new THREE.Vector2(runtime.profile.motion.jitterX, runtime.profile.motion.jitterY) },
        uFlicker: { value: runtime.profile.motion.flicker },
        uGlowingLine: { value: runtime.profile.optics.glowingLine },
        uCursorScale: { value: runtime.profile.cursor.scale },
        uCursorStyle: { value: runtime.profile.cursor.style === 'crosshair' ? 2 : runtime.profile.cursor.style === 'block' ? 3 : 1 },
        uCursorSource: { value: new THREE.Vector2(-100, -100) },
        uCursorVisible: { value: 0 },
        uCursorDown: { value: 0 },
        uCursorHover: { value: 0 },
        uCursorArrowTexture: { value: makeTransparentTexture() },
        uCursorHandTexture: { value: makeTransparentTexture() },
      },
      vertexShader,
      fragmentShader,
    });
    applyRuntimeToUniforms(material, runtime);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(mesh);

    const renderOnce = (now = performance.now()) => {
      const start = performance.now();
      material.uniforms.uTime.value = now / 1000;
      renderer.render(scene, camera);
      debug.renderDurationMs = performance.now() - start;
    };

    const loader = new THREE.TextureLoader();
    const cursorTextures = [
      material.uniforms.uCursorArrowTexture.value,
      material.uniforms.uCursorHandTexture.value,
    ];
    const loadCursorTexture = (uniformName, src) => {
      const loaded = loader.load(src, () => {
        if (!disposed) renderOnce();
      });
      configureCursorTexture(loaded);
      material.uniforms[uniformName].value = loaded;
      cursorTextures.push(loaded);
    };
    loadCursorTexture('uCursorArrowTexture', '/assets/cursors/crt-arrow.png');
    loadCursorTexture('uCursorHandTexture', '/assets/cursors/crt-hand.png');

    const setCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (width === lastCanvasWidth && height === lastCanvasHeight) return;
      lastCanvasWidth = width;
      lastCanvasHeight = height;
      renderer.setSize(width / dpr, height / dpr, false);
      material.uniforms.uResolution.value.set(width, height);
      renderOnce();
    };

    const scheduleCursorRender = () => {
      if (cursorRenderHandle) return;
      cursorRenderHandle = requestAnimationFrame((now) => {
        cursorRenderHandle = 0;
        renderOnce(now);
      });
    };

    const syncCursorUniforms = (pointer) => {
      material.uniforms.uCursorSource.value.set(pointer.x ?? -100, pointer.y ?? -100);
      material.uniforms.uCursorVisible.value = pointer.visible && runtime.profile.cursor.mode === 'crt-shader' ? 1 : 0;
      material.uniforms.uCursorDown.value = pointer.down ? 1 : 0;
      material.uniforms.uCursorHover.value = pointer.targetId ? 1 : 0;
      debug.cursorVisible = !!pointer.visible && runtime.profile.cursor.mode === 'crt-shader';
      debug.cursorSource = { x: pointer.x ?? 0, y: pointer.y ?? 0 };
      debug.cursorTargetId = pointer.targetId || null;
      debug.cursorHover = !!pointer.targetId;
      debug.lastCursorUniformLatencyMs = window.__sourceInputDebug?.lastPointerEventAt
        ? performance.now() - window.__sourceInputDebug.lastPointerEventAt
        : 0;
      scheduleCursorRender();
    };

    const uploadSourceTexture = (reason = 'source-canvas') => {
      if (disposed) return;
      const uploadStart = performance.now();
      texture.image = sourceCanvas;
      texture.needsUpdate = true;
      debug.textureUploadDurationMs = performance.now() - uploadStart;
      debug.captureDurationMs = 0;
      debug.captureOk = true;
      debug.isWebglActive = true;
      debug.lastFallbackReason = null;
      debug.uploadCount += 1;
      debug.lastVisualSyncMs = performance.now();
      debug.sourceRenderDurationMs = window.__sourceCanvasDebug?.renderDurationMs || 0;
      debug.profileId = runtime.profile.id;
      debug.cursorStyle = runtime.profile.cursor.style;
      debug.sourceResolution = { width: runtime.sourceWidth, height: runtime.sourceHeight };
      debug.activeFpsCap = runtime.profile.motion.effectsFpsCap;
      canvas.dataset.crtReady = 'true';
      canvas.dataset.lastUploadReason = reason;
      document.documentElement.dataset.crtCompositor = 'webgl-canvas-source';
      document.documentElement.dataset.crtUploads = String(debug.uploadCount);
      renderOnce(debug.lastVisualSyncMs);
    };

    debug.requestUpload = uploadSourceTexture;
    debug.captureNow = uploadSourceTexture;

    const onSourceRender = (event) => {
      debug.sourceRenderDurationMs = event.detail?.renderDurationMs || 0;
      runtime = getCrtRuntimeGeometry();
      applyRuntimeToUniforms(material, runtime);
      uploadSourceTexture('source-canvas-render');
    };
    sourceCanvas.addEventListener('sourcecanvasrender', onSourceRender);
    const unsubscribePointer = useOsStore.subscribe((state, previous) => {
      if (state.sourcePointer !== previous.sourcePointer) syncCursorUniforms(state.sourcePointer);
    });
    const unsubscribeProfile = useCrtProfileStore.subscribe((state, previous) => {
      if (state.profile === previous.profile) return;
      runtime = getCrtRuntimeGeometry();
      applyRuntimeToUniforms(material, runtime);
      debug.profileId = runtime.profile.id;
      debug.cursorStyle = runtime.profile.cursor.style;
      renderOnce();
    });
    syncCursorUniforms(useOsStore.getState().sourcePointer);

    const loop = (now) => {
      if (disposed) return;
      setCanvasSize();
      renderOnce(now);
      const fps = Math.max(15, Math.min(60, runtime.profile.motion.effectsFpsCap || 60));
      renderHandle = window.setTimeout(() => requestAnimationFrame(loop), Math.round(1000 / fps));
    };

    setCanvasSize();
    uploadSourceTexture('initial');
    requestAnimationFrame(loop);
    window.addEventListener('resize', setCanvasSize);

    return () => {
      disposed = true;
      window.clearTimeout(renderHandle);
      if (cursorRenderHandle) cancelAnimationFrame(cursorRenderHandle);
      unsubscribePointer();
      unsubscribeProfile();
      window.removeEventListener('resize', setCanvasSize);
      sourceCanvas.removeEventListener('sourcecanvasrender', onSourceRender);
      material.dispose();
      cursorTextures.forEach((item) => item.dispose?.());
      mesh.geometry.dispose();
      texture.dispose();
      renderer.dispose();
    };
  }, [
    enabled,
    sourceCanvasRef,
    sourceRuntime?.sourceWidth,
    sourceRuntime?.sourceHeight,
    sourceRuntime?.taskbarHeight,
    sourceRuntime?.profile?.id,
    sourceRuntime?.scale,
  ]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} className="crt-output-canvas" data-testid="crt-compositor-canvas" aria-hidden="true" />;
}
