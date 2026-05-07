import { CRT_DIAGNOSTIC_CODES, createDiagnostic, createDiagnosticReport } from './diagnostics.js';

export const DEV_ONLY_ALLOWED_SURFACES = Object.freeze(new Set(['Tweaks', 'DebugOverlay', 'DiagnosticsPanel']));
export const PUBLIC_UI_PATTERNS = Object.freeze([/src[\\/]apps[\\/]os-demo[\\/]/, /src[\\/]App\.jsx$/]);

export function isPublicDemoPath(filePath = '') {
  return PUBLIC_UI_PATTERNS.some((pattern) => pattern.test(filePath.replaceAll('\\', '/')));
}

export function parseDevOnlyAllowlist(raw) {
  const parsed = JSON.parse(String(raw || '').replace(/^\uFEFF/, ''));
  return Array.isArray(parsed.entries) ? parsed.entries : [];
}

export function loadDevOnlyAllowlist(raw) {
  return parseDevOnlyAllowlist(raw);
}

export function validateDevOnlyAllowlist(entries, { root = process.cwd(), source = '.crt/dev-only-allowlist.json' } = {}) {
  const diagnostics = [];
  const required = ['path', 'owner', 'reason', 'expiry', 'allowedSurface', 'parityExclusion', 'reviewCommand'];
  entries.forEach((entry, index) => {
    required.forEach((field) => {
      if (!entry[field]) diagnostics.push(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.DEV_ONLY_SCOPE_VIOLATION,
        message: `devOnly allowlist entry ${index} is missing ${field}`,
        source: { file: source, line: index + 1, column: 1 },
        construct: { kind: 'allowlist-entry', name: field },
      }));
    });
    if (entry.allowedSurface && !DEV_ONLY_ALLOWED_SURFACES.has(entry.allowedSurface)) diagnostics.push(createDiagnostic({
      code: CRT_DIAGNOSTIC_CODES.DEV_ONLY_SCOPE_VIOLATION,
      message: `Invalid devOnly surface ${entry.allowedSurface}`,
      source: { file: source, line: index + 1, column: 1 },
      construct: { kind: 'allowlist-entry', name: entry.allowedSurface },
    }));
    if (isPublicDemoPath(entry.path || '')) diagnostics.push(createDiagnostic({
      code: CRT_DIAGNOSTIC_CODES.DEV_ONLY_SCOPE_VIOLATION,
      message: `Public/demo source cannot be devOnly: ${entry.path}`,
      source: { file: source, line: index + 1, column: 1 },
      construct: { kind: 'allowlist-entry', name: entry.path },
    }));
  });
  return createDiagnosticReport({ source, diagnostics, meta: { entries: entries.length, root } });
}

export function assertDevOnlyUsage({ filePath, surface, propName = 'devOnly' }) {
  if (isPublicDemoPath(filePath)) {
    return createDiagnostic({
      code: propName === 'domOnly' ? CRT_DIAGNOSTIC_CODES.DOM_ONLY_FORBIDDEN : CRT_DIAGNOSTIC_CODES.DEV_ONLY_SCOPE_VIOLATION,
      message: `${propName} is forbidden in public/demo CRT UI source`,
      source: { file: filePath, sourceLocationPrecise: false },
      construct: { kind: 'prop', name: propName, surface },
      suggestedRepairs: ['moveToTweaks', 'rewriteSource'],
    });
  }
  if (!DEV_ONLY_ALLOWED_SURFACES.has(surface)) {
    return createDiagnostic({
      code: CRT_DIAGNOSTIC_CODES.DEV_ONLY_SCOPE_VIOLATION,
      message: `${propName} requires Tweaks, DebugOverlay, or DiagnosticsPanel surface`,
      source: { file: filePath, sourceLocationPrecise: false },
      construct: { kind: 'prop', name: propName, surface },
    });
  }
  return null;
}
