import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const outDir = path.join(root, 'test-artifacts/react-crt-compiler');
mkdirSync(outDir, { recursive: true });
const file = (...parts) => path.join(root, ...parts);
const read = (...parts) => readFileSync(file(...parts), 'utf8');
const importModule = async (...parts) => import(pathToFileURL(file(...parts)).href);
const check = (name, passed, details = {}) => ({ name, passed: Boolean(passed), ...details });
const checks = [];

const { compileReactScene, createCrtElement } = await importModule('src/framework/compiler/compileReactScene.js');
const { analyzeSourceText } = await importModule('src/framework/compiler/analyzeSourceFile.js');
const { parseDevOnlyAllowlist, validateDevOnlyAllowlist } = await importModule('src/framework/compiler/devOnlyPolicy.js');
const { assertDiagnosticShape, CRT_DIAGNOSTIC_CODES, createDiagnosticReport, createDiagnostic } = await importModule('src/framework/compiler/diagnostics.js');
const { validCompilerFixture, unsupportedSourceFixture } = await importModule('src/framework/compiler/fixtures/compilerFixtures.js');
const { validateScene } = await importModule('src/framework/scene/validateScene.js');
const { PRIMITIVE_REGISTRY } = await importModule('src/framework/registry/primitiveRegistry.js');
const { CRT_RENDERED_NODE_TYPES, CRT_RENDERER_DOCUMENTED_NOOP_NODE_TYPES } = await importModule('src/framework/renderers/crt/CrtCanvasRenderer.js');

function extractExportedStringArray(source, exportName) {
  const pattern = new RegExp(`export\\s+const\\s+${exportName}\\s*=\\s*Object\\.freeze\\(\\[([\\s\\S]*?)\\]\\);`);
  const match = source.match(pattern);
  if (!match) return [];
  return [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]);
}
const DOM_RENDERED_NODE_TYPES = extractExportedStringArray(read('src/framework/renderers/dom/DomRenderer.jsx'), 'DOM_RENDERED_NODE_TYPES');

const valid = compileReactScene(validCompilerFixture(), { source: 'src/framework/compiler/fixtures/validCompilerFixture.jsx' });
const validSceneValidation = validateScene(valid.scene);
checks.push(check('runtime compiler compiles supported React fixture', valid.passed && validSceneValidation.passed, { diagnostics: valid.diagnostics, validation: validSceneValidation }));
writeFileSync(path.join(outDir, 'valid-scene.json'), JSON.stringify(valid.scene, null, 2));

const unsupported = analyzeSourceText(unsupportedSourceFixture, { filePath: 'src/apps/os-demo/UnsupportedFixture.jsx', surface: 'PublicUI' });
const unsupportedCodes = new Set(unsupported.diagnostics.map((diag) => diag.code));
checks.push(check('static analyzer emits required unsupported diagnostics', !unsupported.passed && [
  CRT_DIAGNOSTIC_CODES.UNSUPPORTED_TAG,
  CRT_DIAGNOSTIC_CODES.UNSUPPORTED_CLASS,
  CRT_DIAGNOSTIC_CODES.UNSUPPORTED_STYLE,
  CRT_DIAGNOSTIC_CODES.UNSUPPORTED_EVENT,
  CRT_DIAGNOSTIC_CODES.DOM_ONLY_FORBIDDEN,
].every((code) => unsupportedCodes.has(code)), { codes: [...unsupportedCodes] }));
checks.push(check('diagnostics JSON shape is stable', assertDiagnosticShape(unsupported), { diagnostics: unsupported.diagnostics }));
writeFileSync(path.join(outDir, 'unsupported-fixture.json'), JSON.stringify(unsupported, null, 2));

const imprecise = analyzeSourceText('<video />', {
  filePath: 'src/apps/os-demo/GeneratedPanel.jsx',
  surface: 'PublicUI',
  sourceLocationPrecise: false,
  component: 'GeneratedPanel',
});
checks.push(check('static analyzer fallback diagnostics preserve imprecise source metadata',
  imprecise.diagnostics.some((diag) => diag.code === CRT_DIAGNOSTIC_CODES.UNSUPPORTED_TAG
    && diag.source?.sourceLocationPrecise === false
    && diag.source?.file === 'src/apps/os-demo/GeneratedPanel.jsx'
    && diag.source?.component === 'GeneratedPanel'),
  { diagnostics: imprecise.diagnostics }));

const allowlist = parseDevOnlyAllowlist(read('.crt/dev-only-allowlist.json'));
const allowlistReport = validateDevOnlyAllowlist(allowlist, { root });
checks.push(check('devOnly allowlist validates and excludes public/demo source', allowlistReport.passed, { diagnostics: allowlistReport.diagnostics }));

const publicDomOnly = analyzeSourceText('export function Demo(){ return <div domOnly /> }', { filePath: 'src/apps/os-demo/Demo.jsx', surface: 'PublicUI' });
checks.push(check('public/demo domOnly fails strict policy', publicDomOnly.diagnostics.some((diag) => diag.code === CRT_DIAGNOSTIC_CODES.DOM_ONLY_FORBIDDEN), { diagnostics: publicDomOnly.diagnostics }));

