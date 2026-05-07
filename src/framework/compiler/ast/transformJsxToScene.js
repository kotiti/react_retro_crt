import { createSceneNode } from '../../scene/sceneTypes.js';
import { validateScene } from '../../scene/validateScene.js';
import { registryMeta } from '../../registry/primitiveRegistry.js';
import { parseReactSource } from './parseReactSource.js';
import { extractExportedComponents } from './extractReactUi.js';
import { CRT_TRANSFORM_CODES, createTransformDiagnostic, createTransformReport, suggestionsFor, transformLocation } from './diagnoseTransform.js';
import { primitiveForDomTag } from '../mappings/domTags.js';
import { adapterForTag } from '../mappings/adapterRegistry.js';
import { actionDescriptor, isSerializableActionId } from '../mappings/actionRegistry.js';

const SUPPORTED_PASSIVE_CLASSES = new Set([
  'absolute', 'relative', 'flex', 'grid', 'block', 'inline-block', 'hidden',
  'border', 'border-crt-border', 'border-crt-dim', 'border-green-400', 'hover:border-green-400',
  'bg-crt-bg', 'bg-crt-panel', 'bg-crt-panel2', 'bg-blue-950', 'bg-black',
  'text-amber-200', 'text-crt-amber', 'text-crt-cyan', 'text-crt-green', 'text-crt-text',
  'font-bold', 'font-black', 'font-mono', 'items-center', 'justify-center', 'justify-between',
  'overflow-hidden', 'overflow-auto', 'select-none', 'rounded-none',
]);

const COLOR_BY_CLASS = new Map([
  ['text-amber-200', 'amber'],
  ['text-crt-amber', 'amber'],
  ['text-crt-cyan', 'cyan'],
  ['text-crt-green', 'green'],
  ['text-crt-text', 'text'],
]);

export function transformReactDomSourceToScene(sourceText, { filePath = '<inline>', componentName = null, outputModulePath = null } = {}) {
  const ast = parseReactSource(sourceText, { filePath });
  const components = extractExportedComponents(ast);
  const component = componentName ? components.find((item) => item.name === componentName) : components[0];
  const diagnostics = [];

  if (!component) {
    diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.UNSUPPORTED_COMPONENT,
      ...transformLocation(ast?.program, filePath),
      component: componentName,
      construct: { kind: 'component', name: componentName || '<first-export>' },
      message: 'No exported React component with a JSX return value was found.',
      suggestions: [{ kind: 'rewriteSource', target: 'export a function component returning JSX' }],
    }));
    return { scene: null, components, diagnostics, report: createTransformReport({ source: filePath, component: componentName, diagnostics }) };
  }

  const scene = transformJsxElement(component.jsxRoot, { filePath, componentName: component.name, diagnostics, parent: null });
  if (scene) {
    const validation = validateScene(scene);
    for (const error of validation.errors) {
      diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.SCENE_VALIDATION_FAILED,
        file: filePath,
        component: component.name,
        construct: { kind: 'scene', name: error.id },
        message: error.message,
        suggestions: [{ kind: 'fixGeneratedScene', target: error.id || scene.id }],
      }));
    }
    const generatedTypes = new Set();
    walkGenerated(scene, (node) => generatedTypes.add(node.type));
    for (const type of generatedTypes) {
      const meta = registryMeta(type);
      if (!meta?.domRenderer || !meta?.crtRenderer) {
        diagnostics.push(createTransformDiagnostic({
          code: CRT_TRANSFORM_CODES.MISSING_RENDERER_MAPPING,
          file: filePath,
          component: component.name,
          construct: { kind: 'primitive', name: type },
          message: `${type} is missing DOM or CRT renderer registry coverage.`,
          suggestions: [{ kind: 'addRenderer', target: type }],
        }));
      }
    }
  }

  const report = createTransformReport({
    source: filePath,
    component: component.name,
    diagnostics,
    generated: scene && outputModulePath ? { module: outputModulePath, rootId: scene.id } : (scene ? { rootId: scene.id } : null),
  });
  return { scene, components, diagnostics, report };
}

