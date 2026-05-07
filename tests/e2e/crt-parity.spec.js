function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function reset(page, url, crtEnabled) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate((enabled) => {
    window.localStorage.clear();
    window.__OS_STORE?.getState?.().resetDesktop?.();
    window.__OS_STORE?.setState?.({ crtEnabled: enabled, startOpen: false, hoverTargetId: null });
    window.__CRT_ACTION_LOG = [];
  }, crtEnabled);
  await page.waitForTimeout(250);
}

async function clickSourcePoint(page, x, y, options = {}) {
  const mapped = await page.evaluate(({ x, y }) => window.__sourceInputDebug?.sourceToClient?.(x, y) || { x, y }, { x, y });
  await page.mouse.click(mapped.x, mapped.y, { button: options.button || 'left', clickCount: options.clickCount || 1 });
}

async function safeClick(page, testId, options = {}) {
  const loc = page.getByTestId(testId).first();
  await loc.waitFor({ state: 'attached', timeout: 8000 });
  const isCrtOn = await page.getAttribute('[data-testid="crt-root"]', 'data-crt').catch(() => 'off');
  if (isCrtOn === 'on') {
    const mapped = await page.evaluate((id) => window.__sourceInputDebug?.centerToClient?.(id) || null, testId);
    if (mapped) {
      await page.mouse.click(mapped.x, mapped.y, { button: options.button || 'left', clickCount: options.clickCount || 1 });
      return;
    }
  }
  await loc.click({ force: true, ...options });
}

export async function runParityScenario(page, url, crtEnabled) {
  const label = crtEnabled ? 'playwright-crt-on' : 'playwright-crt-off';
  const steps = [];
  try {
    await reset(page, url, crtEnabled);
    steps.push('reset');
    await page.waitForSelector('[data-testid="crt-root"]');
    const initialMode = await page.getAttribute('[data-testid="crt-root"]', 'data-crt');
    expect(initialMode === (crtEnabled ? 'on' : 'off'), `expected CRT ${crtEnabled ? 'on' : 'off'}, got ${initialMode}`);

    await safeClick(page, 'desktop-icon-internet', { clickCount: 2 });
    await page.waitForSelector('[data-testid="window-internet"]', { timeout: 8000 });
    steps.push('open internet');
    await safeClick(page, 'internet-url');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('google.com');
    await safeClick(page, 'internet-load');
    await page.waitForTimeout(250);
    const internetText = await page.textContent('[data-testid="window-internet"]');
    expect(/blocks embedded frames|google\.com|Virtual browser|Search results/i.test(internetText || ''), 'internet shell did not render expected URL/search/blocked-frame content');
    steps.push('internet input/load');

    await clickSourcePoint(page, 180, 180, { button: 'right' });
    await page.waitForSelector('[data-testid="context-create-text"]', { timeout: 8000 });
    await safeClick(page, 'context-create-text');
    await page.waitForTimeout(150);
    const iconsAfterText = await page.$$('[data-crt-node="CrtIcon"]');
    expect(iconsAfterText.length >= 4, 'text file icon was not created');
    steps.push('context create text');

    await clickSourcePoint(page, 220, 220, { button: 'right' });
    await page.waitForSelector('[data-testid="context-create-folder"]', { timeout: 8000 });
    await safeClick(page, 'context-create-folder');
    await page.waitForTimeout(150);
    const folderId = await page.evaluate(() => Object.values(window.__OS_STORE.getState().desktopIcons).find((icon) => icon.kind === 'folder')?.id);
    expect(folderId, 'folder icon was not created');
    await safeClick(page, `desktop-icon-${folderId}`, { clickCount: 2 });
    await page.waitForSelector(`[data-testid="window-folder-${folderId}"]`, { timeout: 8000 });
    steps.push('context create/open folder');

    await safeClick(page, 'desktop-icon-doom', { clickCount: 2 });
    await page.waitForSelector('[data-testid="window-doom"]', { timeout: 8000 });
    await safeClick(page, 'doom-start');
    await page.waitForTimeout(400);
    const doomText = await page.textContent('[data-testid="window-doom"]');
    expect(/DOOM|START|ready|single player/i.test(doomText || ''), 'doom shell did not render/start expected runtime surface');
    steps.push('doom open/start');

    const clockBox = await page.locator('[data-testid="taskbar-clock"]').boundingBox();
    expect(clockBox && clockBox.width > 40, 'taskbar clock is missing');
    const hoverTarget = page.getByTestId('start-button');
    await hoverTarget.hover({ force: true });
    await page.waitForTimeout(80);
    steps.push('clock/hover');

    const actionIds = await page.evaluate(() => (window.__CRT_ACTION_LOG || []).map((item) => item.actionId));
    expect(actionIds.includes('internet.load'), 'internet.load action was not observed');
    expect(actionIds.includes('doom.start'), 'doom.start action was not observed');
    await page.evaluate(({ name, steps, actionIds }) => {
      window.__CRT_E2E_RESULT__ = { name, steps, actionIds, state: window.__OS_STORE.getState() };
    }, { name: label, steps, actionIds });
    return { name: label, passed: true, steps, actionIds };
  } catch (error) {
    await page.screenshot({ path: `test-artifacts/react-crt-compiler/${label}.png`, fullPage: true }).catch(() => {});
    return { name: label, passed: false, error: error.message, steps };
  }
}
