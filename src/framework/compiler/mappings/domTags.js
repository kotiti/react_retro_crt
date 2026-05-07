export const DATA_CRT_MAPPINGS = Object.freeze({
  desktop: 'CrtDesktop',
  wallpaper: 'CrtWallpaper',
  window: 'CrtWindow',
  titlebar: 'CrtTitlebar',
  panel: 'CrtPanel',
  frame: 'CrtFrame',
  button: 'CrtButton',
  text: 'CrtText',
  input: 'CrtTextInput',
  textarea: 'CrtTextInput',
  icon: 'CrtIcon',
  menu: 'CrtMenu',
  menuitem: 'CrtMenuItem',
  taskbar: 'CrtTaskbar',
  taskbutton: 'CrtTaskButton',
  list: 'CrtList',
  listitem: 'CrtListItem',
  image: 'CrtImage',
  'canvas-slot': 'CrtCanvasSlot',
  rect: 'CrtRect',
  divider: 'CrtDivider',
  dialog: 'CrtDialog',
});

export const DOM_TAG_MAPPINGS = Object.freeze({
  div: 'CrtPanel',
  section: 'CrtPanel',
  header: 'CrtPanel',
  footer: 'CrtPanel',
  main: 'CrtPanel',
  button: 'CrtButton',
  span: 'CrtText',
  p: 'CrtText',
  strong: 'CrtText',
  b: 'CrtText',
  img: 'CrtImage',
  input: 'CrtTextInput',
  textarea: 'CrtTextInput',
  ul: 'CrtList',
  ol: 'CrtList',
  li: 'CrtListItem',
});

export function primitiveForDomTag(tagName, dataCrt) {
  if (dataCrt) return DATA_CRT_MAPPINGS[String(dataCrt).toLowerCase()] || null;
  return DOM_TAG_MAPPINGS[String(tagName).toLowerCase()] || null;
}

export function isSupportedDomTag(tagName, dataCrt) {
  return !!primitiveForDomTag(tagName, dataCrt);
}
