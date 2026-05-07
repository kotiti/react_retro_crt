import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const outDir = path.join(root, 'test-artifacts/crt-framework-primitive-architecture');
mkdirSync(outDir, { recursive: true });

function read(file) { return existsSync(file) ? readFileSync(file, 'utf8') : ''; }
function check(name, passed, details = {}) { return { name, passed: Boolean(passed), ...details }; }
function file(...parts) { return path.join(root, ...parts); }
async function importModule(...parts) { return import(pathToFileURL(file(...parts)).href); }

const checks = [];
const { PRIMITIVE_REGISTRY, validatePrimitiveRegistry } = await importModule('src/framework/registry/primitiveRegistry.js');
const { SCENE_NODE_TYPES, walkScene } = await importModule('src/framework/scene/sceneTypes.js');
const { validateScene } = await importModule('src/framework/scene/validateScene.js');
const { compileOsDemoScene } = await importModule('src/apps/os-demo/compileOsDemoScene.js');
const { FRAMEWORK_DEBT } = await importModule('src/framework/framework-debt.js');

const registryResult = validatePrimitiveRegistry();
checks.push(check('primitive registry has complete renderer/hit metadata', registryResult.passed, registryResult));
checks.push(check('core primitive types are registered', ['CrtDesktop','CrtWindow','CrtPanel','CrtButton','CrtText','CrtTextInput','CrtIcon','CrtMenu','CrtTaskbar','CrtFrame','CrtList','CrtImage','CrtCanvasSlot'].every((type) => PRIMITIVE_REGISTRY[type])));

const requiredFiles = [
  'src/framework/scene/sceneTypes.js',
  'src/framework/scene/validateScene.js',
  'src/framework/registry/primitiveRegistry.js',
  'src/framework/renderers/crt/CrtCanvasRenderer.js',
  'src/framework/renderers/dom/DomRenderer.jsx',
  'src/framework/interaction/sceneHitModel.js',
  'src/framework/interaction/sceneActions.js',
  'src/framework/primitives/CrtPrimitives.jsx',
];
checks.push(check('framework boundary files exist', requiredFiles.every((p) => existsSync(file(p))), { requiredFiles }));
checks.push(check('removed legacy buildScene adapter file stays deleted', !existsSync(file('src/framework/scene/buildScene.js')), { removed: 'src/framework/scene/buildScene.js' }));

