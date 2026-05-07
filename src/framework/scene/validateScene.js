import { isSceneNodeType, normalizeBounds, walkScene } from './sceneTypes.js';
import { registryMeta } from '../registry/primitiveRegistry.js';

const REQUIRED_TEXT_FIELDS = {
  CrtTitlebar: ['title'],
  CrtButton: ['label'],
  CrtMenuItem: ['label'],
  CrtTaskButton: ['label'],
  CrtListItem: ['label'],
  CrtText: ['text'],
  CrtIcon: ['label'],
  CrtDialog: ['title'],
};

function hasText(value) {
  return typeof value === 'string' && value.length > 0;
}

export function validateScene(root) {
  const errors = [];
  if (!root) return { passed: false, errors: [{ id: null, message: 'Scene root is missing' }] };

  try {
    walkScene(root, (node) => {
      if (!node.id) errors.push({ id: null, message: `Node of type ${node.type} is missing id` });
      if (!isSceneNodeType(node.type)) errors.push({ id: node.id, message: `Unknown node type ${node.type}` });
      const meta = registryMeta(node.type);
      if (!meta) errors.push({ id: node.id, message: `No primitive registry entry for ${node.type}` });

      if (!node.bounds) {
        errors.push({ id: node.id, message: 'Node bounds are required; renderer fallbacks are forbidden' });
      } else {
        try { normalizeBounds(node.bounds); }
        catch (error) { errors.push({ id: node.id, message: error.message }); }
      }

      if (!Array.isArray(node.children)) errors.push({ id: node.id, message: 'Node children must be an array' });
      for (const field of REQUIRED_TEXT_FIELDS[node.type] || []) {
        if (!hasText(node[field])) errors.push({ id: node.id, message: `${node.type} requires non-empty ${field}` });
      }
      if (node.type === 'CrtWallpaper' && !hasText(node.src)) errors.push({ id: node.id, message: 'CrtWallpaper requires src' });
      if (node.type === 'CrtImage' && !hasText(node.src)) errors.push({ id: node.id, message: 'CrtImage requires src' });
      if (node.type === 'CrtCanvasSlot' && !hasText(node.slot)) errors.push({ id: node.id, message: 'CrtCanvasSlot requires slot' });
      if (node.type === 'CrtTextInput' && typeof node.value !== 'string') errors.push({ id: node.id, message: 'CrtTextInput requires string value' });
      if (node.type === 'CrtIcon' && !hasText(node.iconSrc) && !hasText(node.icon)) errors.push({ id: node.id, message: 'CrtIcon requires iconSrc or icon' });

      if ((node.interactive || meta?.interactive) && !node.action && node.type !== 'CrtWindow' && node.type !== 'CrtTitlebar') {
        errors.push({ id: node.id, message: 'Interactive node requires an action descriptor' });
      }
      if (node.action && (!node.action.actionId || typeof node.action.actionId !== 'string')) {
        errors.push({ id: node.id, message: 'Action descriptor requires actionId' });
      }
    });
  } catch (error) {
    errors.push({ id: null, message: error.message });
  }

  return { passed: errors.length === 0, errors };
}
