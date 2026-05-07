import path from 'node:path';
import { transformReactDomSourceToScene } from './ast/transformJsxToScene.js';

export function crtTransformPlugin(options = {}) {
  const include = options.include || /src[\\/]apps[\\/]os-demo-dom-source[\\/].+\.[jt]sx?$/;
  const diagnostics = new Map();
  return {
    name: 'cli-ux-react-dom-crt-transform',
    enforce: 'pre',
    transform(code, id) {
      if (!include.test(id)) return null;
      const result = transformReactDomSourceToScene(code, { filePath: normalizePath(id) });
      diagnostics.set(normalizePath(id), result.report);
      const errors = result.report.diagnostics.filter((diagnostic) => diagnostic.level !== 'warning');
      if (errors.length && !options.warnOnly) {
        this.error(`[CRT transform] ${errors[0].code}: ${errors[0].message}`);
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use('/__crt-transform-diagnostics', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify([...diagnostics.values()], null, 2));
      });
    },
  };
}

function normalizePath(file) {
  return file ? file.split(path.sep).join('/') : file;
}
