import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformReactDomSourceToScene } from '../src/framework/compiler/ast/transformJsxToScene.js';
import { defaultSceneExportName, emitSceneModule } from '../src/framework/compiler/ast/emitSceneModule.js';
import { validateScene } from '../src/framework/scene/validateScene.js';
import { registryMeta } from '../src/framework/registry/primitiveRegistry.js';
import { createRepairQueue } from './repair-crt-diagnostics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'test-artifacts', 'react-dom-crt-transform');
const generatedDir = path.join(root, '.crt', 'generated');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(generatedDir, { recursive: true });

const cases = new Set(process.argv.includes('--case') ? [process.argv[process.argv.indexOf('--case') + 1]] : ['all']);

const fixturePath = path.join(root, 'src', 'apps', 'os-demo-dom-source', 'SettingsWindow.jsx');
const source = fs.readFileSync(fixturePath, 'utf8');
fs.writeFileSync(path.join(outDir, 'valid-dom-window-source.jsx'), source);

const valid = transformReactDomSourceToScene(source, {
  filePath: 'src/apps/os-demo-dom-source/SettingsWindow.jsx',
  componentName: 'SettingsWindow',
  outputModulePath: '.crt/generated/settings-window.scene.js',
});
writeJson('diagnostics-v2.json', valid.report);
assert(valid.report.passed, `valid DOM window transform failed: ${JSON.stringify(valid.report.diagnostics, null, 2)}`);
assert(valid.scene?.type === 'CrtWindow', 'valid fixture did not generate CrtWindow root');
assert(hasType(valid.scene, 'CrtTitlebar'), 'valid fixture missing CrtTitlebar');
assert(hasType(valid.scene, 'CrtButton'), 'valid fixture missing CrtButton');
assert(validateScene(valid.scene).passed, 'generated scene did not pass validateScene');
for (const type of collectTypes(valid.scene)) {
  const meta = registryMeta(type);
  assert(meta?.domRenderer && meta?.crtRenderer, `${type} lacks renderer coverage in primitive registry`);
}
writeJson('generated-dom-window.scene.json', valid.scene);
const sceneModule = emitSceneModule(valid.scene, { exportName: defaultSceneExportName('SettingsWindow'), sourceFile: 'src/apps/os-demo-dom-source/SettingsWindow.jsx' });
fs.writeFileSync(path.join(outDir, 'generated-dom-window.scene.js'), sceneModule);
fs.writeFileSync(path.join(generatedDir, 'settings-window.scene.js'), sceneModule);

const unsupportedSelectSource = `export function BadSelect() {\n  return (\n    <select className="border border-crt-border">\n      <option>Low</option>\n      <option>High</option>\n    </select>\n  );\n}\n`;
const unsupportedSelect = transformReactDomSourceToScene(unsupportedSelectSource, { filePath: 'fixtures/BadSelect.jsx', componentName: 'BadSelect' }).report;
writeJson('unsupported-select.json', unsupportedSelect);
assert(!unsupportedSelect.passed, 'unsupported select should fail');
assertDiagnostic(unsupportedSelect, 'CRT_TRANSFORM_MISSING_ADAPTER', 'CRT_TRANSFORM_UNSUPPORTED_TAG');
assert(unsupportedSelect.diagnostics[0].line === 3, 'unsupported select did not preserve exact source line');

const dynamicClassSource = `export function DynamicButton({ color }) {\n  return <button className={\`bg-\${color}-600 hover:bg-\${color}-500\`} data-crt-action="settings.close">Close</button>;\n}\n`;
const dynamicClass = transformReactDomSourceToScene(dynamicClassSource, { filePath: 'fixtures/DynamicButton.jsx', componentName: 'DynamicButton' }).report;
writeJson('dynamic-class.json', dynamicClass);
assert(!dynamicClass.passed, 'dynamic class should fail');
assertDiagnostic(dynamicClass, 'CRT_TRANSFORM_DYNAMIC_CLASS');

const inlineEventSource = `export function InlineEvent() {\n  return <button onClick={() => { save(); close(); }}>Save</button>;\n}\n`;
const inlineEvent = transformReactDomSourceToScene(inlineEventSource, { filePath: 'fixtures/InlineEvent.jsx', componentName: 'InlineEvent' }).report;
writeJson('inline-event.json', inlineEvent);
assert(!inlineEvent.passed, 'inline event closure should fail');
assertDiagnostic(inlineEvent, 'CRT_TRANSFORM_UNSERIALIZABLE_EVENT');

const queue = createRepairQueue(unsupportedSelect, { dryRun: true });
writeJson('repair-queue.json', queue);
assert(queue.entries?.length >= 1, 'repair queue did not include unsupported select');
assert(queue.entries[0].suggestedAgentType, 'repair queue missing suggested agent type');
assert(queue.entries[0].ownedWriteScope?.length, 'repair queue missing owned write scope');
assert(queue.entries[0].requiredTests?.length, 'repair queue missing required tests');

if (cases.has('ast-source-location')) {
  console.log(JSON.stringify({ passed: true, sourceLocation: unsupportedSelect.diagnostics[0] }, null, 2));
} else {
  console.log(JSON.stringify({
    passed: true,
    generatedScene: path.relative(root, path.join(outDir, 'generated-dom-window.scene.json')),
    generatedModule: path.relative(root, path.join(generatedDir, 'settings-window.scene.js')),
    diagnostics: ['unsupported-select.json', 'dynamic-class.json', 'inline-event.json'],
    repairQueue: path.relative(root, path.join(outDir, 'repair-queue.json')),
  }, null, 2));
}

function writeJson(name, value) {
  fs.writeFileSync(path.join(outDir, name), `${JSON.stringify(value, null, 2)}\n`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertDiagnostic(report, ...codes) {
  const set = new Set(codes);
  assert(report.diagnostics.some((diagnostic) => set.has(diagnostic.code)), `expected diagnostic ${codes.join(' or ')}, got ${report.diagnostics.map((d) => d.code).join(', ')}`);
}

function hasType(node, type) {
  return collectTypes(node).has(type);
}

function collectTypes(node, set = new Set()) {
  if (!node) return set;
  set.add(node.type);
  (node.children || []).forEach((child) => collectTypes(child, set));
  return set;
}
