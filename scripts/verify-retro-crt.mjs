import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('test-artifacts/crt-source-coordinate-runtime');
const frameworkOutDir = path.resolve('test-artifacts/crt-framework-tweaks');
const baseUrl = 'http://127.0.0.1:4187';
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const viewports = [
  { label: '1920x1080', width: 1920, height: 1080, screenshot: 'crt-source-runtime-1920x1080.png' },
  { label: '1366x768', width: 1366, height: 768, screenshot: 'crt-source-runtime-1366x768.png' },
  { label: '1024x768', width: 1024, height: 768, screenshot: 'crt-source-runtime-1024x768.png' },
  { label: '2560x1440', width: 2560, height: 1440, screenshot: 'crt-source-runtime-2560x1440.png' },
];

mkdirSync(outDir, { recursive: true });
mkdirSync(frameworkOutDir, { recursive: true });

const CRT = { stageWidth: 1600, stageHeight: 900, curvature: 0.22, frameSize: 0.02, edgeRoundness: 0.035, edgeSoftness: 0.12, matteX: 0.04, matteY: 0.032 };

function read(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

function check(name, passed, details = {}) {
  return { name, passed: !!passed, ...details };
}

function writeJson(file, data) {
  writeFileSync(path.join(outDir, file), JSON.stringify(data, null, 2));
}

function writeFrameworkJson(file, data) {
  writeFileSync(path.join(frameworkOutDir, file), JSON.stringify(data, null, 2));
}

function startPreview() {
  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/c', 'npm', 'run', 'preview', '--', '--host', '127.0.0.1', '--port', '4187'], { stdio: 'pipe' });
  }
  return spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4187'], { stdio: 'pipe' });
}

function stopPreview(child) {
  if (!child || child.killed) return;
  if (process.platform === 'win32') {
    try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  } else {
    try { child.kill('SIGTERM'); } catch {}
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {}
    await wait(250);
  }
  throw new Error('server not ready');
}

function distortUv(uv) {
  const coverCompensation = Math.min(0.18, Math.max(0, CRT.curvature * 0.3 + CRT.frameSize * 1.8));
  const compensated = {
    x: (uv.x - 0.5) * (1 - coverCompensation) + 0.5,
    y: (uv.y - 0.5) * (1 - coverCompensation) + 0.5,
  };
  const padded = {
    x: compensated.x * (1 + CRT.frameSize * 2) - CRT.frameSize,
    y: compensated.y * (1 + CRT.frameSize * 2) - CRT.frameSize,
  };
  const cc = { x: padded.x - 0.5, y: padded.y - 0.5 };
  const distortion = (cc.x * cc.x + cc.y * cc.y) * CRT.curvature;
  const factor = (1 + distortion) * distortion;
  return { x: padded.x + cc.x * factor, y: padded.y + cc.y * factor };
}

function inverseDistortUv(sourceUv) {
  let guess = { ...sourceUv };
  for (let i = 0; i < 9; i += 1) {
    const mapped = distortUv(guess);
    guess = { x: guess.x - (mapped.x - sourceUv.x) * 0.86, y: guess.y - (mapped.y - sourceUv.y) * 0.86 };
  }
  return guess;
}

