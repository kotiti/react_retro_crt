export const SCENE_NODE_TYPES = Object.freeze([
  'CrtDesktop',
  'CrtWallpaper',
  'CrtWindow',
  'CrtTitlebar',
  'CrtPanel',
  'CrtFrame',
  'CrtButton',
  'CrtText',
  'CrtTextInput',
  'CrtIcon',
  'CrtMenu',
  'CrtMenuItem',
  'CrtTaskbar',
  'CrtTaskButton',
  'CrtList',
  'CrtListItem',
  'CrtImage',
  'CrtCanvasSlot',
  'CrtRect',
  'CrtDivider',
  'CrtDialog',
]);

const TYPE_SET = new Set(SCENE_NODE_TYPES);

export function isSceneNodeType(type) {
  return TYPE_SET.has(type);
}

function assertPlainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

export function assertFiniteBounds(bounds, label = 'SceneNode') {
  assertPlainObject(bounds, `${label} bounds`);
  const normalized = {};
  for (const key of ['x', 'y', 'w', 'h']) {
    const value = Number(bounds[key]);
    if (!Number.isFinite(value)) throw new Error(`${label} bounds.${key} must be a finite number`);
    normalized[key] = value;
  }
  if (normalized.w <= 0 || normalized.h <= 0) {
    throw new Error(`${label} bounds must have positive width and height`);
  }
  return normalized;
}

export function createSceneNode(type, props = {}, children = []) {
  if (!isSceneNodeType(type)) throw new Error(`Unknown CRT SceneNode type: ${type}`);
  assertPlainObject(props, `SceneNode ${type} props`);
  const { id, bounds, action = null, interactive = Boolean(action), styleToken = 'default', ...rest } = props;
  if (!id || typeof id !== 'string') throw new Error(`SceneNode ${type} requires a string id`);
  if (!Array.isArray(children)) throw new Error(`SceneNode ${id} children must be an array`);
  return {
    id,
    type,
    bounds: assertFiniteBounds(bounds, `SceneNode ${id}`),
    styleToken,
    interactive,
    action,
    children: children.filter(Boolean),
    ...rest,
  };
}

export function walkScene(node, visit, parent = null, depth = 0) {
  if (!node) throw new Error('walkScene requires a SceneNode root');
  visit(node, parent, depth);
  if (!Array.isArray(node.children)) throw new Error(`SceneNode ${node.id || node.type} children must be an array`);
  node.children.forEach((child) => walkScene(child, visit, node, depth + 1));
}

export function findSceneNode(node, id) {
  let found = null;
  walkScene(node, (candidate) => {
    if (!found && candidate.id === id) found = candidate;
  });
  return found;
}

export function normalizeBounds(bounds) {
  return assertFiniteBounds(bounds, 'SceneNode');
}
