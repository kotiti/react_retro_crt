import { createCrtElement as h } from '../compileReactScene.js';

export function validCompilerFixture() {
  return h('Desktop', { id: 'fixture-desktop', bounds: { x: 0, y: 0, w: 320, h: 200 } },
    h('Window', { id: 'fixture-window', bounds: { x: 8, y: 8, w: 220, h: 150 }, action: { actionId: 'window.focus', payload: { windowId: 'fixture' } } },
      h('Titlebar', { id: 'fixture-titlebar', bounds: { x: 10, y: 10, w: 216, h: 26 }, title: 'Fixture', action: { actionId: 'window.drag', payload: { windowId: 'fixture' } } }),
      h('Text', { id: 'fixture-text', bounds: { x: 18, y: 52, w: 180, h: 24 }, className: 'text-amber font-bold' }, 'Hello CRT'),
      h('Button', { id: 'fixture-button', bounds: { x: 18, y: 88, w: 150, h: 30 }, action: { actionId: 'fixture.click' }, className: 'hover:border-green' }, 'Click'),
    ),
  );
}

export const unsupportedSourceFixture = `
export function BadPublicUi() {
  return <div className="animate-spin"><video style={{ width: 100 }} onMouseMove={() => null} domOnly /></div>;
}
`;