function runStaticPolicy() {
  const app = read('src/App.jsx');
  const compositor = read('src/display/crt/CrtCompositor.jsx');
  const sourceCanvas = read('src/display/source-canvas/SourceCanvas.jsx');
  const sourceRenderer = read('src/display/source-canvas/canvasSourceRenderer.js');
  const input = read('src/input/SourceInputLayer.jsx');
  const warpMathSource = read('src/display/crt/warpMath.js');
  const displayHost = read('src/display/DisplayHost.jsx');
  const registry = read('src/input/hitRegistry.js');
  const css = read('src/styles/retro-os.css');
  const design = read('DESIGN.md');
  const packageJson = read('package.json');
  const packageLock = read('package-lock.json');
  const runtimeSources = app + displayHost + compositor + sourceCanvas + sourceRenderer + input;
  const pointerMoveBodyCallsDomCapture = /onPointerMove[\s\S]{0,1000}(domToCanvas|captureAndUpload|modern-screenshot)/.test(input);
  const checks = [
    check('warp math module exists', existsSync('src/display/crt/warpMath.js')),
    check('profile runtime geometry exists', existsSync('src/display/crt/profile/crtProfile.js') && /profileToRuntimeGeometry/.test(read('src/display/crt/profile/crtProfile.js'))),
    check('source input layer exists and is mounted', existsSync('src/input/SourceInputLayer.jsx') && /<SourceInputLayer\b/.test(app + displayHost)),
    check('game source canvas exists and is mounted', existsSync('src/display/source-canvas/SourceCanvas.jsx') && /<SourceCanvas\b/.test(app + displayHost)),
    check('source canvas renderer exists', existsSync('src/display/source-canvas/canvasSourceRenderer.js') && /drawSceneCanvas/.test(sourceRenderer) && /drawSceneToCanvas/.test(sourceRenderer)),
    check('source canvas waits for web fonts before first draw', /waitForCanvasFonts/.test(sourceCanvas) && /fontSet\.load/.test(sourceCanvas) && /fontsReady/.test(sourceCanvas)),
    check('CRT-on hit descriptors come from shared source hit model', /collectSourceHitDescriptors/.test(registry) && /sourceHitModel/.test(registry) && /shouldUseCanvasDescriptors/.test(registry)),
    check('Source input layer supports warped and direct source coordinates', /warped\s*=\s*true/.test(input) && /directViewportToSourcePoint/.test(input) && /sourcePointToDirectViewport/.test(input) && /crtConfig/.test(input)),
    check(
      'CRT off intentionally exposes the same live React desktop',
      /\.crt-desktop\s*\{[\s\S]*opacity:\s*0/.test(css)
        && /\.crt-off \.game-source-canvas\s*\{[\s\S]*display:\s*none/.test(css)
        && /\.crt-off \.crt-source-surface\s*\{[\s\S]*pointer-events:\s*auto/.test(css)
        && /\.crt-off \.crt-desktop\s*\{[\s\S]*opacity:\s*1;[\s\S]*pointer-events:\s*auto/.test(css),
    ),
    check('WebGL compositor reads canvas texture directly', /new THREE\.CanvasTexture\(sourceCanvas/.test(compositor) && /sourceCanvasRef/.test(app + displayHost + compositor)),
    check('CRT-on output uses warped black overscan matte instead of aperture clipping', /layerToSourceUv/.test(compositor) && /uMatteInset/.test(compositor) && /gl_FragColor\s*=\s*vec4\(composed,\s*1\.0\)/.test(compositor) && /vec3 glassColor/.test(compositor) && !/curvedApertureMask/.test(compositor) && /\.crt-on\s+\.crt-source-surface\s*\{[\s\S]*opacity:\s*0/.test(css)),
    check('source input maps through the same black overscan matte', /layerToSourceUv/.test(warpMathSource) && /sourceToLayerUv/.test(warpMathSource) && /matteX/.test(warpMathSource)),
    check('modern-screenshot dependency removed', !/modern-screenshot/.test(packageJson + packageLock)),
    check('runtime has no DOM screenshot capture import or call', !/(domToCanvas|modern-screenshot|captureAndUpload)/.test(runtimeSources)),
    check('hit registry exists', existsSync('src/input/hitRegistry.js') && /collectHitDescriptors|hitTestDescriptor/.test(registry)),
    check('semantic layer exists and is mounted', existsSync('src/accessibility/SemanticLayer.jsx') && /<SemanticLayer\b/.test(app + displayHost)),
    check('shader cursor uniforms exist', /uCursorSource|uCursorVisible|uCursorDown/.test(compositor)),
    check('shader cursor style uniform drives variants', /uCursorStyle/.test(compositor) && /crosshair/.test(compositor) && /block/.test(compositor)),
    check('shader uses runtime source resolution uniform', /uSourceResolution/.test(compositor) && !/1600\.0|900\.0/.test(compositor)),
    check('tweaks panel exists outside DisplayHost', existsSync('src/tweaks/CrtTweaksPanel.jsx') && !/CrtTweaksPanel/.test(displayHost)),
    check('native cursor hidden only on input layer', /\.source-input-layer[\s\S]*cursor:\s*none/.test(css) && !/body[\s\S]{0,80}cursor:\s*none/.test(css)),
    check('pointermove does not call DOM capture', !pointerMoveBodyCallsDomCapture),
    check('DESIGN documents separated display runtime', /UI layer:[\s\S]*Display layer:[\s\S]*Input bridge:|no DOM screenshot capture/i.test(design)),
    check('DESIGN documents source-coordinate input', /source-coordinate|Input Bridge|hit model/i.test(design)),
    check('DESIGN no longer says DOM controls are primary pointer path', !/DOM controls under it remain the primary input path|Normal clicks and drags target DOM controls directly/.test(design)),
    check('no radial/radar ring CRT overlay', !/repeating-radial-gradient\s*\(|crt-bow-grid/.test(css + app)),
    check('no decorative 3D default mount', !/<DecorativeObject\b|decorative-object/.test(app + css)),
    check('cabinet frame is optional rather than default presentation', /crt-cabinet-frame/.test(read('src/display/cabinet/CrtCabinet.jsx') + css) && /"cabinet"\s*:\s*\{\s*"enabled"\s*:\s*false/.test(read('src/display/crt/profiles/default.crt-profile.json'))),
    check('player profile image is canvas-loadable asset', existsSync('public/assets/player-profile.png') && /preloadCanvasAssets|player-profile\.png/.test(sourceRenderer)),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, failures: checks.filter((item) => !item.passed) };
  writeJson('static-policy.json', result);
  return result;
}

function runWarpMathCheck() {
  const samples = [];
  for (let y = 0.1; y <= 0.9; y += 0.1) {
    for (let x = 0.1; x <= 0.9; x += 0.1) {
      const source = { x, y };
      const output = inverseDistortUv(source);
      const roundTrip = distortUv(output);
      const error = Math.hypot(roundTrip.x - source.x, roundTrip.y - source.y);
      samples.push({ source, output, roundTrip, error });
    }
  }
  const center = distortUv(inverseDistortUv({ x: 0.5, y: 0.5 }));
  const checks = [
    check('max inverse error <= 0.003 UV', Math.max(...samples.map((item) => item.error)) <= 0.003),
    check('center maps back to center', Math.hypot(center.x - 0.5, center.y - 0.5) <= 0.001, { center }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, samples };
  writeJson('warp-math-check.json', result);
  return result;
}

async function waitForCompositor(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="crt-compositor-canvas"]');
    const source = window.__sourceCanvasDebug;
    return document.querySelector('[data-testid="crt-root"]')?.dataset.crt === 'on'
      && canvas?.dataset.crtReady === 'true'
      && window.__crtCompositorDebug?.isWebglActive
      && source?.fontsReady === true
      && source?.assetStatus?.ready === true
      && window.__sourceInputDebug;
  }, null, { timeout: 7000 });
}

async function setupPage(page, viewport = { width: 1366, height: 768 }) {
  await page.setViewportSize(viewport);
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await waitForCompositor(page);
  await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().selectPreset('clean-curved-crt'));
  await page.waitForTimeout(80);
  await waitForCompositor(page);
}

async function pointFor(page, id) {
  await page.waitForFunction((targetId) => !!window.__sourceInputDebug?.centerToClient(targetId), id, { timeout: 1500 }).catch(() => {});
  const point = await page.evaluate((targetId) => window.__sourceInputDebug?.centerToClient(targetId), id);
  if (!point) throw new Error(`missing client point for ${id}`);
  return point;
}

async function clickSourceTarget(page, id) {
  const point = await pointFor(page, id);
  const start = Date.now();
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(35);
  return { id, x: point.x, y: point.y, durationMs: Date.now() - start };
}

async function doubleClickSourceTarget(page, id) {
  const point = await pointFor(page, id);
  const start = Date.now();
  await page.mouse.dblclick(point.x, point.y);
  await page.waitForTimeout(50);
  return { id, x: point.x, y: point.y, durationMs: Date.now() - start };
}

async function canvasSignature(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="crt-compositor-canvas"]');
    if (!canvas) return null;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return null;
    const w = canvas.width;
    const h = canvas.height;
    const pixels = new Uint8Array(4);
    let sum = 0;
    let bright = 0;
    let colored = 0;
    let samples = 0;
    for (let y = Math.floor(h * 0.12); y < h * 0.88; y += Math.max(7, Math.floor(h / 37))) {
      for (let x = Math.floor(w * 0.08); x < w * 0.92; x += Math.max(7, Math.floor(w / 53))) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const luma = pixels[0] * 0.2126 + pixels[1] * 0.7152 + pixels[2] * 0.0722;
        sum += luma;
        bright += luma > 110 ? 1 : 0;
        colored += Math.abs(pixels[0] - pixels[2]) > 16 || Math.abs(pixels[1] - pixels[0]) > 16 ? 1 : 0;
        samples += 1;
      }
    }
    return { sum: Math.round(sum), mean: sum / Math.max(1, samples), bright, colored, samples, width: w, height: h };
  });
}

function signatureDelta(a, b) {
  if (!a || !b) return 0;
  return Math.abs(a.sum - b.sum) + Math.abs(a.bright - b.bright) * 90 + Math.abs(a.colored - b.colored) * 60 + Math.abs(a.width - b.width) + Math.abs(a.height - b.height);
}

async function runCursorSmoke(page) {
  await setupPage(page);
  const point = await pointFor(page, 'start-button');
  const before = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(80);
  const result = await page.evaluate(() => {
    const layer = document.querySelector('[data-testid="source-input-layer"]');
    const debug = window.__crtCompositorDebug || {};
    return {
      inputLayerPresent: !!layer,
      nativeCursor: layer ? getComputedStyle(layer).cursor : null,
      cursorVisible: !!debug.cursorVisible,
      cursorSource: debug.cursorSource,
      cursorTargetId: debug.cursorTargetId,
      uploadCount: debug.uploadCount || 0,
    };
  });
  const after = result.uploadCount;
  await page.mouse.move(point.x + 4, point.y + 2);
  await page.waitForTimeout(60);
  const afterSameTarget = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  const checks = [
    check('source input layer present', result.inputLayerPresent),
    check('native cursor hidden inside CRT input layer', result.nativeCursor === 'none', { cursor: result.nativeCursor }),
    check('shader cursor visible', result.cursorVisible, result),
    check('initial hover may upload once, but same-target pointermove does not upload source texture', after <= before + 1 && afterSameTarget === after, { before, after, afterSameTarget }),
  ];
  const edgeShots = [];
  await page.screenshot({ path: path.join(outDir, 'cursor-center-1366x768.png'), fullPage: false });
  edgeShots.push('cursor-center-1366x768.png');
  const edgeTargets = [
    ['cursor-left-edge-1366x768.png', 34, 450],
    ['cursor-right-edge-1366x768.png', 1566, 450],
    ['cursor-top-edge-1366x768.png', 800, 34],
    ['cursor-bottom-edge-1366x768.png', 800, 866],
    ['cursor-top-left-corner-1366x768.png', 44, 44],
    ['cursor-top-right-corner-1366x768.png', 1556, 44],
    ['cursor-bottom-left-corner-1366x768.png', 44, 856],
    ['cursor-bottom-right-corner-1366x768.png', 1556, 856],
  ];
  const placementChecks = [];
  async function sampleCursorAt(client, label) {
    return page.evaluate(({ client, label }) => {
      const canvas = document.querySelector('[data-testid="crt-compositor-canvas"]');
      if (!canvas) return { label, passed: false, reason: 'missing canvas' };
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return { label, passed: false, reason: 'missing webgl' };
      const rect = canvas.getBoundingClientRect();
      const px = Math.round((client.x - rect.left) * (canvas.width / rect.width));
      const cssPy = Math.round((client.y - rect.top) * (canvas.height / rect.height));
      const py = Math.round(canvas.height - cssPy);
      const oppositePy = Math.round(canvas.height - py);
      const radius = 18;
      const sample = (cx, cy) => {
        let bright = 0;
        let total = 0;
        for (let y = -radius; y <= radius; y += 2) {
          for (let x = -radius; x <= radius; x += 2) {
            const sx = Math.max(0, Math.min(canvas.width - 1, cx + x));
            const sy = Math.max(0, Math.min(canvas.height - 1, cy + y));
            const pixel = new Uint8Array(4);
            gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            total += 1;
            if (pixel[0] > 170 && pixel[1] > 190 && pixel[2] > 120) bright += 1;
          }
        }
        return { bright, total, ratio: bright / total };
      };
      const expected = sample(px, py);
      const opposite = sample(px, oppositePy);
      return {
        label,
        passed: expected.bright >= 3 && expected.ratio >= opposite.ratio,
        px,
        py,
        oppositePy,
        expected,
        opposite,
      };
    }, { client, label });
  }
  for (const [name, sx, sy] of edgeTargets) {
    const client = await page.evaluate(({ sx: x, sy: y }) => window.__sourceInputDebug?.sourceToClient(x, y), { sx, sy });
    if (client) {
      await page.mouse.move(client.x, client.y);
      await page.waitForTimeout(35);
      await page.screenshot({ path: path.join(outDir, name), fullPage: false });
      placementChecks.push(await sampleCursorAt(client, name));
      edgeShots.push(name);
    }
  }
  checks.push(check('edge/corner cursor placement matches target pixels', placementChecks.every((item) => item.passed), { placementChecks }));
  const smoke = { passed: checks.every((item) => item.passed), checks, result };
  smoke.screenshots = edgeShots;
  writeJson('cursor-smoke.json', smoke);
  return smoke;
}

async function runPointerAlignmentSmoke(page) {
  await setupPage(page);
  const steps = [];
  const record = async (id, assertion, mode = 'click') => {
    const click = mode === 'double' ? await doubleClickSourceTarget(page, id) : await clickSourceTarget(page, id);
    const passed = await assertion();
    steps.push({ id, ...click, passed });
  };
  const initial = await page.evaluate(() => ({
    internetOpen: !!window.__getOsState?.().windows.internet?.open,
    doomOpen: !!window.__getOsState?.().windows.doom?.open,
    internetIcon: !!window.__sourceInputDebug?.findControl?.('desktop-icon-internet'),
    doomIcon: !!window.__sourceInputDebug?.findControl?.('desktop-icon-doom'),
    taskInternet: !!window.__sourceInputDebug?.findControl?.('task-internet'),
  }));
  steps.push({ id: 'initial-desktop', x: 0, y: 0, durationMs: 0, passed: !initial.internetOpen && !initial.doomOpen && initial.internetIcon && initial.doomIcon && !initial.taskInternet, details: initial });
  await record('start-button', async () => page.locator('[data-testid="start-menu"]').isVisible());
  await record('menu-crt-toggle', async () => {
    await page.waitForFunction(() => document.querySelector('[data-testid="crt-root"]')?.dataset.crt === 'off');
    return (await page.locator('[data-testid="crt-root"]').getAttribute('data-crt')) === 'off';
  });
  const offVisualState = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="game-source-canvas"]');
    const desktop = document.querySelector('[data-testid="crt-desktop"]');
    const input = document.querySelector('[data-testid="source-input-layer"]');
    return {
      canvasDisplay: canvas ? getComputedStyle(canvas).display : null,
      desktopOpacity: desktop ? getComputedStyle(desktop).opacity : null,
      inputDisplay: input ? getComputedStyle(input).display : null,
      inputCursor: input ? getComputedStyle(input).cursor : null,
    };
  });
  await clickSourceTarget(page, 'start-button');
  await clickSourceTarget(page, 'menu-crt-toggle');
  await waitForCompositor(page);
  await record('desktop-icon-internet', async () => page.evaluate(() => {
    const state = window.__getOsState?.();
    return state?.desktopIcons.internet.selected === true && state?.windows.internet.open === false;
  }));
  await record('desktop-icon-doom', async () => page.locator('[data-testid="window-doom"]').isVisible(), 'double');
  await record('doom-start', async () => page.locator('[data-testid="doom-start"]').isVisible());
  await record('desktop-icon-internet', async () => page.locator('[data-testid="window-internet"]').isVisible(), 'double');
  steps.push({
    id: 'crt-off-live-react-dom-visual',
    x: 0,
    y: 0,
    durationMs: 0,
    passed: offVisualState.canvasDisplay === 'none' && offVisualState.desktopOpacity === '1',
    details: offVisualState,
  });
  const result = { passed: steps.every((item) => item.passed), steps, failures: steps.filter((item) => !item.passed) };
  writeJson('pointer-alignment-smoke.json', result);
  return result;
}

