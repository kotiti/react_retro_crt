import { createSceneNode, isSceneNodeType } from '../scene/sceneTypes.js';
import { validateScene } from '../scene/validateScene.js';
import { CRT_DIAGNOSTIC_CODES, createDiagnostic, createDiagnosticReport } from './diagnostics.js';
import { resolvePrimitiveType } from './tagMappings.js';
import { parseTailwindTokens } from './tailwindTokens.js';
import { mapEventProps } from './eventMappings.js';
import { assertDevOnlyUsage } from './devOnlyPolicy.js';

function isReactElementLike(value) {
  return value && typeof value === 'object' && 'type' in value && 'props' in value;
}

function isSceneNodeLike(value) {
  return value && typeof value === 'object' && typeof value.type === 'string' && isSceneNodeType(value.type) && Array.isArray(value.children);
}

function childArray(children) {
  if (children == null || children === false || children === true) return [];
  return Array.isArray(children) ? children.flat(Infinity) : [children];
}

function primitivePropsFor(primitiveType, props, childText, mappedStyle, eventMapping) {
  const raw = { ...props };
  delete raw.children;
  delete raw.className;
  delete raw.style;
  Object.keys(raw).forEach((key) => { if (/^on[A-Z]/.test(key)) delete raw[key]; });
  const common = {
    ...raw,
    ...mappedStyle,
    id: props.id,
    bounds: props.bounds,
    action: eventMapping.action || props.action || null,
  };
  if (eventMapping.changeAction) common.changeAction = eventMapping.changeAction;
  if (eventMapping.submitAction) common.submitAction = eventMapping.submitAction;
  if (primitiveType === 'CrtText') common.text = props.text ?? childText ?? props.label;
  if (primitiveType === 'CrtButton' || primitiveType === 'CrtTaskButton' || primitiveType === 'CrtMenuItem' || primitiveType === 'CrtListItem') common.label = props.label ?? childText ?? props.text;
  if (primitiveType === 'CrtImage') common.src = props.src;
  if (primitiveType === 'CrtTextInput') {
    common.value = props.value;
    common.placeholder = props.placeholder;
    common.multiline = primitiveType === 'CrtTextInput' && props.multiline;
  }
  return common;
}

export function createCrtElement(type, props = {}, ...children) {
  return { type, props: { ...(props || {}), children: children.flat() } };
}

