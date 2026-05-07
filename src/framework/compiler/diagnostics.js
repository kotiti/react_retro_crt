export const DIAGNOSTIC_VERSION = 1;

export const CRT_DIAGNOSTIC_CODES = Object.freeze({
  UNSUPPORTED_TAG: 'CRT_UNSUPPORTED_TAG',
  UNSUPPORTED_COMPONENT: 'CRT_UNSUPPORTED_COMPONENT',
  UNSUPPORTED_CLASS: 'CRT_UNSUPPORTED_CLASS',
  UNSUPPORTED_STYLE: 'CRT_UNSUPPORTED_STYLE',
  UNSUPPORTED_EVENT: 'CRT_UNSUPPORTED_EVENT',
  UNSUPPORTED_DYNAMIC_CHILDREN: 'CRT_UNSUPPORTED_DYNAMIC_CHILDREN',
  DOM_ONLY_FORBIDDEN: 'CRT_DOM_ONLY_FORBIDDEN',
  DEV_ONLY_SCOPE_VIOLATION: 'CRT_DEV_ONLY_SCOPE_VIOLATION',
  MISSING_REQUIRED_PROP: 'CRT_MISSING_REQUIRED_PROP',
  MISSING_RENDERER_MAPPING: 'CRT_MISSING_RENDERER_MAPPING',
  SCENE_VALIDATION_FAILED: 'CRT_SCENE_VALIDATION_FAILED',
});

const DEFAULT_REPAIRS = Object.freeze(['addPrimitive', 'addAdapter', 'rewriteSource', 'documentDevOnlyException']);

export function createDiagnostic({
  code,
  severity = 'error',
  message,
  source = {},
  construct = {},
  suggestedRepairs = DEFAULT_REPAIRS,
  agentRepairable = true,
}) {
  return {
    code,
    severity,
    message,
    source: {
      file: source.file || null,
      line: Number.isFinite(source.line) ? source.line : null,
      column: Number.isFinite(source.column) ? source.column : null,
      component: source.component || null,
      sourceLocationPrecise: source.sourceLocationPrecise !== false,
    },
    construct,
    suggestedRepairs,
    agentRepairable: Boolean(agentRepairable),
  };
}

export function createDiagnosticReport({ source = 'runtime', diagnostics = [], meta = {} } = {}) {
  const errors = diagnostics.filter((item) => item.severity !== 'warning');
  return {
    version: DIAGNOSTIC_VERSION,
    passed: errors.length === 0,
    source,
    diagnostics,
    meta,
  };
}

export function formatDiagnostics(report) {
  return (report.diagnostics || [])
    .map((d) => `${d.severity.toUpperCase()} ${d.code} ${d.source?.file || report.source}:${d.source?.line || '?'}:${d.source?.column || '?'} - ${d.message}`)
    .join('\n');
}

export function assertDiagnosticShape(report) {
  if (!report || report.version !== DIAGNOSTIC_VERSION || typeof report.passed !== 'boolean' || !Array.isArray(report.diagnostics)) return false;
  return report.diagnostics.every((diag) => diag.code && diag.severity && diag.message && diag.source && diag.construct && Array.isArray(diag.suggestedRepairs) && typeof diag.agentRepairable === 'boolean');
}
