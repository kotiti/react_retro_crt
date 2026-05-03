import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'test-artifacts/ui-crt-separation-design-md');
mkdirSync(outDir, { recursive: true });

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(jsx?|tsx?)$/.test(entry.name) ? [full] : [];
  });
}

function rel(file) {
  return path.relative(root, file).replaceAll('\\\\', '/').replaceAll('\\', '/');
}

function read(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

function importSpecifiers(source) {
  const specs = [];
  const patterns = [
    /import\s+(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/g,
    /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source))) specs.push(match[1]);
  }
  return specs;
}

function check(name, passed, details = {}) {
  return { name, passed: Boolean(passed), ...details };
}

const srcUi = path.join(root, 'src/ui');
const srcDisplayCrt = path.join(root, 'src/display/crt');
const srcDisplay = path.join(root, 'src/display');
const srcTweaks = path.join(root, 'src/tweaks');
const checks = [];

checks.push(check('ui directory exists', existsSync(srcUi)));
checks.push(check('display directory exists', existsSync(srcDisplay)));
checks.push(check('crt display directory exists', existsSync(srcDisplayCrt)));
checks.push(check('crt profile runtime exists', existsSync(path.join(root, 'src/display/crt/profile/crtProfile.js')) && existsSync(path.join(root, 'src/display/crt/profile/crtProfileStore.js'))));
checks.push(check('crt profile presets exist', existsSync(path.join(root, 'src/display/crt/profiles/default.crt-profile.json'))));
checks.push(check('tweaks sidecar exists', existsSync(path.join(root, 'src/tweaks/CrtTweaksPanel.jsx'))));
checks.push(check('source hit model exists outside canvas renderer', existsSync(path.join(root, 'src/ui/layout/sourceHitModel.js'))));
checks.push(check('DisplayHost isolates source canvas/compositor/input wiring', /SourceCanvas/.test(read(path.join(root, 'src/display/DisplayHost.jsx'))) && /CrtCompositor/.test(read(path.join(root, 'src/display/DisplayHost.jsx'))) && /SourceInputLayer/.test(read(path.join(root, 'src/display/DisplayHost.jsx')))));

const uiViolations = [];
for (const file of walk(srcUi)) {
  const source = read(file);
  for (const spec of importSpecifiers(source)) {
    if (spec === 'three' || spec.includes('/display/crt') || spec.includes('../display') || spec.includes('../../display')) {
      uiViolations.push({ file: rel(file), spec });
    }
  }
}
checks.push(check('ui layer does not import Three or display internals', uiViolations.length === 0, { uiViolations }));

const crtViolations = [];
for (const file of walk(srcDisplayCrt)) {
  const source = read(file);
  for (const spec of importSpecifiers(source)) {
    if (spec.includes('/ui/') || spec.includes('../ui') || spec.includes('../../ui')) {
      crtViolations.push({ file: rel(file), spec });
    }
  }
}
checks.push(check('crt display layer does not import ui feature components', crtViolations.length === 0, { crtViolations }));

const canvasRendererPath = path.join(root, 'src/display/source-canvas/canvasSourceRenderer.js');
const canvasRenderer = read(canvasRendererPath);
checks.push(check('canvas renderer does not export hit descriptors', !/collect.*HitDescriptors|makeDescriptor|sourceHitModel/.test(canvasRenderer), { file: rel(canvasRendererPath) }));

const hitRegistry = read(path.join(root, 'src/input/hitRegistry.js'));
checks.push(check('input registry consumes shared source hit model', /sourceHitModel/.test(hitRegistry) && /collectSourceHitDescriptors/.test(hitRegistry)));

const design = read(path.join(root, 'DESIGN.md'));
const normalizedDesign = design.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
const hasFrontMatter = normalizedDesign.startsWith('---\n') && normalizedDesign.indexOf('\n---\n', 4) > 0;
const requiredSections = ['## Overview', '## Colors', '## Typography', '## Layout', '## Elevation & Depth', '## Shapes', '## Components', "## Do's and Don'ts"];
checks.push(check('DESIGN.md has YAML front matter', hasFrontMatter));
checks.push(check('DESIGN.md has canonical section order', requiredSections.every((section) => normalizedDesign.includes(section)) && requiredSections.map((section) => normalizedDesign.indexOf(section)).every((pos, index, arr) => pos >= 0 && (index === 0 || pos > arr[index - 1])), { requiredSections }));
checks.push(check('DESIGN.md documents UI/CRT separation', /UI layer:[\s\S]*Display layer:[\s\S]*Input bridge:/.test(normalizedDesign)));


const profileRuntime = read(path.join(root, 'src/display/crt/profile/crtProfile.js'));
const profileStore = read(path.join(root, 'src/display/crt/profile/crtProfileStore.js'));
const compositor = read(path.join(root, 'src/display/crt/CrtCompositor.jsx'));
const sourceCanvas = read(path.join(root, 'src/display/source-canvas/SourceCanvas.jsx'));
const inputLayer = read(path.join(root, 'src/input/SourceInputLayer.jsx'));
const displayHost = read(path.join(root, 'src/display/DisplayHost.jsx'));
const tweaksPanel = read(path.join(root, 'src/tweaks/CrtTweaksPanel.jsx'));
checks.push(check('profileToRuntimeGeometry is the named runtime geometry contract', /profileToRuntimeGeometry/.test(profileRuntime) && /crtConfig/.test(profileRuntime)));
checks.push(check('profile store exposes import export preset actions', /loadCrtProfile/.test(profileStore) && /exportCrtProfile/.test(profileStore) && /selectPreset/.test(profileStore)));
checks.push(check('DisplayHost passes runtime through display/input layers', /<SourceCanvas[^>]*runtime=\{runtime\}/.test(displayHost) && /<SourceInputLayer[^>]*runtime=\{runtime\}/.test(displayHost)));
checks.push(check('source canvas uses runtime dimensions', /width=\{geometry\.sourceWidth\}/.test(sourceCanvas) && /height=\{geometry\.sourceHeight\}/.test(sourceCanvas)));
checks.push(check('input layer uses runtime crtConfig', /const crtConfig = geometry\.crtConfig/.test(inputLayer)));
checks.push(check('compositor uses uSourceResolution instead of fixed shader dimensions', /uSourceResolution/.test(compositor) && !/1600\.0|900\.0/.test(compositor)));
checks.push(check('tweaks panel imports public profile store only', /useCrtProfileStore/.test(tweaksPanel) && !/CrtCompositor|SourceCanvas|SourceInputLayer/.test(tweaksPanel)));

const summary = { passed: checks.every((item) => item.passed), checks, failures: checks.filter((item) => !item.passed) };
writeFileSync(path.join(outDir, 'architecture-boundaries.json'), JSON.stringify(summary, null, 2));
if (!summary.passed) {
  console.error(JSON.stringify(summary, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(summary, null, 2));