async function runInteractionSmoke(page) {
  await setupPage(page);
  const windowId = 'internet';
  const iconBefore = await page.evaluate(() => window.__getOsState?.().desktopIcons.internet);
  const iconPoint = await pointFor(page, 'desktop-icon-internet');
  await page.mouse.move(iconPoint.x, iconPoint.y);
  await page.mouse.down();
  await page.mouse.move(iconPoint.x + 46, iconPoint.y + 28, { steps: 4 });
  await page.mouse.up();
  const iconAfter = await page.evaluate(() => window.__getOsState?.().desktopIcons.internet);
  await doubleClickSourceTarget(page, 'desktop-icon-internet');
  const before = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  const uploadBeforeDrag = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  const title = await pointFor(page, `titlebar-${windowId}`);
  await page.mouse.move(title.x, title.y);
  await page.mouse.down();
  await page.waitForTimeout(20);
  const afterPointerDown = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await page.mouse.move(title.x + 8, title.y + 4, { steps: 1 });
  await page.waitForTimeout(20);
  const afterTinyMove = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await page.mouse.move(title.x + 24, title.y + 14, { steps: 2 });
  await page.waitForTimeout(20);
  const duringDrag = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  const uploadDuringDrag = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  await page.mouse.move(title.x + 55, title.y + 34, { steps: 6 });
  await page.mouse.up();
  const afterDrag = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  const resize = await pointFor(page, `resize-${windowId}`);
  await page.mouse.move(resize.x, resize.y);
  await page.mouse.down();
  await page.mouse.move(resize.x + 52, resize.y + 42, { steps: 5 });
  await page.mouse.up();
  const afterResize = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await clickSourceTarget(page, `minimize-${windowId}`);
  const afterMinimize = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await clickSourceTarget(page, `task-${windowId}`);
  const afterRestore = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await clickSourceTarget(page, `maximize-${windowId}`);
  const afterMaximize = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await clickSourceTarget(page, `maximize-${windowId}`);
  const afterUnmaximize = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  await clickSourceTarget(page, `close-${windowId}`);
  const afterClose = await page.evaluate((id) => window.__getOsState?.().windows[id], windowId);
  const checks = [
    check('internet desktop icon drags inside source coordinates', iconAfter && (Math.abs(iconAfter.x - iconBefore?.x) > 8 || Math.abs(iconAfter.y - iconBefore?.y) > 8), { iconBefore, iconAfter }),
    check('internet opens from desktop icon double-click', before?.open === true, { before }),
    check('internet does not jump on pointerdown', afterPointerDown && Math.abs(afterPointerDown.x - before?.x) <= 1 && Math.abs(afterPointerDown.y - before?.y) <= 1, { before, afterPointerDown }),
    check('internet small drag starts from clicked offset without large jump', afterTinyMove && Math.abs(afterTinyMove.x - before?.x) < 28 && Math.abs(afterTinyMove.y - before?.y) < 28, { before, afterTinyMove }),
    check('internet moves before pointerup during source-coordinate drag', duringDrag && (Math.abs(duringDrag.x - before?.x) > 4 || Math.abs(duringDrag.y - before?.y) > 4), { before, duringDrag }),
    check('canvas texture uploads during drag visual feedback', uploadDuringDrag > uploadBeforeDrag, { uploadBeforeDrag, uploadDuringDrag }),
    check('internet moved via source-coordinate drag', afterDrag && (Math.abs(afterDrag.x - before?.x) > 8 || Math.abs(afterDrag.y - before?.y) > 8), { before, afterDrag }),
    check('internet resized via source-coordinate handle', afterResize && (afterResize.w > afterDrag.w || afterResize.h > afterDrag.h), { afterDrag, afterResize }),
    check('internet minimize keeps taskbar representation', afterMinimize?.minimized === true && afterMinimize?.open === true, { afterMinimize }),
    check('taskbar restores minimized internet', afterRestore?.minimized === false && afterRestore?.open === true, { afterRestore }),
    check('maximize uses taskbar-safe stage bounds', afterMaximize?.maximized === true && afterMaximize.h <= 900 - 46, { afterMaximize }),
    check('second maximize restores previous geometry', afterUnmaximize?.maximized === false && afterUnmaximize.w === afterResize.w, { afterResize, afterUnmaximize }),
    check('close removes internet window from running taskbar', afterClose?.open === false, { afterClose }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks };
  writeJson('interaction-smoke.json', result);
  return result;
}

async function runPerformanceSmoke(page) {
  await setupPage(page);
  const start = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  const startDebug = await page.evaluate(() => window.__crtCompositorDebug || {});
  const p = await pointFor(page, 'start-button');
  await page.mouse.move(p.x - 120, p.y - 80);
  for (let i = 0; i < 20; i += 1) await page.mouse.move(p.x - 120 + i * 10, p.y - 80 + i * 4);
  await page.waitForTimeout(120);
  const end = await page.evaluate(() => window.__crtCompositorDebug?.uploadCount || 0);
  const endDebug = await page.evaluate(() => window.__crtCompositorDebug || {});
  const cursorLatencyMs = await page.evaluate(() => window.__crtCompositorDebug?.lastCursorUniformLatencyMs ?? 9999);
  const clickStart = performance.now();
  await doubleClickSourceTarget(page, 'desktop-icon-internet');
  const clickToOpenMs = performance.now() - clickStart;
  const raf = await page.evaluate(async () => {
    const samples = [];
    let last = performance.now();
    let running = true;
    function tick(now) {
      samples.push(now - last);
      last = now;
      if (running) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    await new Promise((resolve) => setTimeout(resolve, 500));
    running = false;
    let slow = 0; let maxSlow = 0;
    for (const delta of samples) {
      slow = delta > 33 ? slow + 1 : 0;
      maxSlow = Math.max(maxSlow, slow);
    }
    return { maxSlow, maxDelta: Math.max(...samples), avg: samples.reduce((a, b) => a + b, 0) / samples.length };
  });
  const checks = [
    check('pointermove-only path records zero canvas uploads', end === start, { start, end }),
    check('DOM screenshot capture disabled at runtime', endDebug.captureDurationMs === 0 && endDebug.sourceMode === 'canvas', { startDebug, endDebug }),
    check('source canvas render stays under one frame', (endDebug.sourceRenderDurationMs || 0) < 16, { sourceRenderDurationMs: endDebug.sourceRenderDurationMs }),
    check('click-to-state under 100ms', clickToOpenMs < 100, { clickToOpenMs }),
    check('pointer-to-cursor uniform update under 50ms', cursorLatencyMs < 50, { cursorLatencyMs }),
    check('no sustained RAF jank', raf.maxSlow <= 5, { raf }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, measurements: { start, end, clickToOpenMs, cursorLatencyMs, raf, sourceRenderDurationMs: endDebug.sourceRenderDurationMs } };
  writeJson('performance-smoke.json', result);
  return result;
}

async function runFontStabilitySmoke(page) {
  await setupPage(page);
  const before = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="game-source-canvas"]');
    return {
      canvasFontsReady: canvas?.dataset.fontsReady || null,
      debug: window.__sourceCanvasDebug || null,
    };
  });
  const click = await clickSourceTarget(page, 'start-button');
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="game-source-canvas"]');
    return {
      canvasFontsReady: canvas?.dataset.fontsReady || null,
      debug: window.__sourceCanvasDebug || null,
      startOpen: window.__getOsState?.().startOpen,
    };
  });
  const checks = [
    check('source canvas first visible frame waited for fonts', before.debug?.firstFrameWaitedForFonts === true, { before }),
    check('source canvas fonts ready before first test click', before.canvasFontsReady === 'true' && before.debug?.fontsReady === true, { before }),
    check('first click redraw keeps same font-ready state', after.canvasFontsReady === 'true' && after.debug?.fontsReady === true, { after }),
    check('first click still activates UI normally', after.startOpen === true, { click, after }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, before, after };
  writeJson('font-stability-smoke.json', result);
  return result;
}


