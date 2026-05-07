import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { runParityScenario } from './crt-parity.spec.js';
import { runCompilerDiagnosticsScenario } from './crt-compiler-diagnostics.spec.js';
import { runReactDomTransformScenario } from './react-dom-crt-transform.spec.js';

const root = process.cwd();
const outDir = path.join(root, 'test-artifacts/react-crt-compiler');
const transformOutDir = path.join(root, 'test-artifacts/react-dom-crt-transform');
mkdirSync(outDir, { recursive: true });
mkdirSync(transformOutDir, { recursive: true });
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const found = String(address.port);
      probe.close(() => resolve(found));
    });
  });
}
const port = process.env.E2E_PORT || await getFreePort();
const url = `http://127.0.0.1:${port}`;

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
async function waitForServer(timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await wait(500);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const childEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => key && !key.startsWith('=')));

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], {
  cwd: root,
  env: { ...childEnv, BROWSER: 'none' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
server.stdout.on('data', (d) => { logs += d.toString(); });
server.stderr.on('data', (d) => { logs += d.toString(); });

const results = [];
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') results.push({ type: 'console-error', text: msg.text() }); });
  results.push(await runCompilerDiagnosticsScenario(page, url));
  results.push(await runReactDomTransformScenario(page, url, false));
  results.push(await runReactDomTransformScenario(page, url, true));
  results.push(await runParityScenario(page, url, false));
  results.push(await runParityScenario(page, url, true));
} finally {
  await browser?.close().catch(() => {});
  server.kill();
}

const passed = results.every((item) => item.passed);
for (const item of results) {
  if (item?.smoke && (item.name === 'playwright-crt-on' || item.name === 'playwright-crt-off')) {
    writeFileSync(path.join(transformOutDir, `${item.name}.json`), JSON.stringify(item, null, 2));
  } else if (item?.name === 'playwright-crt-on' || item?.name === 'playwright-crt-off') {
    writeFileSync(path.join(outDir, `${item.name}.json`), JSON.stringify(item, null, 2));
  }
}
writeFileSync(path.join(outDir, 'playwright-results.json'), JSON.stringify({ passed, results, serverLogs: logs.slice(-4000) }, null, 2));
if (!passed) {
  console.error(JSON.stringify({ passed, results, serverLogs: logs.slice(-4000) }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ passed, results }, null, 2));
