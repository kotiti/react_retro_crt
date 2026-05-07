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
  await page.waitForTimeout(200);
}

export async function runReactDomTransformScenario(page, url, crtEnabled) {
  const name = crtEnabled ? 'playwright-crt-on' : 'playwright-crt-off';
  const demoUrl = `${url}${url.includes('?') ? '&' : '?'}crtTransformDemo=1`;
  const steps = [];
  try {
    await reset(page, demoUrl, crtEnabled);
    steps.push('reset');
    const mode = await page.getAttribute('[data-testid="crt-root"]', 'data-crt');
    expect(mode === (crtEnabled ? 'on' : 'off'), `expected CRT ${crtEnabled ? 'on' : 'off'}, got ${mode}`);
    const smoke = await page.evaluate(() => window.__CRT_DOM_TRANSFORM_SMOKE__);
    expect(smoke?.generated === true, 'generated DOM transform scene is not exposed to browser runtime');
    expect(smoke.rootType === 'CrtWindow', `generated root type mismatch: ${smoke?.rootType}`);
    expect((smoke.childTypes || []).includes('CrtTitlebar'), 'generated scene missing CrtTitlebar in browser runtime');
    expect((smoke.childTypes || []).includes('CrtButton'), 'generated scene missing CrtButton in browser runtime');
    expect(smoke.buttonAction === 'settings.close', `generated button action mismatch: ${smoke?.buttonAction}`);
    steps.push('generated scene contract exposed');

    await page.waitForSelector('[data-testid="settings"]', { state: 'visible', timeout: 5000 });
    const visibleTitle = await page.locator('[data-testid="settings-titlebar"]').textContent();
    const closeLabel = await page.locator('[data-testid="settings-close"]').textContent();
    expect(visibleTitle?.includes('Settings'), 'generated Settings titlebar is not visible');
    expect(closeLabel?.includes('Close'), 'generated Settings close button is not visible');
    steps.push('generated scene rendered visibly');

    if (crtEnabled) {
      const point = await page.evaluate(() => window.__sourceInputDebug?.centerToClient?.('settings-close'));
      expect(point?.x && point?.y, 'CRT source input could not map generated settings-close');
      await page.mouse.click(point.x, point.y);
    } else {
      await page.locator('[data-testid="settings-close"]').click();
    }
    await page.waitForFunction(() => (window.__CRT_ACTION_LOG || []).some((entry) => entry.actionId === 'settings.close'), null, { timeout: 3000 });
    steps.push('generated scene action dispatched');
    const actions = await page.evaluate(() => window.__CRT_ACTION_LOG || []);
    return { name, passed: true, steps, smoke, actions };
  } catch (error) {
    await page.screenshot({ path: `test-artifacts/react-dom-crt-transform/${name}.png`, fullPage: true }).catch(() => {});
    return { name, passed: false, error: error.message, steps };
  }
}