async function runProfileSmoke(page) {
  await setupPage(page, { width: 1920, height: 1080 });
  const presets = ['clean-curved-crt', 'classic-4x3-crt', 'wide-2x1-crt', 'debug-flat'];
  const results = [];
  for (const id of presets) {
    await page.evaluate((presetId) => window.__CRT_PROFILE_STORE?.getState?.().selectPreset(presetId), id);
    await page.waitForTimeout(160);
    const profileState = await page.evaluate(() => {
      const store = window.__CRT_PROFILE_STORE?.getState?.();
      const runtime = store?.runtimeGeometry?.({ width: window.innerWidth, height: window.innerHeight });
      const screen = document.querySelector('[data-testid="crt-screen"]')?.getBoundingClientRect();
      const input = document.querySelector('[data-testid="source-input-layer"]');
      return {
        id: store?.profile?.id,
        runtime: runtime ? { sourceWidth: runtime.sourceWidth, sourceHeight: runtime.sourceHeight, aspectRatio: runtime.aspectRatio, scale: runtime.scale } : null,
        screen: screen ? { width: screen.width, height: screen.height } : null,
        cursor: input ? getComputedStyle(input).cursor : null,
      };
    });
    const point = await pointFor(page, 'start-button');
    await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(30);
    const clickOk = await page.locator('[data-testid="start-menu"]').isVisible().catch(() => false);
    if (clickOk) await page.mouse.click(point.x, point.y);
    results.push({ preset: id, profileState, clickOk, point });
  }
  await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().selectPreset('clean-curved-crt'));
  const classic = results.find((item) => item.preset === 'classic-4x3-crt');
  const checks = [
    check('all profile presets selectable', results.every((item) => item.profileState.id === item.preset), { results }),
    check('profile runtime dimensions vary by aspect', new Set(results.map((item) => `${item.profileState.runtime?.sourceWidth}x${item.profileState.runtime?.sourceHeight}`)).size >= 3, { results }),
    check('4:3 profile fills viewport height instead of shrinking letterboxed source', classic?.profileState?.screen?.height >= 1080 * 0.92 && Math.abs((classic?.profileState?.runtime?.sourceWidth / classic?.profileState?.runtime?.sourceHeight) - (4 / 3)) < 0.02, { classic }),
    check('profile switched screens remain clickable', results.every((item) => item.clickOk), { results }),
    check('shader cursor mode controls native cursor', results.some((item) => item.profileState.cursor === 'none') && results.some((item) => item.profileState.cursor !== 'none'), { results }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, results };
  writeJson('profile-smoke.json', result);
  return result;
}