export function compileReactScene(element, options = {}) {
  const source = options.source || 'runtime';
  const diagnostics = [];
  const sourceInfo = { file: source, component: options.component || null, sourceLocationPrecise: false };

  function add(diag) { if (diag) diagnostics.push(diag); }

  function compile(value, parentId = 'root') {
    if (value == null || value === false || value === true) return null;
    if (isSceneNodeLike(value)) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_COMPONENT,
        message: 'Raw SceneNode input is forbidden in the public/runtime React compiler. Author React CRT elements and let compileReactScene create SceneNodes.',
        source: sourceInfo,
        construct: { kind: 'scene-node', name: value.type || 'SceneNode' },
        suggestedRepairs: ['rewriteSource', 'removeLegacySceneNode'],
      }));
      return null;
    }
    if (typeof value === 'string' || typeof value === 'number') {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.MISSING_REQUIRED_PROP,
        message: 'Raw text children are not auto-wrapped; use an explicit CrtText with id and bounds.',
        source: sourceInfo,
        construct: { kind: 'child', name: parentId },
        suggestedRepairs: ['rewriteSource'],
      }));
      return null;
    }
    if (Array.isArray(value)) {
      const children = value.map((item) => compile(item, parentId)).filter(Boolean);
      if (children.length === 1) return children[0];
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.MISSING_REQUIRED_PROP,
        message: 'React arrays/fragments require an explicit wrapper primitive with id and bounds.',
        source: sourceInfo,
        construct: { kind: 'children', name: parentId },
        suggestedRepairs: ['rewriteSource'],
      }));
      return null;
    }
    if (!isReactElementLike(value)) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_DYNAMIC_CHILDREN,
        message: 'Unsupported dynamic React child; convert it to supported CRT primitives before render',
        source: sourceInfo,
        construct: { kind: 'child', name: typeof value },
      }));
      return null;
    }

    const { type, props = {} } = value;
    if (props.devOnly || props.domOnly) add(assertDevOnlyUsage({ filePath: source, surface: props.allowedSurface || props.surface || 'Unknown', propName: props.domOnly ? 'domOnly' : 'devOnly' }));

    if (typeof type === 'function') {
      try {
        return compile(type(props), parentId);
      } catch (error) {
        add(createDiagnostic({
          code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_COMPONENT,
          message: `Component ${type.displayName || type.name || 'Anonymous'} failed during CRT compilation: ${error.message}`,
          source: { ...sourceInfo, component: type.displayName || type.name || null },
          construct: { kind: 'component', name: type.displayName || type.name || 'Anonymous' },
        }));
        return null;
      }
    }

    const primitiveType = resolvePrimitiveType(type);
    if (!primitiveType || !isSceneNodeType(primitiveType)) {
      add(createDiagnostic({
        code: typeof type === 'string' ? CRT_DIAGNOSTIC_CODES.UNSUPPORTED_TAG : CRT_DIAGNOSTIC_CODES.UNSUPPORTED_COMPONENT,
        message: `Unsupported CRT React ${typeof type === 'string' ? 'tag' : 'component'} ${String(type)}`,
        source: sourceInfo,
        construct: { kind: typeof type === 'string' ? 'tag' : 'component', name: String(type) },
      }));
      return null;
    }

    if (props.style && Object.keys(props.style).length && !options.allowInlineStyle) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.UNSUPPORTED_STYLE,
        message: 'Inline style objects are not part of the public CRT compiler subset; use tokens or bounds props',
        source: sourceInfo,
        construct: { kind: 'style', name: 'style' },
        suggestedRepairs: ['rewriteSource', 'addTokenMapping'],
      }));
    }

    const tokenResult = parseTailwindTokens(props.className, sourceInfo);
    diagnostics.push(...tokenResult.diagnostics);
    const events = mapEventProps(props, sourceInfo);
    diagnostics.push(...events.diagnostics);
    const childrenRaw = childArray(props.children);
    const childText = childrenRaw.every((child) => typeof child === 'string' || typeof child === 'number') ? childrenRaw.join('') : null;
    const children = childText == null ? childrenRaw.map((child) => compile(child, props.id || parentId)).filter(Boolean) : [];
    if (!props.id) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.MISSING_REQUIRED_PROP,
        message: `${primitiveType} requires an explicit id; compiler-generated ids are forbidden.`,
        source: sourceInfo,
        construct: { kind: 'node', name: primitiveType },
        suggestedRepairs: ['rewriteSource'],
      }));
      return null;
    }
    if (!props.bounds) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.MISSING_REQUIRED_PROP,
        message: `${primitiveType} requires explicit bounds; renderer geometry defaults are forbidden.`,
        source: sourceInfo,
        construct: { kind: 'node', name: props.id },
        suggestedRepairs: ['rewriteSource'],
      }));
      return null;
    }
    const id = props.id;
    try {
      return createSceneNode(primitiveType, primitivePropsFor(primitiveType, { ...props, id }, childText, tokenResult.style, events), children);
    } catch (error) {
      add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.SCENE_VALIDATION_FAILED,
        message: error.message,
        source: sourceInfo,
        construct: { kind: 'node', name: primitiveType },
      }));
      return null;
    }
  }

  const scene = compile(element);
  if (scene) {
    const validation = validateScene(scene);
    if (!validation.passed) {
      validation.errors.forEach((error) => add(createDiagnostic({
        code: CRT_DIAGNOSTIC_CODES.SCENE_VALIDATION_FAILED,
        message: error.message,
        source: sourceInfo,
        construct: { kind: 'scene-node', name: error.id || 'unknown' },
      })));
    }
  }
  const report = createDiagnosticReport({ source, diagnostics, meta: { compiler: 'runtime-react-element', mode: options.mode || 'strict' } });
  return { scene, diagnostics, passed: report.passed && Boolean(scene), report };
}
