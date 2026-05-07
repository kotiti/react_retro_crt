import { compileReactScene, createCrtElement } from '../../framework/compiler/compileReactScene.js';
import { OsDemoScene } from './OsDemoScene.js';

export function compileOsDemoScene(state, { geometry } = {}) {
  const element = createCrtElement(OsDemoScene, { state, geometry });
  const result = compileReactScene(element, { source: 'src/apps/os-demo/OsDemoScene.js', component: 'OsDemoScene', mode: 'react-source-transform' });
  if (!result.passed) {
    const message = result.diagnostics.map((diag) => `${diag.code}: ${diag.message}`).join('; ');
    throw new Error(`OS demo CRT compilation failed: ${message}`);
  }
  return result;
}