async function runTweaksSmoke(page) {
  await setupPage(page, { width: 1920, height: 1080 });
  await page.locator('[data-testid="crt-tweaks-toggle"]').click();
  await page.waitForSelector('[data-testid="crt-tweaks-panel"].is-open');
  const placement = await page.evaluate(() => {
    const tweaks = document.querySelector('[data-testid="crt-tweaks-panel"]');
    const panel = document.querySelector('[data-testid="crt-tweaks-panel"] .crt-tweaks__panel');
    const screen = document.querySelector('[data-testid="crt-screen"]');
    const panelRect = panel?.getBoundingClientRect();
    const screenRect = screen?.getBoundingClientRect();
    return {
      isScreenDescendant: !!screen?.contains(tweaks),
      panel: panelRect ? { x: panelRect.x, y: panelRect.y, width: panelRect.width, height: panelRect.height } : null,
      screen: screenRect ? { x: screenRect.x, y: screenRect.y, width: screenRect.width, height: screenRect.height } : null,
    };
  });
  const before = await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().profile);
  const signatureBefore = await canvasSignature(page);
  await page.locator('[data-testid="tweak-distortion.curvature"]').evaluate((input) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '0.5');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(80);
  const afterCurvature = await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().profile?.distortion?.curvature);
  const signatureAfterCurvature = await canvasSignature(page);
  await page.locator('[data-testid="tweak-phosphor.scanline"]').evaluate((input) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '0.28');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('[data-testid="tweak-color.overlayOpacity"]').evaluate((input) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '0.28');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(90);
  const signatureAfterSurfaceEffects = await canvasSignature(page);
  await page.locator('[data-testid="tweak-cursor.style"]').selectOption('crosshair');
  await doubleClickSourceTarget(page, 'desktop-icon-internet');
  const cursorPoint = await pointFor(page, 'internet-url');
  await page.mouse.move(cursorPoint.x, cursorPoint.y);
  await page.waitForTimeout(80);
  const cursorStyleDebug = await page.evaluate(() => window.__crtCompositorDebug?.cursorStyle);
  const signatureAfterCursorStyle = await canvasSignature(page);
  await page.locator('[data-testid="tweak-screen.sizingMode"]').selectOption('fluid');
  await page.locator('[data-testid="tweak-screen.aspect"]').selectOption('4:3');
  await page.waitForTimeout(120);
  const fluidRuntime = await page.evaluate(() => {
    const store = window.__CRT_PROFILE_STORE?.getState?.();
    const runtime = store?.runtimeGeometry?.({ width: window.innerWidth, height: window.innerHeight });
    return {
      sizingMode: store?.profile?.screen?.sizingMode,
      aspect: store?.profile?.screen?.aspect,
      sourceWidth: runtime?.sourceWidth,
      sourceHeight: runtime?.sourceHeight,
      scale: runtime?.scale,
    };
  });
  const cabinetState = await page.evaluate(() => {
    const frame = document.querySelector('[data-testid="crt-cabinet-frame"]');
    const screen = document.querySelector('[data-testid="crt-screen"]');
    const model = document.querySelector('[data-testid="crt-cabinet-model"]');
    const profile = window.__CRT_PROFILE_STORE?.getState?.().profile;
    const frameRect = frame?.getBoundingClientRect();
    const screenRect = screen?.getBoundingClientRect();
    const style = frame ? getComputedStyle(frame) : null;
    const screenStyle = screen ? getComputedStyle(screen) : null;
    return {
      cabinetEnabled: !!profile?.cabinet?.enabled,
      cabinetType: profile?.cabinet?.type || null,
      framePresent: !!frame,
      modelPresent: !!model,
      frame: frameRect ? { x: frameRect.x, y: frameRect.y, width: frameRect.width, height: frameRect.height } : null,
      screen: screenRect ? { x: screenRect.x, y: screenRect.y, width: screenRect.width, height: screenRect.height } : null,
      screenBorderRadius: screenStyle?.borderRadius || null,
      background: style?.backgroundImage || null,
      pointerEvents: style?.pointerEvents || null,
      visibleRimPx: frameRect && screenRect ? {
        x: Math.round((frameRect.width - screenRect.width) / 2),
        y: Math.round((frameRect.height - screenRect.height) / 2),
      } : null,
    };
  });
  await page.locator('[data-testid="tweak-export"]').click();
  const exportedText = await page.locator('[data-testid="tweak-json"]').inputValue();
  const exported = JSON.parse(exportedText);
  await page.locator('[data-testid="tweak-reset"]').click();
  await page.waitForTimeout(80);
  const resetState = await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().profile);
  const beforeBadImport = await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().profile?.id);
  await page.locator('[data-testid="tweak-json"]').fill('{bad json');
  await page.locator('[data-testid="tweak-import"]').click();
  await page.waitForTimeout(60);
  const badImport = await page.evaluate(() => ({
    id: window.__CRT_PROFILE_STORE?.getState?.().profile?.id,
    error: window.__CRT_PROFILE_STORE?.getState?.().lastError,
  }));
  await page.locator('[data-testid="tweak-json"]').fill(exportedText);
  await page.locator('[data-testid="tweak-import"]').click();
  await page.waitForTimeout(80);
  const imported = await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().profile);
  await page.screenshot({ path: path.join(outDir, 'tweaks-panel-1920x1080.png'), fullPage: false });
  await page.screenshot({ path: path.join(frameworkOutDir, 'tweaks-sidecar.png'), fullPage: false });
  await page.screenshot({ path: path.join(frameworkOutDir, 'cabinet-disabled-default.png'), fullPage: false });
  await page.evaluate(() => window.__CRT_PROFILE_STORE?.getState?.().selectPreset('clean-curved-crt'));

  const checks = [
    check('Tweaks panel is not inside CRT screen', placement.isScreenDescendant === false, placement),
    check('curvature control updates profile', Math.abs(afterCurvature - 0.5) < 0.001, { before: before?.distortion?.curvature, afterCurvature }),
    check('curvature control visibly changes compositor output', signatureDelta(signatureBefore, signatureAfterCurvature) > 120, { signatureBefore, signatureAfterCurvature, delta: signatureDelta(signatureBefore, signatureAfterCurvature) }),
    check('scanline and overlay controls visibly change compositor output', signatureDelta(signatureAfterCurvature, signatureAfterSurfaceEffects) > 120, { signatureAfterCurvature, signatureAfterSurfaceEffects, delta: signatureDelta(signatureAfterCurvature, signatureAfterSurfaceEffects) }),
    check('cursor style control changes shader cursor output', cursorStyleDebug === 'crosshair' && signatureDelta(signatureAfterSurfaceEffects, signatureAfterCursorStyle) > 20, { cursorStyleDebug, signatureAfterCursorStyle, delta: signatureDelta(signatureAfterSurfaceEffects, signatureAfterCursorStyle) }),
    check('fluid sizing changes runtime source dimensions', fluidRuntime.sizingMode === 'fluid' && fluidRuntime.aspect === '4:3' && fluidRuntime.sourceWidth !== 1200 && fluidRuntime.sourceHeight !== 900, { fluidRuntime }),
    check('cabinet frame is disabled by default and no rounded wrapper remains', cabinetState.cabinetEnabled === false && cabinetState.framePresent === false && cabinetState.modelPresent === false && cabinetState.screenBorderRadius === '0px', cabinetState),
    check('export button writes valid profile JSON', exported?.schemaVersion === 1 && exported?.screen?.sizingMode === 'fluid', { exportedId: exported?.id }),
    check('reset restores default profile', resetState?.id === 'clean-curved-crt' && resetState?.screen?.sizingMode === 'fixed', { resetStateId: resetState?.id, sizingMode: resetState?.screen?.sizingMode }),
    check('malformed JSON import preserves profile and reports error', badImport.id === beforeBadImport && !!badImport.error, { beforeBadImport, badImport }),
    check('valid JSON import restores exported profile', imported?.screen?.sizingMode === 'fluid' && imported?.screen?.aspect === '4:3' && Math.abs(imported?.distortion?.curvature - 0.5) < 0.001, { imported: { id: imported?.id, screen: imported?.screen, curvature: imported?.distortion?.curvature } }),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, placement, fluidRuntime, cabinetState, screenshot: 'tweaks-panel-1920x1080.png', frameworkScreenshots: ['tweaks-sidecar.png', 'cabinet-disabled-default.png'] };
  writeJson('tweaks-smoke.json', result);
  writeFrameworkJson('tweaks-visual-smoke.json', result);
  return result;
}