const legacyAdapter = compileReactScene(createCrtElement('CrtSceneAdapter', { scene: valid.scene, sourceName: 'legacy' }), { source: 'src/apps/os-demo/LegacyAdapter.jsx', component: 'LegacyAdapter' });
checks.push(check('legacy CrtSceneAdapter is not mapped by public/runtime compiler', !legacyAdapter.passed && legacyAdapter.diagnostics.some((diag) => diag.code === CRT_DIAGNOSTIC_CODES.UNSUPPORTED_TAG || diag.code === CRT_DIAGNOSTIC_CODES.UNSUPPORTED_COMPONENT), { diagnostics: legacyAdapter.diagnostics }));

const rawSceneBypass = compileReactScene(valid.scene, { source: 'src/apps/os-demo/RawSceneBypass.jsx', component: 'RawSceneBypass' });
checks.push(check('raw SceneNode bypass fails public/runtime compiler', !rawSceneBypass.passed && rawSceneBypass.diagnostics.some((diag) => /Raw SceneNode input is forbidden/.test(diag.message)), { diagnostics: rawSceneBypass.diagnostics }));

const registryTypes = Object.keys(PRIMITIVE_REGISTRY);
const domSet = new Set(DOM_RENDERED_NODE_TYPES);
const crtSet = new Set(CRT_RENDERED_NODE_TYPES);
const noops = new Set(CRT_RENDERER_DOCUMENTED_NOOP_NODE_TYPES);
const missingDom = registryTypes.filter((type) => !domSet.has(type));
const missingCrt = registryTypes.filter((type) => !crtSet.has(type) && !noops.has(type));
checks.push(check('DOM renderer explicitly covers every registered primitive', missingDom.length === 0, { missingDom }));
checks.push(check('CRT renderer explicitly covers every registered primitive or documented no-op', missingCrt.length === 0, { missingCrt, documentedNoops: [...noops] }));

const app = read('src/App.jsx');
const osDemoCompiler = read('src/apps/os-demo/compileOsDemoScene.js');
const osDemoSource = read('src/apps/os-demo/OsDemoScene.js');
const osDemoCombined = osDemoCompiler + osDemoSource;
checks.push(check('App runtime consumes compiler-backed OS demo scene', /compileOsDemoScene/.test(app) && !/buildOsScene\(/.test(app), { appImport: /compileOsDemoScene/.test(app) }));
checks.push(check('legacy buildScene adapter file has been deleted instead of guarded', !existsSync(file('src/framework/scene/buildScene.js')), { removed: 'src/framework/scene/buildScene.js' }));
checks.push(check('OS demo source is React-authored and transformed without legacy SceneNode adapter', /createCrtElement/.test(osDemoSource) && /compileReactScene/.test(osDemoCompiler) && !/CrtSceneAdapter|buildOsSceneModel|createSceneNode/.test(osDemoCombined), { osDemo: 'src/apps/os-demo' }));

const domRenderer = read('src/framework/renderers/dom/DomRenderer.jsx');
const forbiddenBusiness = [/internet\.load/, /doom\.start/, /notepad\.save/, /createTextFile\(/, /createFolder\(/, /deleteVfsItem\(/];
const rendererViolations = forbiddenBusiness.filter((pattern) => pattern.test(domRenderer)).map(String);
checks.push(check('DOM renderer has no public app-specific business action branches', rendererViolations.length === 0, { rendererViolations }));

const sourceCanvas = read('src/display/source-canvas/SourceCanvas.jsx');
const sourceHitModel = read('src/ui/layout/sourceHitModel.js');
const sourceCanvasRenderer = read('src/display/source-canvas/canvasSourceRenderer.js');
checks.push(check('CRT source canvas and hit model do not rebuild legacy manual scene',
  !/drawOsCanvas|buildOsScene|useOsStore/.test(sourceCanvas)
    && !/drawOsCanvas|buildOsScene/.test(sourceCanvasRenderer)
    && !/buildOsScene/.test(sourceHitModel),
  { files: ['SourceCanvas.jsx', 'canvasSourceRenderer.js', 'sourceHitModel.js'] }));

const diagnosticsReport = createDiagnosticReport({
  source: 'scripts/verify-crt-compiler.mjs',
  diagnostics: checks.filter((item) => !item.passed).map((item) => createDiagnostic({
    code: CRT_DIAGNOSTIC_CODES.SCENE_VALIDATION_FAILED,
    message: `Verification failed: ${item.name}`,
    source: { file: 'scripts/verify-crt-compiler.mjs', sourceLocationPrecise: false },
    construct: { kind: 'verification-check', name: item.name },
  })),
  meta: { checks: checks.length },
});
writeFileSync(path.join(outDir, 'diagnostics.json'), JSON.stringify(diagnosticsReport, null, 2));

const result = { passed: checks.every((item) => item.passed), checks, failures: checks.filter((item) => !item.passed) };
writeFileSync(path.join(outDir, 'verify-crt-compiler.json'), JSON.stringify(result, null, 2));
if (!result.passed) {
  console.error(JSON.stringify(result, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(result, null, 2));

