import { CRT_DIAGNOSTIC_CODES, createDiagnostic, createDiagnosticReport } from './diagnostics.js';
import { isSupportedTagName } from './tagMappings.js';
import { parseTailwindTokens } from './tailwindTokens.js';
import { assertDevOnlyUsage } from './devOnlyPolicy.js';
import { mapEventProps } from './eventMappings.js';

function locFor(sourceText, index) {
  const before = sourceText.slice(0, index);
  const lines = before.split(/\r?\n/);
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function source(file, text, index, component = null, precise = true) {
  if (!precise) return { file, line: null, column: null, component, sourceLocationPrecise: false };
  return { file, ...locFor(text, index), component, sourceLocationPrecise: true };
}

export function analyzeSourceText(sourceText, { filePath = 'inline.jsx', surface = 'PublicUI', sourceLocationPrecise = true, component = null } = {}) {
  const diagnostics = [];
  const makeSource = (index) => source(filePath, sourceText, index, component, sourceLocationPrecise);
  const tagPattern = /<\s*([A-Za-z][A-Za-z0-9.]*)\b/g;
  let match;
  while ((match = tagPattern.exec(sourceText))) {
    const name = match[1].split('.').pop();
    if (/^[a-z]/.test(name) || name.startsWith('Crt') || /^[A-Z]/.test(name)) {
      if (!isSupportedTagName(name) && !['Fragment'].includes(name)) diagnostics.push(createDiagnostic({
        code: /^[a-z]/.test(name) ? CRT_DIAGNOSTIC_CODES.UNSUPPORTED_TAG : CRT_DIAGNOSTIC_CODES.UNSUPPORTED_COMPONENT,
        message: `Unsupported CRT JSX element <${name}>`,
        source: makeSource(match.index),
        construct: { kind: /^[a-z]/.test(name) ? 'tag' : 'component', name },
        suggestedRepairs: ['addPrimitive', 'addAdapter', 'rewriteSource'],
      }));
    }
  }

  const classPattern = /className\s*=\s*(["'`])([^"'`]+)\1/g;
  while ((match = classPattern.exec(sourceText))) {
    diagnostics.push(...parseTailwindTokens(match[2], makeSource(match.index)).diagnostics);
  }

  const stylePattern = /style\s*=\s*\{/g;
  while ((match = stylePattern.exec(sourceText))) diagnostics.push(createDiagnostic({
    code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_STYLE,
    message: 'Inline JSX style object is unsupported in public CRT UI',
    source: makeSource(match.index),
    construct: { kind: 'style', name: 'style' },
    suggestedRepairs: ['rewriteSource', 'addTokenMapping'],
  }));

  const eventPattern = /\b(on[A-Z][A-Za-z0-9]*)\s*=/g;
  while ((match = eventPattern.exec(sourceText))) diagnostics.push(...mapEventProps({ [match[1]]: () => {} }, makeSource(match.index)).diagnostics);

  const devPattern = /\b(devOnly|domOnly)\b/g;
  while ((match = devPattern.exec(sourceText))) diagnostics.push(assertDevOnlyUsage({ filePath, surface, propName: match[1] }));

  return createDiagnosticReport({ source: filePath, diagnostics, meta: { analyzer: 'regex-jsx-static', sourceLocationPrecise } });
}

export function analyzeSourceFile(filePath, sourceText, options = {}) {
  if (sourceText == null) throw new Error('analyzeSourceFile requires source text in this frontend-only verifier');
  return analyzeSourceText(sourceText, { filePath, ...options });
}
