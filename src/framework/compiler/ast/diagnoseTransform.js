export const CRT_TRANSFORM_CODES = Object.freeze({
  UNSUPPORTED_TAG: 'CRT_TRANSFORM_UNSUPPORTED_TAG',
  UNSUPPORTED_COMPONENT: 'CRT_TRANSFORM_UNSUPPORTED_COMPONENT',
  AMBIGUOUS_CONTAINER: 'CRT_TRANSFORM_AMBIGUOUS_CONTAINER',
  UNSUPPORTED_CLASS: 'CRT_TRANSFORM_UNSUPPORTED_CLASS',
  DYNAMIC_CLASS: 'CRT_TRANSFORM_DYNAMIC_CLASS',
  UNSUPPORTED_STYLE: 'CRT_TRANSFORM_UNSUPPORTED_STYLE',
  UNSERIALIZABLE_EVENT: 'CRT_TRANSFORM_UNSERIALIZABLE_EVENT',
  MISSING_ACTION: 'CRT_TRANSFORM_MISSING_ACTION',
  MISSING_REQUIRED_PROP: 'CRT_TRANSFORM_MISSING_REQUIRED_PROP',
  MISSING_ADAPTER: 'CRT_TRANSFORM_MISSING_ADAPTER',
  MISSING_PRIMITIVE: 'CRT_TRANSFORM_MISSING_PRIMITIVE',
  MISSING_RENDERER_MAPPING: 'CRT_TRANSFORM_MISSING_RENDERER_MAPPING',
  SCENE_VALIDATION_FAILED: 'CRT_TRANSFORM_SCENE_VALIDATION_FAILED',
  DOM_ONLY_FORBIDDEN: 'CRT_TRANSFORM_DOM_ONLY_FORBIDDEN',
});

export function transformLocation(node, file = '<inline>') {
  return {
    file,
    line: node?.loc?.start?.line ?? null,
    column: node?.loc?.start?.column != null ? node.loc.start.column + 1 : null,
  };
}

export function createTransformDiagnostic({
  code,
  level = 'error',
  file,
  line = null,
  column = null,
  component,
  construct = {},
  message,
  suggestions = [],
  agentRepairable = true,
}) {
  return { level, code, file, line, column, component, construct, message, suggestions, agentRepairable };
}

export function createTransformReport({ source, component = null, diagnostics = [], generated = null }) {
  return {
    version: 2,
    passed: diagnostics.filter((diagnostic) => diagnostic.level !== 'warning').length === 0,
    mode: 'react-dom-transform',
    source,
    component,
    generated,
    diagnostics,
  };
}

export function suggestionsFor(code, construct = {}) {
  if (code === CRT_TRANSFORM_CODES.UNSUPPORTED_TAG) {
    return [
      { kind: 'addPrimitive', target: `Crt${capitalize(construct.name || 'Control')}` },
      { kind: 'addAdapter', target: `${construct.name || 'unknown'}ToCrtAdapter` },
      { kind: 'rewriteSource', target: 'supported CrtButton/CrtMenu/CrtPanel pattern' },
    ];
  }
  if (code === CRT_TRANSFORM_CODES.DYNAMIC_CLASS) {
    return [
      { kind: 'rewriteSource', target: 'static variant map with complete class strings' },
      { kind: 'addTokenMapping', target: 'compiler/mappings/tailwind token rule' },
    ];
  }
  if (code === CRT_TRANSFORM_CODES.UNSERIALIZABLE_EVENT) {
    return [
      { kind: 'rewriteSource', target: 'data-crt-action="settings.saveAndClose"' },
      { kind: 'addActionMapping', target: 'compiler/mappings/actionRegistry.js' },
    ];
  }
  if (code === CRT_TRANSFORM_CODES.UNSUPPORTED_CLASS) {
    return [
      { kind: 'addTokenMapping', target: `Tailwind token ${construct.name || 'unknown'}` },
      { kind: 'rewriteSource', target: 'supported static CRT token' },
    ];
  }
  return [{ kind: 'inspect', target: 'compiler mapping or renderer coverage' }];
}

function capitalize(value) {
  return String(value).slice(0, 1).toUpperCase() + String(value).slice(1);
}
