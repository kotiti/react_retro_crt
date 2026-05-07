import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

export function createRepairQueue(report, { dryRun = true } = {}) {
  const entries = (report.diagnostics || []).map((diagnostic, index) => repairEntryForDiagnostic(diagnostic, index));
  return {
    version: 1,
    dryRun,
    source: report.source,
    generatedAt: new Date().toISOString(),
    entries,
  };
}

export function repairEntryForDiagnostic(diagnostic, index = 0) {
  const lane = laneForDiagnostic(diagnostic);
  return {
    id: `crt-repair-${String(index + 1).padStart(3, '0')}`,
    diagnosticCode: diagnostic.code,
    level: diagnostic.level,
    affectedFile: diagnostic.file || diagnostic.source,
    component: diagnostic.component,
    construct: diagnostic.construct,
    recommendedLane: lane.recommendedLane,
    suggestedAgentType: lane.suggestedAgentType,
    ownedWriteScope: lane.ownedWriteScope,
    requiredTests: lane.requiredTests,
    suggestions: diagnostic.suggestions || [],
    agentRepairable: diagnostic.agentRepairable !== false,
  };
}

function laneForDiagnostic(diagnostic) {
  switch (diagnostic.code) {
    case 'CRT_TRANSFORM_MISSING_ADAPTER':
    case 'CRT_TRANSFORM_UNSUPPORTED_TAG':
      return {
        recommendedLane: 'adapter-or-primitive',
        suggestedAgentType: 'executor',
        ownedWriteScope: ['src/framework/compiler/mappings/**', 'src/framework/registry/**', 'src/framework/renderers/**', 'tests/**'],
        requiredTests: ['node scripts/verify-react-dom-crt-transform.mjs', 'npm run test:e2e'],
      };
    case 'CRT_TRANSFORM_UNSUPPORTED_CLASS':
    case 'CRT_TRANSFORM_DYNAMIC_CLASS':
      return {
        recommendedLane: 'tailwind-token-or-source-rewrite',
        suggestedAgentType: 'executor',
        ownedWriteScope: ['src/framework/compiler/**', 'src/apps/**'],
        requiredTests: ['node scripts/verify-react-dom-crt-transform.mjs'],
      };
    case 'CRT_TRANSFORM_UNSERIALIZABLE_EVENT':
    case 'CRT_TRANSFORM_MISSING_ACTION':
      return {
        recommendedLane: 'action-registry-or-source-rewrite',
        suggestedAgentType: 'executor',
        ownedWriteScope: ['src/framework/compiler/mappings/actionRegistry.js', 'src/framework/interaction/**', 'src/apps/**'],
        requiredTests: ['node scripts/verify-react-dom-crt-transform.mjs', 'npm run test:e2e'],
      };
    case 'CRT_TRANSFORM_MISSING_RENDERER_MAPPING':
      return {
        recommendedLane: 'renderer-coverage',
        suggestedAgentType: 'test-engineer',
        ownedWriteScope: ['src/framework/renderers/**', 'src/display/**', 'scripts/verify-*.mjs'],
        requiredTests: ['npm run verify:framework', 'node scripts/verify-react-dom-crt-transform.mjs'],
      };
    default:
      return {
        recommendedLane: 'diagnostic-investigation',
        suggestedAgentType: 'verifier',
        ownedWriteScope: ['src/framework/compiler/**', 'test-artifacts/**'],
        requiredTests: ['node scripts/verify-react-dom-crt-transform.mjs'],
      };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const dryRun = process.argv.includes('--dry-run');
  const inputPath = process.argv.find((arg) => arg.endsWith('.json'));
  if (!inputPath) {
    console.error('Usage: node scripts/repair-crt-diagnostics.mjs --dry-run <diagnostics.json>');
    process.exit(1);
  }
  const absoluteInput = path.resolve(process.cwd(), inputPath);
  const report = JSON.parse(fs.readFileSync(absoluteInput, 'utf8'));
  const queue = createRepairQueue(report, { dryRun });
  const artifactDir = absoluteInput.includes(`${path.sep}test-artifacts${path.sep}`)
    ? path.dirname(absoluteInput)
    : path.join(root, 'test-artifacts', 'react-dom-crt-transform');
  const repairDir = path.join(root, '.crt', 'repair-queue');
  fs.mkdirSync(artifactDir, { recursive: true });
  fs.mkdirSync(repairDir, { recursive: true });
  fs.writeFileSync(path.join(artifactDir, 'repair-queue.json'), `${JSON.stringify(queue, null, 2)}\n`);
  fs.writeFileSync(path.join(repairDir, `${Date.now()}-repair-queue.json`), `${JSON.stringify(queue, null, 2)}\n`);
  console.log(JSON.stringify({ passed: true, entries: queue.entries.length, artifact: path.join(artifactDir, 'repair-queue.json') }, null, 2));
}