function transformJsxElement(node, context) {
  if (!node) return null;
  if (node.type === 'JSXFragment') {
    context.diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.MISSING_REQUIRED_PROP,
      ...transformLocation(node, context.filePath),
      component: context.componentName,
      construct: { kind: 'fragment', name: 'JSXFragment' },
      message: 'Fragments are not auto-wrapped; add an explicit data-crt="panel" element with id and bounds.',
      suggestions: [{ kind: 'rewriteSource', target: 'explicit bounded wrapper primitive' }],
    }));
    return null;
  }
  if (node.type !== 'JSXElement') return null;

  const tagName = jsxName(node.openingElement.name);
  const attrs = readAttributes(node.openingElement.attributes || [], context);
  const primitiveType = primitiveForDomTag(tagName, attrs.dataCrt);

  if (attrs.diagnostics.length) context.diagnostics.push(...attrs.diagnostics);
  if (!primitiveType) {
    const location = transformLocation(node.openingElement.name, context.filePath);
    const adapter = adapterForTag(tagName);
    const code = adapter ? CRT_TRANSFORM_CODES.MISSING_ADAPTER : CRT_TRANSFORM_CODES.UNSUPPORTED_TAG;
    context.diagnostics.push(createTransformDiagnostic({
      code,
      ...location,
      component: context.componentName,
      construct: { kind: 'tag', name: tagName },
      message: adapter ? `<${tagName}> is recognized as repairable but has no active CRT adapter.` : `<${tagName}> has no CRT transform mapping.`,
      suggestions: suggestionsFor(CRT_TRANSFORM_CODES.UNSUPPORTED_TAG, { name: tagName }),
    }));
    return null;
  }

  const text = collectText(node.children || []);
  if (!attrs.id) {
    context.diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.MISSING_REQUIRED_PROP,
      ...transformLocation(node.openingElement, context.filePath),
      component: context.componentName,
      construct: { kind: 'prop', name: 'id' },
      message: `${primitiveType} requires an explicit id; generated ids are forbidden.`,
      suggestions: [{ kind: 'rewriteSource', target: 'add stable id="..."' }],
    }));
    return null;
  }

  const localBounds = boundsFromClassName(attrs.className, primitiveType, context, node);
  if (!localBounds) return null;
  const origin = context.origin || { x: 0, y: 0 };
  const bounds = {
    ...localBounds,
    x: origin.x + (localBounds.x ?? 0),
    y: origin.y + (localBounds.y ?? 0),
  };
  const styleProps = propsFromClassName(attrs.className, context, node);
  const props = {
    id: attrs.id,
    bounds,
    ...styleProps,
    ...propsForPrimitive(primitiveType, attrs, text),
  };

  if (attrs.actionId) {
    if (isSerializableActionId(attrs.actionId)) props.action = actionDescriptor(attrs.actionId);
    else {
      context.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.MISSING_ACTION,
        ...transformLocation(node.openingElement, context.filePath),
        component: context.componentName,
        construct: { kind: 'action', name: attrs.actionId },
        message: `Action id "${attrs.actionId}" is not serializable by the CRT action registry pattern.`,
        suggestions: [{ kind: 'rewriteSource', target: 'data-crt-action="namespace.action"' }],
      }));
    }
  }

  const missing = missingRequiredPrimitiveProps(primitiveType, props);
  if (missing.length) {
    missing.forEach((field) => context.diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.MISSING_REQUIRED_PROP,
      ...transformLocation(node.openingElement, context.filePath),
      component: context.componentName,
      construct: { kind: 'prop', name: field },
      message: `${primitiveType} requires ${field}; implicit labels/placeholders are forbidden.`,
      suggestions: [{ kind: 'rewriteSource', target: `add explicit ${field}` }],
    })));
    return null;
  }

  const children = transformChildren(node.children || [], { ...context, origin: { x: bounds.x, y: bounds.y } });
  try {
    return createSceneNode(primitiveType, props, children);
  } catch (error) {
    context.diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.SCENE_VALIDATION_FAILED,
      ...transformLocation(node.openingElement, context.filePath),
      component: context.componentName,
      construct: { kind: 'node', name: attrs.id },
      message: error.message,
      suggestions: [{ kind: 'rewriteSource', target: 'valid SceneNode properties' }],
    }));
    return null;
  }
}

function transformChildren(children, context) {
  const nodes = [];
  for (const child of children) {
    if (child.type === 'JSXElement' || child.type === 'JSXFragment') {
      const result = transformJsxElement(child, context);
      if (result) nodes.push(result);
    } else if (child.type === 'JSXExpressionContainer') {
      if (child.expression?.type !== 'JSXEmptyExpression') {
        context.diagnostics.push(createTransformDiagnostic({
          code: CRT_TRANSFORM_CODES.UNSUPPORTED_COMPONENT,
          ...transformLocation(child, context.filePath),
          component: context.componentName,
          construct: { kind: 'children', name: child.expression?.type },
          message: 'Dynamic JSX children cannot be transformed into a deterministic CRT scene in MVP.',
          suggestions: [{ kind: 'rewriteSource', target: 'static children or a registered adapter' }],
        }));
      }
    }
  }
  return nodes;
}

