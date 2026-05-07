import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const destination = path.resolve(process.argv[2] || 'D:/Project/react_retro_crt');
const outDir = path.resolve('test-artifacts/public-repo-os-desktop-redesign');
mkdirSync(outDir, { recursive: true });

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (['.git', 'node_modules', 'dist', 'test-artifacts'].includes(entry.name)) return [];
    if (entry.isDirectory()) return walk(full);
    return [full];
  });
}

function rel(file) {
  return path.relative(destination, file).replaceAll('\\', '/');
}

function check(name, passed, details = {}) {
  return { name, passed: Boolean(passed), ...details };
}

const required = [
  'src',
  'public',
  'README.md',
  'DESIGN.md',
  'package.json',
  'package-lock.json',
  'vite.config.js',
  'index.html',
  '.crt/dev-only-allowlist.json',
  '.crt/generated/settings-window.scene.js',
  'tests/e2e/run-e2e.mjs',
];

const exactScripts = new Set([
  'scripts/export-public.ps1',
  'scripts/repair-crt-diagnostics.mjs',
  'scripts/verify-retro-crt.mjs',
  'scripts/verify-crt-profile.mjs',
  'scripts/verify-architecture-boundaries.mjs',
  'scripts/verify-public-export.mjs',
  'scripts/verify-framework.mjs',
  'scripts/verify-crt-compiler.mjs',
  'scripts/verify-react-dom-crt-transform.mjs',
]);

const denied = [
  '.age' + 'nts',
  '.cla' + 'ude',
  '.cod' + 'ex',
  '.Cod' + 'ex',
  '.o' + 'mx',
  'brain',
  'CLI-RPG',
  '.code-review-graph',
];

const files = walk(destination).map(rel);
const scripts = files.filter((file) => file.startsWith('scripts/'));
const markerScanExclusions = new Set([
  '.gitignore',
  'scripts/export-public.ps1',
  'scripts/verify-public-export.mjs',
]);
const textFiles = files.filter((file) => (
  /\.(md|mjs|js|jsx|json|css|html|ps1|gitignore)$/i.test(file)
  && !markerScanExclusions.has(file)
));
const privateMarkers = [];
for (const file of textFiles) {
  const source = readFileSync(path.join(destination, file), 'utf8');
  for (const marker of ['.o' + 'mx', '.cla' + 'ude', '.age' + 'nts', 'brain/' + 'wiki', 'D:' + '\\\\Project' + '\\\\CLI_UX']) {
    if (source.includes(marker) && !(file === 'README.md' && marker === 'D:\\Project\\CLI_UX')) {
      privateMarkers.push({ file, marker });
    }
  }
}

const gitignoreText = existsSync(path.join(destination, '.gitignore'))
  ? readFileSync(path.join(destination, '.gitignore'), 'utf8')
  : '';

const checks = [
  check('destination exists', existsSync(destination) && statSync(destination).isDirectory(), { destination }),
  check('destination is a git repo', existsSync(path.join(destination, '.git'))),
  ...required.map((item) => check(`required path exists: ${item}`, existsSync(path.join(destination, item)))),
  check('scripts are exact public allowlist', scripts.every((file) => exactScripts.has(file)) && [...exactScripts].every((file) => scripts.includes(file)), { scripts }),
  check('denylisted paths are absent', denied.every((item) => !existsSync(path.join(destination, item))), { denied }),
  check('private markers are absent from public text files', privateMarkers.length === 0, { privateMarkers }),
  check('public .gitignore blocks generated/private artifacts', [
    '.o' + 'mx/',
    'brain/',
    'node_modules/',
    'dist/',
  ].every((entry) => gitignoreText.includes(entry))),
];

const summary = {
  destination,
  passed: checks.every((item) => item.passed),
  checks,
  failures: checks.filter((item) => !item.passed),
};

writeFileSync(path.join(outDir, 'public-export-check.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.passed) process.exit(1);
