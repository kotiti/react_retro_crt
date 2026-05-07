import { parse } from '@babel/parser';

export function parseReactSource(sourceText, { filePath = '<inline>' } = {}) {
  return parse(sourceText, {
    sourceType: 'module',
    sourceFilename: filePath,
    errorRecovery: true,
    plugins: [
      'jsx',
      'typescript',
      'classProperties',
      'objectRestSpread',
      'optionalChaining',
      'nullishCoalescingOperator',
    ],
  });
}
