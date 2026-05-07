import { createCrtElement } from '../compiler/compileReactScene.js';

export function primitiveFactory(type) {
  return function CrtPrimitive({ id, bounds, action, children, ...props }) {
    return createCrtElement(type, { id, bounds, action, ...props }, ...[].concat(children || []));
  };
}