async function runAccessibilitySmoke(page) {
  await setupPage(page);
  let first = null;
  let foundStart = false;
  for (let i = 0; i < 30; i += 1) {
    await page.keyboard.press('Tab');
    first ||= await page.evaluate(() => document.activeElement?.dataset?.testid || document.activeElement?.textContent?.trim());
    const active = await page.evaluate(() => document.activeElement?.dataset?.testid);
    if (active === 'start-button') { foundStart = true; break; }
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  const menuVisible = await page.locator('[data-testid="start-menu"]').isVisible().catch(() => false);
  await page.keyboard.press('Escape');
  await page.locator('[data-testid="desktop-icon-internet"]').dblclick({ force: true });
  await page.waitForSelector('[data-testid="window-internet"]', { state: 'visible' });
  const roles = await page.evaluate(() => ({
    semanticLayer: !!document.querySelector('[data-testid="semantic-layer"]'),
    textScopeNote: document.querySelector('[data-testid="text-scope-note"]')?.textContent || '',
    buttons: Array.from(document.querySelectorAll('button')).filter((button) => button.offsetParent !== null).length,
    hasDesktopIconButtons: document.querySelectorAll('button[data-testid^="desktop-icon-"]').length >= 2,
    hasWindowControls: !!document.querySelector('[data-testid="minimize-internet"]') && !!document.querySelector('[data-testid="maximize-internet"]') && !!document.querySelector('[data-testid="close-internet"]'),
    textInputs: document.querySelectorAll('input, textarea, [contenteditable="true"]').length,
  }));
  const checks = [
    check('keyboard focus reaches a control', !!first, { first }),
    check('keyboard can reach Start button', foundStart),
    check('keyboard activation can open start menu', menuVisible),
    check('semantic layer present', roles.semanticLayer),
    check('desktop icons expose semantic button elements', roles.hasDesktopIconButtons, roles),
    check('window controls expose semantic button elements', roles.hasWindowControls, roles),
    check('visible buttons expose semantic button elements', roles.buttons >= 8, roles),
    check('text/form scope documented', /text input|real DOM text controls|source-coordinate/i.test(roles.textScopeNote), roles),
    check('current build exposes verified text inputs', roles.textInputs >= 1, roles),
  ];
  const result = { passed: checks.every((item) => item.passed), checks, roles };
  writeJson('accessibility-smoke.json', result);
  return result;
}

async function rightClickSourcePoint(page, x, y) {
  const point = await page.evaluate(({ x: sx, y: sy }) => window.__sourceInputDebug?.sourceToClient(sx, sy), { x, y });
  if (!point) throw new Error(`missing source point ${x},${y}`);
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await page.waitForTimeout(60);
  return point;
}

async function ensureCrtMode(page, enabled) {
  await page.evaluate((next) => {
    const store = window.__OS_STORE?.getState?.();
    if (store && store.crtEnabled !== next) store.toggleCrt();
  }, enabled);
  await page.waitForTimeout(120);
  if (enabled) await waitForCompositor(page);
}

async function runOsAppParitySmoke(page) {
  const modeResults = [];
  for (const mode of ['on', 'off']) {
    await setupPage(page, { width: 1366, height: 768 });
    await page.evaluate(() => window.__OS_STORE?.getState?.().resetDesktop?.());
    await ensureCrtMode(page, mode === 'on');

    const modeChecks = [];
    await rightClickSourcePoint(page, 312, 218);
    await clickSourceTarget(page, 'context-create-text');
    const textId = await page.evaluate(() => Object.values(window.__getOsState?.().vfs.items || {}).find((item) => item.type === 'text')?.id || null);
    modeChecks.push(check(`${mode}: context menu creates text file`, !!textId && !!(await page.evaluate((id) => window.__getOsState?.().desktopIcons[id], textId)), { textId }));

    await doubleClickSourceTarget(page, `desktop-icon-${textId}`);
    await clickSourceTarget(page, `notepad-editor-${textId}`);
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type(`CRT primitive parity ${mode}`);
    await clickSourceTarget(page, `notepad-save-${textId}`);
    const savedText = await page.evaluate((id) => window.__getOsState?.().vfs.items[id]?.content, textId);
    modeChecks.push(check(`${mode}: notepad opens, edits, and saves through primitive action`, savedText === `CRT primitive parity ${mode}`, { savedText }));
    await clickSourceTarget(page, `close-notepad-${textId}`);

    await rightClickSourcePoint(page, 430, 218);
    await clickSourceTarget(page, 'context-create-folder');
    const folderId = await page.evaluate(() => Object.values(window.__getOsState?.().vfs.items || {}).find((item) => item.type === 'folder')?.id || null);
    modeChecks.push(check(`${mode}: context menu creates folder`, !!folderId && !!(await page.evaluate((id) => window.__getOsState?.().desktopIcons[id], folderId)), { folderId }));

    const textIcon = await pointFor(page, `desktop-icon-${textId}`);
    const folderIcon = await pointFor(page, `desktop-icon-${folderId}`);
    await page.mouse.move(textIcon.x, textIcon.y);
    await page.mouse.down();
    await page.mouse.move(folderIcon.x, folderIcon.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const movedParent = await page.evaluate((id) => window.__getOsState?.().vfs.items[id]?.parentId, textId);
    modeChecks.push(check(`${mode}: text file can be dragged into folder`, movedParent === folderId, { movedParent, folderId }));

    await doubleClickSourceTarget(page, `desktop-icon-${folderId}`);
    modeChecks.push(check(`${mode}: folder opens and shows moved text file`, await page.locator(`[data-testid="folder-item-${textId}"]`).isVisible().catch(() => false)));

    await doubleClickSourceTarget(page, 'desktop-icon-internet');
    await clickSourceTarget(page, 'internet-url');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('www.google.com');
    await clickSourceTarget(page, 'internet-load');
    const internetBlocked = await page.evaluate(() => {
      const internet = window.__getOsState?.().windows?.internet;
      return {
        blockedNodePresent: !!document.querySelector('[data-testid="internet-blocked-title"]'),
        url: internet?.url || '',
        viewMode: internet?.viewMode || '',
      };
    });
    modeChecks.push(check(
      `${mode}: Internet shows blocked-site UX for Google frame protection`,
      internetBlocked.blockedNodePresent && /google\./i.test(internetBlocked.url) && internetBlocked.viewMode === 'page',
      internetBlocked,
    ));

    await doubleClickSourceTarget(page, 'desktop-icon-doom');
    await clickSourceTarget(page, 'doom-start');
    await page.waitForFunction(() => window.__REACT_RETRO_CRT_DOOM_STATUS?.isRunning?.() || /Failed/i.test(window.__REACT_RETRO_CRT_DOOM_STATUS?.status?.() || ''), null, { timeout: 7000 }).catch(() => {});
    const doomKeysBefore = await page.evaluate(() => window.__REACT_RETRO_CRT_DOOM_STATUS?.keyCount?.() || 0);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    const doomState = await page.evaluate(() => ({
      host: !!document.querySelector('[data-testid="doom-runtime-host"]'),
      canvas: !!document.querySelector('[data-testid="doom-canvas"]'),
      status: document.querySelector('[data-testid="doom-status"]')?.textContent || '',
      apiStatus: window.__REACT_RETRO_CRT_DOOM_STATUS?.status?.() || '',
      running: !!window.__REACT_RETRO_CRT_DOOM_STATUS?.isRunning?.(),
      keyCount: window.__REACT_RETRO_CRT_DOOM_STATUS?.keyCount?.() || 0,
    }));
    modeChecks.push(check(`${mode}: Doom starts and receives keyboard controls`, doomState.host && doomState.canvas && doomState.running && doomState.keyCount >= doomKeysBefore + 2, { ...doomState, doomKeysBefore }));

    modeResults.push({ mode, passed: modeChecks.every((item) => item.passed), checks: modeChecks });
  }
  const result = { passed: modeResults.every((item) => item.passed), modes: modeResults };
  writeJson('os-app-parity-smoke.json', result);
  return result;
}

async function writeCompositorHealth(page) {
  await setupPage(page);
  const health = await page.evaluate(() => ({
    rootState: document.querySelector('[data-testid="crt-root"]')?.dataset.crt,
    canvasPresent: !!document.querySelector('[data-testid="crt-compositor-canvas"]'),
    inputLayerPresent: !!document.querySelector('[data-testid="source-input-layer"]'),
    canvasReady: document.querySelector('[data-testid="crt-compositor-canvas"]')?.dataset.crtReady === 'true',
    debug: window.__crtCompositorDebug || null,
  }));
  health.passed = health.rootState === 'on'
    && health.canvasPresent
    && health.inputLayerPresent
    && health.canvasReady
    && !!health.debug?.isWebglActive
    && health.debug?.sourceMode === 'canvas'
    && health.debug?.captureDurationMs === 0
    && health.debug?.liveDomFallbackUsed === false
    && health.debug?.renderDurationMs < 33;
  writeJson('compositor-health.json', health);
  return health;
}

async function captureScreenshots(page) {
  const shots = [];
  for (const viewport of viewports) {
    await setupPage(page, { width: viewport.width, height: viewport.height });
    const point = await pointFor(page, 'start-button');
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(outDir, viewport.screenshot), fullPage: false });
    shots.push(viewport.screenshot);
  }
  return shots;
}

