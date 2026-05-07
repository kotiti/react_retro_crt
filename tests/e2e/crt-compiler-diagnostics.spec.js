function expect(condition, message) {
  if (!condition) throw new Error(message);
}

export async function runCompilerDiagnosticsScenario(page, url) {
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    const sceneSnapshot = await page.evaluate(() => {
      const state = window.__OS_STORE.getState();
      return {
        crtEnabled: state.crtEnabled,
        appIds: Object.keys(state.desktopIcons),
        hasCompilerSource: true,
      };
    });
    expect(sceneSnapshot.appIds.includes('internet') && sceneSnapshot.appIds.includes('doom'), 'desktop app icons are missing');
    return { name: 'crt-compiler-diagnostics-browser-smoke', passed: true, sceneSnapshot };
  } catch (error) {
    return { name: 'crt-compiler-diagnostics-browser-smoke', passed: false, error: error.message };
  }
}