function readAttributes(attributes, context) {
  const attrs = { diagnostics: [] };
  for (const attr of attributes) {
    if (attr.type === 'JSXSpreadAttribute') {
      attrs.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.UNSUPPORTED_STYLE,
        ...transformLocation(attr, context.filePath),
        component: context.componentName,
        construct: { kind: 'props', name: 'spread' },
        message: 'Spread props are not serializable for CRT transform.',
        suggestions: [{ kind: 'rewriteSource', target: 'explicit serializable props' }],
      }));
      continue;
    }
    const name = attr.name?.name;
    const value = literalAttributeValue(attr.value, { attrName: name, context, attr });
    if (name === 'id') attrs.id = value;
    else if (name === 'className') attrs.className = value;
    else if (name === 'data-crt') attrs.dataCrt = value;
    else if (name === 'data-crt-action') attrs.actionId = value;
    else if (name === 'src') attrs.src = value;
    else if (name === 'alt') attrs.alt = value;
    else if (name === 'value') attrs.value = value;
    else if (name === 'placeholder') attrs.placeholder = value;
    else if (name === 'type') attrs.inputType = value;
    else if (name === 'style') {
      attrs.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.UNSUPPORTED_STYLE,
        ...transformLocation(attr, context.filePath),
        component: context.componentName,
        construct: { kind: 'style', name: 'inline-style' },
        message: 'Inline style objects are not supported by the CRT transform MVP.',
        suggestions: [{ kind: 'rewriteSource', target: 'supported static className tokens' }],
      }));
    } else if (name?.startsWith('on')) {
      attrs.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.UNSERIALIZABLE_EVENT,
        ...transformLocation(attr, context.filePath),
        component: context.componentName,
        construct: { kind: 'event', name },
        message: `${name} must be represented by data-crt-action or an action registry id, not an inline handler.`,
        suggestions: suggestionsFor(CRT_TRANSFORM_CODES.UNSERIALIZABLE_EVENT, { name }),
      }));
    }
  }
  return attrs;
}

function literalAttributeValue(value, { attrName, context, attr }) {
  if (!value) return true;
  if (value.type === 'StringLiteral') return value.value;
  if (value.type === 'JSXExpressionContainer') {
    const expression = value.expression;
    if (expression.type === 'StringLiteral' || expression.type === 'NumericLiteral' || expression.type === 'BooleanLiteral') return expression.value;
    if (expression.type === 'TemplateLiteral') {
      if (expression.expressions.length === 0) return expression.quasis.map((quasi) => quasi.value.cooked).join('');
      if (attrName === 'className') {
        context.diagnostics.push(createTransformDiagnostic({
          code: CRT_TRANSFORM_CODES.DYNAMIC_CLASS,
          ...transformLocation(attr, context.filePath),
          component: context.componentName,
          construct: { kind: 'className', name: 'template-literal' },
          message: 'Dynamic Tailwind class construction is not transformable; use a static variant map.',
          suggestions: suggestionsFor(CRT_TRANSFORM_CODES.DYNAMIC_CLASS),
        }));
      }
      return null;
    }
    if (attrName === 'className') {
      context.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.DYNAMIC_CLASS,
        ...transformLocation(attr, context.filePath),
        component: context.componentName,
        construct: { kind: 'className', name: expression.type },
        message: 'className must be a static complete string for CRT transform.',
        suggestions: suggestionsFor(CRT_TRANSFORM_CODES.DYNAMIC_CLASS),
      }));
    }
  }
  return null;
}

function jsxName(nameNode) {
  if (!nameNode) return null;
  if (nameNode.type === 'JSXIdentifier') return nameNode.name;
  if (nameNode.type === 'JSXMemberExpression') return `${jsxName(nameNode.object)}.${jsxName(nameNode.property)}`;
  return null;
}

function collectText(children) {
  return (children || []).map((child) => {
    if (child.type === 'JSXText') return child.value.replace(/\s+/g, ' ').trim();
    if (child.type === 'JSXExpressionContainer' && child.expression.type === 'StringLiteral') return child.expression.value;
    return '';
  }).filter(Boolean).join(' ').trim();
}

