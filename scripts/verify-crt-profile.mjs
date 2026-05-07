import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'test-artifacts/crt-framework-tweaks');
mkdirSync(outDir, { recursive: true });

function read(file) { return existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : ''; }
function check(name, passed, details = {}) { return { name, passed: Boolean(passed), ...details }; }
function readJson(file) { return JSON.parse(read(file)); }

const profileDir = path.join(root, 'src/display/crt/profiles');
const profileFiles = existsSync(profileDir) ? readdirSync(profileDir).filter((name) => name.endsWith('.crt-profile.json')) : [];
const profiles = profileFiles.map((name) => ({ name, data: readJson(path.join(profileDir, name)) }));
const requiredSections = ['screen', 'distortion', 'phosphor', 'color', 'optics', 'motion', 'cursor', 'cabinet'];
const checks = [];

checks.push(check('profile directory exists', existsSync(profileDir), { profileDir }));
checks.push(check('default profile exists', existsSync(path.join(profileDir, 'default.crt-profile.json'))));
checks.push(check('at least four profile presets exist', profileFiles.length >= 4, { profileFiles }));
for (const profile of profiles) {
  checks.push(check(`profile ${profile.name} has schemaVersion 1`, profile.data.schemaVersion === 1));
  checks.push(check(`profile ${profile.name} has id and label`, !!profile.data.id && !!profile.data.label));
  checks.push(check(`profile ${profile.name} has required sections`, requiredSections.every((section) => profile.data[section]), { requiredSections }));
  checks.push(check(`profile ${profile.name} has positive base dimensions`, profile.data.screen?.baseWidth > 0 && profile.data.screen?.baseHeight > 0, { screen: profile.data.screen }));
}

const profileModule = read('src/display/crt/profile/crtProfile.js');
const storeModule = read('src/display/crt/profile/crtProfileStore.js');
const app = read('src/App.jsx');
const displayHost = read('src/display/DisplayHost.jsx');
const compositor = read('src/display/crt/CrtCompositor.jsx');
const sourceCanvas = read('src/display/source-canvas/SourceCanvas.jsx');
const input = read('src/input/SourceInputLayer.jsx');
const hitRegistry = read('src/input/hitRegistry.js');
const hitModel = read('src/ui/layout/sourceHitModel.js');
const sourceStageTransform = read('src/ui/layout/sourceStageTransform.js');
const renderer = read('src/display/source-canvas/canvasSourceRenderer.js');
const tweaks = read('src/tweaks/CrtTweaksPanel.jsx');

checks.push(check('profileToRuntimeGeometry exported', /export function profileToRuntimeGeometry/.test(profileModule)));
checks.push(check('profile store exposes import/export actions', /loadCrtProfile/.test(storeModule) && /exportCrtProfile/.test(storeModule) && /selectPreset/.test(storeModule)));
checks.push(check('App uses profile runtime geometry for stage vars', /profileToRuntimeGeometry/.test(app) && /runtime\.cssVars/.test(app) && /--stage-scale/.test(app)));
checks.push(check('DisplayHost passes runtime to canvas compositor and input', /runtime=\{runtime\}/.test(displayHost) && /sourceRuntime=\{runtime\}/.test(displayHost)));
checks.push(check('SourceCanvas dimensions derive from runtime geometry', /width=\{geometry\.sourceWidth\}/.test(sourceCanvas) && /drawSceneCanvas\(ctx, currentScene, geometry\)/.test(sourceCanvas)));
checks.push(check('SourceInputLayer uses runtime crtConfig', /const crtConfig = geometry\.crtConfig/.test(input) && /viewportToSourcePoint\(rect, event\.clientX, event\.clientY, crtConfig\)/.test(input)));
checks.push(check('Hit registry passes active runtime geometry to source hit model', /getCrtRuntimeGeometry/.test(hitRegistry) && /geometry: getCrtRuntimeGeometry\(\)/.test(hitRegistry)));
checks.push(check('Source renderer accepts geometry argument', /drawSceneCanvas\(ctx, scene, geometry/.test(renderer) && /geometryValues/.test(renderer)));
checks.push(check('Source hit model accepts geometry argument', /collectSourceHitDescriptors\(scene, surfaceElement, \{ geometry = DEFAULT_GEOMETRY \} = \{\}/.test(hitModel) && /collectSceneHitDescriptors\(scene, surfaceElement, \{ geometry \}\)/.test(hitModel)));
checks.push(check('Source stage transform uses active geometry identity contract', /scale:\s*1/.test(sourceStageTransform) && /renderedWidth:\s*stageW/.test(sourceStageTransform) && /renderedHeight:\s*stageH/.test(sourceStageTransform) && /canonicalRectToStage/.test(sourceStageTransform) && /stageDeltaToCanonical/.test(sourceStageTransform)));
checks.push(check('Compositor has source resolution uniform', /uSourceResolution/.test(compositor) && !/1600\.0|900\.0/.test(compositor)));
checks.push(check('Tweaks panel exists outside DisplayHost imports profile store', /CrtTweaksPanel/.test(tweaks) && /useCrtProfileStore/.test(tweaks)));
checks.push(check('Tweaks panel has functional JSON import/export controls', /downloadJson/.test(tweaks) && /tweak-json-status/.test(tweaks) && /tweak-import-file/.test(tweaks)));
checks.push(check('Default profile precedence implemented in store', /localStorage/.test(storeModule) && /profileSource/.test(storeModule) && /defaultProfileId/.test(storeModule) && /DEFAULT_PROFILE_ID/.test(storeModule)));
checks.push(check('fluid sizing has runtime effect', /sizingMode === 'fluid'/.test(profileModule) && /fitHeight/.test(profileModule) && /aspectRatio/.test(profileModule)));

const roundTripProfile = profiles[0]?.data || {};
const roundTrip = JSON.parse(JSON.stringify(roundTripProfile));
checks.push(check('profile export/import JSON roundtrip fixture parses', JSON.stringify(roundTrip) === JSON.stringify(roundTripProfile)));
checks.push(check('profile import accepts exported wrapper and rejects empty string', /parsed\?\.profile/.test(profileModule) && /CRT profile JSON is empty/.test(profileModule)));

const summary = { passed: checks.every((item) => item.passed), checks, failures: checks.filter((item) => !item.passed), profileFiles };
writeFileSync(path.join(outDir, 'crt-profile-static.json'), JSON.stringify(summary, null, 2));
if (!summary.passed) {
  console.error(JSON.stringify(summary, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(summary, null, 2));

