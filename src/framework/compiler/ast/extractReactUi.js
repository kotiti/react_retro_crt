export function traverseAst(node, visit, parent = null) {
  if (!node || typeof node !== 'object') return;
  visit(node, parent);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
    if (Array.isArray(value)) {
      value.forEach((child) => traverseAst(child, visit, node));
    } else if (value && typeof value.type === 'string') {
      traverseAst(value, visit, node);
    }
  }
}

function functionBodyToJsx(body) {
  if (!body) return null;
  if (body.type === 'JSXElement' || body.type === 'JSXFragment') return body;
  if (body.type === 'ParenthesizedExpression') return functionBodyToJsx(body.expression);
  if (body.type === 'BlockStatement') {
    const returned = body.body.find((statement) => statement.type === 'ReturnStatement');
    return functionBodyToJsx(returned?.argument);
  }
  return null;
}

function declaratorToComponent(declarator) {
  if (!declarator?.id?.name) return null;
  const init = declarator.init;
  if (!init) return null;
  if (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') {
    const jsxRoot = functionBodyToJsx(init.body);
    if (jsxRoot) return { name: declarator.id.name, jsxRoot, loc: declarator.loc || init.loc };
  }
  return null;
}

export function extractExportedComponents(ast) {
  const components = [];
  const body = ast?.program?.body || [];
  for (const statement of body) {
    if (statement.type === 'ExportNamedDeclaration') {
      const declaration = statement.declaration;
      if (declaration?.type === 'FunctionDeclaration') {
        const jsxRoot = functionBodyToJsx(declaration.body);
        if (jsxRoot) components.push({ name: declaration.id?.name || 'AnonymousExport', jsxRoot, loc: declaration.loc });
      }
      if (declaration?.type === 'VariableDeclaration') {
        for (const declarator of declaration.declarations || []) {
          const component = declaratorToComponent(declarator);
          if (component) components.push(component);
        }
      }
    }
    if (statement.type === 'ExportDefaultDeclaration') {
      const declaration = statement.declaration;
      if (declaration?.type === 'FunctionDeclaration') {
        const jsxRoot = functionBodyToJsx(declaration.body);
        if (jsxRoot) components.push({ name: declaration.id?.name || 'DefaultExport', jsxRoot, loc: declaration.loc });
      }
    }
  }
  return components;
}