function propsForPrimitive(type, attrs, text) {
  if (type === 'CrtTitlebar') return { title: text || attrs.alt };
  if (type === 'CrtButton' || type === 'CrtMenuItem' || type === 'CrtTaskButton' || type === 'CrtListItem') return { label: text || attrs.value || attrs.alt };
  if (type === 'CrtText') return { text: text || attrs.value };
  if (type === 'CrtImage') return { src: attrs.src, label: attrs.alt };
  if (type === 'CrtTextInput') return { value: attrs.value, placeholder: attrs.placeholder, multiline: attrs.dataCrt === 'textarea' };
  return text ? { text } : {};
}

function boundsFromClassName(className, primitiveType, context, node) {
  const bounds = {};
  for (const token of String(className || '').split(/\s+/).filter(Boolean)) {
    const width = parseSizeToken(token, 'w');
    if (width != null) bounds.w = width;
    const height = parseSizeToken(token, 'h');
    if (height != null) bounds.h = height;
    const left = parseSizeToken(token, 'left');
    if (left != null) bounds.x = left;
    const top = parseSizeToken(token, 'top');
    if (top != null) bounds.y = top;
  }
  const missing = ['x', 'y', 'w', 'h'].filter((key) => !Number.isFinite(bounds[key]));
  if (missing.length) {
    context.diagnostics.push(createTransformDiagnostic({
      code: CRT_TRANSFORM_CODES.MISSING_REQUIRED_PROP,
      ...transformLocation(node.openingElement, context.filePath),
      component: context.componentName,
      construct: { kind: 'bounds', name: primitiveType },
      message: `${primitiveType} requires explicit left/top/w/h class tokens; missing ${missing.join(', ')}.`,
      suggestions: [{ kind: 'rewriteSource', target: 'left-[Npx] top-[Npx] w-[Npx] h-[Npx]' }],
    }));
    return null;
  }
  return bounds;
}

function missingRequiredPrimitiveProps(type, props) {
  const hasText = (value) => typeof value === 'string' && value.length > 0;
  const required = [];
  if (type === 'CrtTitlebar' && !hasText(props.title)) required.push('title');
  if (['CrtButton', 'CrtMenuItem', 'CrtTaskButton', 'CrtListItem'].includes(type) && !hasText(props.label)) required.push('label');
  if (type === 'CrtText' && !hasText(props.text)) required.push('text');
  if (type === 'CrtImage' && !hasText(props.src)) required.push('src');
  if (type === 'CrtTextInput' && typeof props.value !== 'string') required.push('value');
  return required;
}

function parseSizeToken(token, prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const arbitrary = token.match(new RegExp(`^${escaped}-\\[(\\d+(?:\\.\\d+)?)px\\]$`));
  if (arbitrary) return Number(arbitrary[1]);
  const scale = token.match(new RegExp(`^${escaped}-(\\d+)$`));
  if (scale) return Number(scale[1]) * 4;
  return null;
}

function propsFromClassName(className, context, node) {
  const props = {};
  for (const token of String(className || '').split(/\s+/).filter(Boolean)) {
    if (COLOR_BY_CLASS.has(token)) props.color = COLOR_BY_CLASS.get(token);
    if (/^text-\d+$/.test(token)) props.size = Number(token.slice(5));
    if (token === 'font-bold') props.weight = 700;
    if (token === 'font-black') props.weight = 900;
    if (token === 'font-mono') props.family = 'monospace';
    if (!isSupportedToken(token)) {
      context.diagnostics.push(createTransformDiagnostic({
        code: CRT_TRANSFORM_CODES.UNSUPPORTED_CLASS,
        ...transformLocation(node.openingElement, context.filePath),
        component: context.componentName,
        construct: { kind: 'className', name: token },
        message: `Tailwind-like class "${token}" has no CRT transform mapping.`,
        suggestions: suggestionsFor(CRT_TRANSFORM_CODES.UNSUPPORTED_CLASS, { name: token }),
      }));
    }
  }
  return props;
}

function isSupportedToken(token) {
  if (SUPPORTED_PASSIVE_CLASSES.has(token)) return true;
  if (/^(w|h|left|top)-\[(\d+(?:\.\d+)?)px\]$/.test(token)) return true;
  if (/^(w|h|left|top|p|px|py|m|mx|my|gap|text)-\d+$/.test(token)) return true;
  return false;
}

function walkGenerated(node, visit) {
  if (!node) return;
  visit(node);
  (node.children || []).forEach((child) => walkGenerated(child, visit));
}
