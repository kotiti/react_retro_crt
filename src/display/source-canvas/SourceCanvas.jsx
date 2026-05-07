import { useEffect, useRef } from 'react';
import { drawSceneCanvas, preloadCanvasAssets } from './canvasSourceRenderer.js';
import { getCrtRuntimeGeometry } from '../crt/profile/crtProfileStore.js';
import { DOOM_FRAME_EVENT } from '../../runtime/doomFrameBuffer.js';

const FONT_LOAD_TIMEOUT_MS = 2500;
const CANVAS_FONT_SPECS = [
  "400 14px 'IBM Plex Mono'",
  "600 15px 'IBM Plex Mono'",
  "800 16px 'IBM Plex Mono'",
  "900 24px 'IBM Plex Mono'",
  "900 22px 'Tiny5'",
  "900 50px 'Tiny5'",
  "900 78px 'Tiny5'",
  "400 92px 'Tiny5'",
];

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function waitForCanvasFonts() {
  const fontSet = document.fonts;
  if (!fontSet?.load) return { ready: true, reason: 'font-api-unavailable' };

  const started = performance.now();
  const loadFonts = Promise.all(CANVAS_FONT_SPECS.map((spec) => fontSet.load(spec)))
    .then(() => fontSet.ready)
    .then(() => ({ ready: true, reason: 'loaded' }));
  const timeout = wait(FONT_LOAD_TIMEOUT_MS).then(() => ({ ready: false, reason: 'timeout' }));
  const result = await Promise.race([loadFonts, timeout]);

  return {
    ...result,
    durationMs: performance.now() - started,
    specs: CANVAS_FONT_SPECS,
  };
}

export function SourceCanvas({ canvasRef, runtime, scene }) {
  const localRef = useRef(null);
  const frameRef = useRef(0);
  const pendingRef = useRef(false);
  const sceneRef = useRef(scene);
  const scheduleRef = useRef(null);
  const fontStatusRef = useRef({ ready: false, reason: 'pending', durationMs: 0, specs: CANVAS_FONT_SPECS });
  const geometry = runtime || getCrtRuntimeGeometry();

  useEffect(() => {
    if (canvasRef) canvasRef.current = localRef.current;
    return () => {
      if (canvasRef?.current === localRef.current) canvasRef.current = null;
    };
  }, [canvasRef]);

  useEffect(() => {
    sceneRef.current = scene;
    scheduleRef.current?.();
  }, [scene]);

  useEffect(() => {
    const canvas = localRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;

    let disposed = false;
    let unsubscribe = () => {};
    ctx.fillStyle = '#050c0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    canvas.dataset.fontsReady = 'false';
    frameRef.current = 0;

    const draw = () => {
      if (disposed) return;
      pendingRef.current = false;
      const started = performance.now();
      const currentScene = sceneRef.current;
      if (!currentScene) throw new Error('SourceCanvas requires a compiler-backed SceneNode tree');
      drawSceneCanvas(ctx, currentScene, geometry);
      frameRef.current += 1;
      window.__sourceCanvasDebug = {
        frame: frameRef.current,
        renderDurationMs: performance.now() - started,
        mode: 'canvas-source',
        fontsReady: fontStatusRef.current.ready,
        fontLoadReason: fontStatusRef.current.reason,
        fontLoadDurationMs: fontStatusRef.current.durationMs,
        assetStatus: fontStatusRef.current.assetStatus,
        firstFrameWaitedForFonts: fontStatusRef.current.ready && fontStatusRef.current.reason !== 'pending',
        width: canvas.width,
        height: canvas.height,
        profileId: geometry.profile?.id,
      };
      canvas.dataset.fontsReady = fontStatusRef.current.ready ? 'true' : 'false';
      canvas.dataset.sourceFrame = String(frameRef.current);
      canvas.dispatchEvent(new CustomEvent('sourcecanvasrender', { detail: window.__sourceCanvasDebug }));
    };

    const schedule = () => {
      if (pendingRef.current) return;
      pendingRef.current = true;
      requestAnimationFrame(draw);
    };
    scheduleRef.current = schedule;

    Promise.all([waitForCanvasFonts(), preloadCanvasAssets()]).then(([fontStatus, assetStatus]) => {
      if (disposed) return;
      fontStatusRef.current = { ...fontStatus, assetStatus };
      draw();
      unsubscribe = () => {};
      window.addEventListener(DOOM_FRAME_EVENT, schedule);
    });

    return () => {
      disposed = true;
      window.removeEventListener(DOOM_FRAME_EVENT, schedule);
      if (scheduleRef.current === schedule) scheduleRef.current = null;
      unsubscribe();
    };
  }, [geometry.sourceWidth, geometry.sourceHeight, geometry.taskbarHeight, geometry.profile?.id]);

  return (
    <canvas
      ref={localRef}
      className="game-source-canvas"
      data-testid="game-source-canvas"
      width={geometry.sourceWidth}
      height={geometry.sourceHeight}
      aria-hidden="true"
    />
  );
}