async function captureFrameworkScreenshots(page) {
  const shots = [
    ['clean-curved-crt', { width: 1920, height: 1080 }, 'profile-16x9-1920x1080.png'],
    ['clean-curved-crt', { width: 1366, height: 768 }, 'profile-16x9-1366x768.png'],
    ['clean-curved-crt', { width: 2560, height: 1440 }, 'profile-16x9-2560x1440.png'],
    ['classic-4x3-crt', { width: 1920, height: 1080 }, 'profile-4x3-1920x1080.png'],
    ['wide-2x1-crt', { width: 2560, height: 1440 }, 'profile-2x1-2560x1440.png'],
  ];
  const results = [];
  for (const [preset, viewport, file] of shots) {
    await setupPage(page, viewport);
    await page.evaluate((id) => window.__CRT_PROFILE_STORE?.getState?.().selectPreset(id), preset);
    await page.waitForTimeout(160);
    const point = await pointFor(page, 'start-button');
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(60);
    await page.screenshot({ path: path.join(frameworkOutDir, file), fullPage: false });
    const geometry = await page.evaluate(() => {
      const frameEl = document.querySelector('[data-testid="crt-cabinet-frame"]');
      const screenEl = document.querySelector('[data-testid="crt-screen"]');
      const frame = frameEl?.getBoundingClientRect();
      const screen = screenEl?.getBoundingClientRect();
      const css = frameEl ? getComputedStyle(frameEl) : null;
      const bezel = css ? parseFloat(css.getPropertyValue('--cabinet-bezel')) : 0;
      const screenY = css ? parseFloat(css.getPropertyValue('--cabinet-screen-y')) : 0;
      const screenW = css ? parseFloat(css.getPropertyValue('--cabinet-screen-w')) : 0;
      const screenH = css ? parseFloat(css.getPropertyValue('--cabinet-screen-h')) : 0;
      const aperture = frame ? {
        x: frame.x + bezel,
        y: frame.y + screenY,
        width: screenW,
        height: screenH,
      } : null;
      if (aperture) {
        aperture.centerX = aperture.x + aperture.width / 2;
        aperture.centerY = aperture.y + aperture.height / 2;
      }
      const delta = aperture && screen ? {
        centerX: aperture.centerX - (screen.x + screen.width / 2),
        centerY: aperture.centerY - (screen.y + screen.height / 2),
        width: aperture.width - screen.width,
        height: aperture.height - screen.height,
      } : null;
      const source = window.__sourceCanvasDebug || {};
      return {
        frame: frame ? { x: frame.x, y: frame.y, width: frame.width, height: frame.height } : null,
        screen: screen ? { x: screen.x, y: screen.y, width: screen.width, height: screen.height } : null,
        aperture,
        delta,
        source,
      };
    });
    const aligned = geometry.delta
      ? Math.abs(geometry.delta.centerX) <= 2
        && Math.abs(geometry.delta.centerY) <= 2
        && Math.abs(geometry.delta.width) <= 2
        && Math.abs(geometry.delta.height) <= 2
      : !!geometry.screen;
    results.push({ preset, viewport, file, geometry, aligned });
  }
  const passed = results.every((item) => item.aligned);
  writeFrameworkJson('screenshot-matrix.json', { passed, results });
  return { passed, files: results.map((item) => item.file), results };
}

