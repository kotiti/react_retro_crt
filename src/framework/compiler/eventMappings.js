import { CRT_DIAGNOSTIC_CODES, createDiagnostic } from './diagnostics.js';

export const SUPPORTED_EVENT_PROPS = Object.freeze(new Set(['onClick', 'onDoubleClick', 'onPointerDown', 'onContextMenu', 'onFocus', 'onChange', 'onKeyDown']));

export function mapEventProps(props = {}, source = {}) {
  const diagnostics = [];
  let action = props.action || props.onClickAction || null;
  let changeAction = props.changeAction || null;
  let submitAction = props.submitAction || null;
  Object.keys(props).filter((key) => /^on[A-Z]/.test(key)).forEach((key) => {
    if (!SUPPORTED_EVENT_PROPS.has(key)) {
      diagnostics.push(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_EVENT,
        message: `Unsupported event prop ${key}; map it to a SceneNode action descriptor first`,
        source,
        construct: { kind: 'event', name: key },
        suggestedRepairs: ['addEventMapping', 'rewriteSource'],
      }));
    }
    if (typeof props[key] === 'function' && !props.action && !props.onClickAction && key !== 'onChange') {
      diagnostics.push(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_EVENT,
        message: `Function event handler ${key} is not CRT-serializable; use action descriptors`,
        source,
        construct: { kind: 'event', name: key },
        suggestedRepairs: ['rewriteSource'],
      }));
    }
  });
  return { action, changeAction, submitAction, diagnostics };
}
