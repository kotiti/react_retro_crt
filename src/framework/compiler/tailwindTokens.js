import { CRT_DIAGNOSTIC_CODES, createDiagnostic } from './diagnostics.js';

export const SUPPORTED_TAILWIND_TOKENS = Object.freeze(new Set([
  'absolute','relative','flex','grid','block','inline-block','hidden',
  'text-left','text-center','text-right','font-normal','font-semibold','font-bold','font-black',
  'text-amber','text-cyan','text-green','text-dim','text-text','text-black',
  'bg-panel','bg-panel2','bg-black','border','border-dim','border-amber','border-green',
  'hover:border-green','hover:text-amber','active:border-green','selected:bg-title',
]));

const PREFIXES = [/^gap-\d+$/, /^p[xy]?-\d+$/, /^m[xy]?-\d+$/, /^w-\d+$/, /^h-\d+$/, /^min-w-\d+$/, /^min-h-\d+$/, /^text-(xs|sm|base|lg|xl|2xl|3xl)$/];

export function parseTailwindTokens(className = '', source = {}) {
  const tokens = String(className || '').split(/\s+/).filter(Boolean);
  const diagnostics = [];
  const style = {};
  for (const token of tokens) {
    const supported = SUPPORTED_TAILWIND_TOKENS.has(token) || PREFIXES.some((pattern) => pattern.test(token));
    if (!supported) {
      diagnostics.push(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_CLASS,
        message: `Unsupported CRT class token "${token}"`,
        source,
        construct: { kind: 'class', name: token },
        suggestedRepairs: ['addTokenMapping', 'rewriteSource', 'documentDevOnlyException'],
      }));
      continue;
    }
    if (token.startsWith('text-') && ['text-amber','text-cyan','text-green','text-dim','text-text','text-black'].includes(token)) style.color = token.replace('text-', '');
    if (token === 'text-center') style.align = 'center';
    if (token === 'text-right') style.align = 'right';
    if (token === 'font-bold') style.weight = 700;
    if (token === 'font-black') style.weight = 900;
  }
  return { tokens, style, diagnostics };
}