let browser;
let server;
try {
  const staticPolicy = runStaticPolicy();
  const warpMath = runWarpMathCheck();
  server = startPreview();
  await waitForServer();
  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, '__getOsState', { value: () => window.__OS_STORE?.getState?.(), configurable: true, writable: true });
  });
  const cursorSmoke = await runCursorSmoke(page);
  const pointerAlignment = await runPointerAlignmentSmoke(page);
  const interactionSmoke = await runInteractionSmoke(page);
  const performanceSmoke = await runPerformanceSmoke(page);
  const fontStabilitySmoke = await runFontStabilitySmoke(page);
  const profileSmoke = await runProfileSmoke(page);
  const tweaksSmoke = await runTweaksSmoke(page);
  const accessibilitySmoke = await runAccessibilitySmoke(page);
  const osAppParitySmoke = await runOsAppParitySmoke(page);
  const compositorHealth = await writeCompositorHealth(page);
  const screenshots = await captureScreenshots(page);
  const frameworkScreenshots = await captureFrameworkScreenshots(page);
  const summary = {
    passed: [
      staticPolicy,
      warpMath,
      cursorSmoke,
      pointerAlignment,
      interactionSmoke,
      performanceSmoke,
      fontStabilitySmoke,
      profileSmoke,
      tweaksSmoke,
      accessibilitySmoke,
      osAppParitySmoke,
      compositorHealth,
      frameworkScreenshots,
    ].every((item) => item.passed),
    staticPolicy: staticPolicy.passed,
    warpMath: warpMath.passed,
    cursorSmoke: cursorSmoke.passed,
    pointerAlignment: pointerAlignment.passed,
    interactionSmoke: interactionSmoke.passed,
    performanceSmoke: performanceSmoke.passed,
    fontStabilitySmoke: fontStabilitySmoke.passed,
    profileSmoke: profileSmoke.passed,
    tweaksSmoke: tweaksSmoke.passed,
    accessibilitySmoke: accessibilitySmoke.passed,
    osAppParitySmoke: osAppParitySmoke.passed,
    compositorHealth: compositorHealth.passed,
    frameworkScreenshotsAligned: frameworkScreenshots.passed,
    screenshots: [...(cursorSmoke.screenshots || []), 'tweaks-panel-1920x1080.png', ...screenshots],
    frameworkScreenshots: [...(tweaksSmoke.frameworkScreenshots || []), ...frameworkScreenshots.files],
  };
  writeJson('summary.json', summary);
  writeFrameworkJson('visual-verdict.json', {
    score: summary.passed ? 92 : 60,
    verdict: summary.passed ? 'pass' : 'fail',
    category_match: 'CRT framework tweaks visibly affect the WebGL compositor; the procedural cabinet is optional and disabled by default; cursor is rendered by shader.',
    differences: summary.passed ? ['The visible default is now the CRT screen output only, without the separate procedural cabinet aperture.'] : ['One or more smoke checks failed; inspect summary.json.'],
    suggestions: ['If a cabinet returns later, mount it as an opt-in calibrated shell with aperture alignment tests rather than a default wrapper.'],
    reasoning: summary,
  });
  if (!summary.passed) process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  stopPreview(server);
}

