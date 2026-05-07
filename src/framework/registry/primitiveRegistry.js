import { SCENE_NODE_TYPES } from '../scene/sceneTypes.js';

export const PRIMITIVE_REGISTRY = Object.freeze({
  CrtDesktop: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'application root' },
  CrtWallpaper: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'decorative wallpaper' },
  CrtWindow: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'window region' },
  CrtTitlebar: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'draggable titlebar' },
  CrtPanel: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'panel' },
  CrtFrame: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'framed section' },
  CrtButton: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'button' },
  CrtText: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'text' },
  CrtTextInput: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'textbox' },
  CrtIcon: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'desktop icon' },
  CrtMenu: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'menu' },
  CrtMenuItem: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'menu item' },
  CrtTaskbar: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'taskbar' },
  CrtTaskButton: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'task button' },
  CrtList: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'list' },
  CrtListItem: { domRenderer: true, crtRenderer: true, hitModel: true, interactive: true, accessibility: 'list item' },
  CrtImage: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'image' },
  CrtCanvasSlot: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'canvas slot' },
  CrtRect: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'rectangle' },
  CrtDivider: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'divider' },
  CrtDialog: { domRenderer: true, crtRenderer: true, hitModel: false, interactive: false, accessibility: 'dialog' },
});

export function validatePrimitiveRegistry() {
  const missing = SCENE_NODE_TYPES.filter((type) => !PRIMITIVE_REGISTRY[type]);
  const incomplete = Object.entries(PRIMITIVE_REGISTRY).filter(([, meta]) => !meta.domRenderer || !meta.crtRenderer || meta.hitModel == null || !meta.accessibility);
  return { passed: missing.length === 0 && incomplete.length === 0, missing, incomplete };
}

export function registryMeta(type) {
  return PRIMITIVE_REGISTRY[type] || null;
}
