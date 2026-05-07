export const FRAMEWORK_COMPONENT_MAPPINGS = Object.freeze({
  Desktop: 'CrtDesktop', Wallpaper: 'CrtWallpaper', Window: 'CrtWindow', Titlebar: 'CrtTitlebar', Panel: 'CrtPanel', Frame: 'CrtFrame',
  Button: 'CrtButton', Text: 'CrtText', TextInput: 'CrtTextInput', Icon: 'CrtIcon', Taskbar: 'CrtTaskbar', TaskButton: 'CrtTaskButton',
  Menu: 'CrtMenu', MenuItem: 'CrtMenuItem', Dialog: 'CrtDialog', CanvasSlot: 'CrtCanvasSlot', Image: 'CrtImage', Rect: 'CrtRect', Divider: 'CrtDivider',
  List: 'CrtList', ListItem: 'CrtListItem',
});

export const INTRINSIC_TAG_MAPPINGS = Object.freeze({
  div: 'CrtPanel', section: 'CrtPanel', button: 'CrtButton', span: 'CrtText', p: 'CrtText', img: 'CrtImage', input: 'CrtTextInput', textarea: 'CrtTextInput', ul: 'CrtList', li: 'CrtListItem',
});

export function resolvePrimitiveType(type) {
  if (typeof type !== 'string') return null;
  if (type.startsWith('Crt')) return type;
  return FRAMEWORK_COMPONENT_MAPPINGS[type] || INTRINSIC_TAG_MAPPINGS[type] || null;
}

export function isSupportedTagName(name) {
  return Boolean(resolvePrimitiveType(name));
}