const canvasRenderer = read(file('src/display/source-canvas/canvasSourceRenderer.js'));
const forbiddenCanvasPatterns = [/drawInternet/i, /drawDoom/i, /drawNotepad/i, /drawFolder/i, /drawCharacter/i, /drawMain/i, /win\.id\s*===\s*['"]/i, /win\.appType\s*===\s*['"]/i];
const canvasViolations = forbiddenCanvasPatterns.filter((pattern) => pattern.test(canvasRenderer)).map(String);
checks.push(check('source canvas adapter has no app-specific drawing branches', canvasViolations.length === 0, { canvasViolations }));
checks.push(check('source canvas adapter delegates only to SceneNode CRT renderer', !/buildOsScene|drawOsCanvas/.test(canvasRenderer) && /drawSceneToCanvas/.test(canvasRenderer)));

const sourceHitModel = read(file('src/ui/layout/sourceHitModel.js'));

const sourceCanvas = read(file('src/display/source-canvas/SourceCanvas.jsx'));
checks.push(check('SourceCanvas requires compiled scene prop and has no legacy state fallback', /requires a compiler-backed SceneNode tree/.test(sourceCanvas) && !/drawOsCanvas|useOsStore/.test(sourceCanvas), { sourceCanvas: 'src/display/source-canvas/SourceCanvas.jsx' }));
checks.push(check('source hit model consumes compiled SceneNode descriptors only', !/buildOsScene/.test(sourceHitModel) && /collectSceneHitDescriptors/.test(sourceHitModel) && !/win\.appType|addWindowDescriptors|internet-url|doom-start/.test(sourceHitModel)));

const crtRenderer = read(file('src/framework/renderers/crt/CrtCanvasRenderer.js'));
const domRenderer = read(file('src/framework/renderers/dom/DomRenderer.jsx'));
const inputLayer = read(file('src/input/SourceInputLayer.jsx'));
const hitRegistry = read(file('src/input/hitRegistry.js'));
checks.push(check('CRT renderer is primitive-type based', /switch\s*\(node\.type\)/.test(crtRenderer) && !/drawInternet|drawDoom|drawNotepad|drawFolder/.test(crtRenderer)));
checks.push(check('renderers fail unknown primitives instead of drawing fallback boxes', /CRT renderer has no renderer/.test(crtRenderer) && /DOM renderer has no renderer/.test(domRenderer), { policy: 'no renderer fallback' }));
checks.push(check('DOM renderer dispatches declared scene actions', /dispatchAction/.test(domRenderer) && /data-crt-node/.test(domRenderer)));
const domRendererForbidden = [/useOsStore/, /moveVfsItem/, /updateDesktopIcon/, /selectDesktopIcon/, /stageDeltaToCanonical/, /state\./];
const domRendererViolations = domRendererForbidden.filter((pattern) => pattern.test(domRenderer)).map(String);
checks.push(check('DOM renderer has no direct OS store coupling', domRendererViolations.length === 0 && /useDomPrimitiveInteraction/.test(domRenderer), { domRendererViolations }));
const domGestureController = read(file('src/framework/interaction/domPrimitiveGestures.js'));
checks.push(check('DOM gesture bridge is isolated and declared as framework debt', /useOsStore/.test(domGestureController) && FRAMEWORK_DEBT.some((entry) => entry.file === 'src/framework/interaction/domPrimitiveGestures.js')));
checks.push(check('SourceInputLayer delegates activation to scene action dispatcher', /dispatchSceneTargetActivation/.test(inputLayer)));
const forbiddenInputBehaviorPatterns = [
  /openWindow\s*=/,
  /openTextFile\s*=/,
  /openFolder\s*=/,
  /target\.id\s*===/,
  /target\.id\?\.startsWith/,
  /setPickedChoice/,
  /target\.element\?\.click/,
  /target\.element\?\.focus/,
  /isButtonLike/,
  /isTextInputLike/,
];
const inputBehaviorViolations = forbiddenInputBehaviorPatterns.filter((pattern) => pattern.test(inputLayer)).map(String);
checks.push(check('SourceInputLayer has no app-specific activation fallback branches', inputBehaviorViolations.length === 0, { inputBehaviorViolations }));
checks.push(check('hit registry consumes shared source hit model', /collectSourceHitDescriptors/.test(hitRegistry)));

const legacyRawDomFiles = ['src/ui/primitives/OSPrimitives.jsx', 'src/ui/features/GamePanels.jsx'];
const appSource = read(file('src/App.jsx')) + read(file('src/display/DisplayHost.jsx'));
checks.push(check('legacy raw DOM app surfaces have been removed or unmounted', legacyRawDomFiles.every((p) => !existsSync(file(p))) && !/OSPrimitives|GamePanels|<Desktop\b|<OSWindow\b|<AlertBox\b/.test(appSource), { legacyRawDomFiles }));
checks.push(check('remaining framework debt is machine-readable and not an app-surface duplicate', FRAMEWORK_DEBT.every((entry) => entry.file && entry.branch && entry.owner && entry.reason && entry.removalAcceptance && !legacyRawDomFiles.includes(entry.file)), { debt: FRAMEWORK_DEBT }));

const sampleState = {
  crtEnabled: true,
  startOpen: true,
  activeId: 'internet',
  gameTime: '2099.11.07 22:47:31',
  pickedChoice: 1,
  alertOpen: true,
  contextMenu: { open: true, x: 120, y: 140, parentId: null },
  desktopIcons: {
    internet: { id: 'internet', appId: 'internet', label: 'INTERNET', icon: 'NET', iconSrc: '/assets/icons/internet.svg', kind: 'app', x: 48, y: 58, selected: true },
    doom: { id: 'doom', appId: 'doom', label: 'DOOM', icon: 'DM', iconSrc: '/assets/icons/doom.svg', kind: 'app', x: 48, y: 162, selected: false },
    text1: { id: 'text1', kind: 'text', fileId: 'text1', label: 'New Text 1.txt', icon: 'TXT', iconSrc: '/assets/icons/text-file.svg', x: 160, y: 58, selected: false },
  },
  vfs: { schemaVersion: 1, items: { text1: { id: 'text1', type: 'text', name: 'New Text 1.txt', parentId: 'folder1', content: 'hello' }, folder1: { id: 'folder1', type: 'folder', name: 'New Folder 1', parentId: null } } },
  windows: {
    internet: { id: 'internet', title: 'INTERNET', appType: 'internet', open: true, minimized: false, maximized: false, x: 414, y: 110, w: 760, h: 540, url: 'https://www.google.com', draft: 'www.google.com', viewMode: 'page', searchQuery: '' },
    doom: { id: 'doom', title: 'DOOM', appType: 'doom', open: true, minimized: false, maximized: false, x: 500, y: 92, w: 720, h: 560 },
    note: { id: 'notepad-text1', title: 'New Text 1.txt - Notepad', appType: 'notepad', fileId: 'text1', open: true, minimized: false, maximized: false, x: 370, y: 150, w: 640, h: 460 },
    folder: { id: 'folder-folder1', title: 'New Folder 1', appType: 'folder', folderId: 'folder1', open: true, minimized: false, maximized: false, x: 310, y: 130, w: 620, h: 440 },
  },
};
const scene = compileOsDemoScene(sampleState).scene;
const validation = validateScene(scene);
checks.push(check('sample OS scene validates', validation.passed, validation));
const nodeTypes = new Set();
const interactiveActions = [];
walkScene(scene, (node) => {
  nodeTypes.add(node.type);
  if (node.action) interactiveActions.push({ id: node.id, action: node.action });
});
checks.push(check('sample scene contains expected primitive coverage', ['CrtDesktop','CrtWallpaper','CrtIcon','CrtWindow','CrtTitlebar','CrtFrame','CrtText','CrtTextInput','CrtButton','CrtCanvasSlot','CrtTaskbar','CrtTaskButton','CrtMenu','CrtMenuItem','CrtDialog'].every((type) => nodeTypes.has(type)), { nodeTypes: [...nodeTypes].sort() }));
checks.push(check('interactive scene nodes carry action descriptors', interactiveActions.length >= 12 && interactiveActions.every((item) => item.action.actionId), { interactiveActions: interactiveActions.slice(0, 30) }));

const frameworkDocs = [read(file('README.md')), read(file('DESIGN.md')), read(file('ARCHITECTURE.md'))].join('\n');
checks.push(check('docs describe primitive framework and Tweaks exception', /SceneNode/i.test(frameworkDocs) && /CRT Tweaks/i.test(frameworkDocs) && /primitive/i.test(frameworkDocs)));

const result = { passed: checks.every((item) => item.passed), checks, failures: checks.filter((item) => !item.passed) };
writeFileSync(path.join(outDir, 'verify-framework.json'), JSON.stringify(result, null, 2));
writeFileSync(path.join(outDir, 'scene-snapshot.json'), JSON.stringify(scene, null, 2));
if (!result.passed) {
  console.error(JSON.stringify(result, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(result, null, 2));
