import { canonicalRectToStage } from '../../ui/layout/sourceStageTransform.js';
import { registryMeta } from '../registry/primitiveRegistry.js';

function makeDescriptor(surfaceElement, node, order, geometry) {
  const rect = canonicalRectToStage(node.bounds, geometry);
  const element = surfaceElement?.querySelector?.(`[data-testid="${node.id}"]`) || null;
  const meta = registryMeta(node.type) || {};
  const kind = descriptorKind(node, meta);
  return {
    id: node.id,
    kind,
    role: kind === 'button' ? 'button' : kind,
    label: node.label || node.title || node.id,
    rect,
    zIndex: Number(node.zIndex || 0),
    order,
    windowId: node.windowId || node.action?.payload?.windowId || null,
    appId: node.appId || node.action?.payload?.appId || null,
    fileId: node.fileId || node.action?.payload?.fileId || null,
    folderId: node.folderId || node.action?.payload?.folderId || null,
    parentFolderId: node.parentFolderId || node.action?.payload?.parentFolderId || null,
    iconId: node.iconId || node.action?.payload?.iconId || null,
    action: node.action || null,
    changeAction: node.changeAction || null,
    submitAction: node.submitAction || null,
    multiline: !!node.multiline,
    value: node.value ?? '',
    element,
    disabled: node.disabled || element?.disabled || element?.getAttribute?.('aria-disabled') === 'true',
  };
}

function descriptorKind(node, meta) {
  if (node.kind) return node.kind;
  if (node.type === 'CrtIcon') return 'desktop-icon';
  if (node.type === 'CrtTitlebar') return 'titlebar';
  if (node.id?.startsWith?.('resize-')) return 'resize';
  if (node.type === 'CrtTextInput') return 'input';
  if (meta.interactive) return 'button';
  return 'region';
}

export function collectSceneHitDescriptors(scene, surfaceElement, { geometry } = {}) {
  const items = [];
  let order = 0;
  const isStackingContainer = (node) => ['CrtWindow', 'CrtMenu', 'CrtDialog', 'CrtTaskbar'].includes(node.type);
  const visit = (node, parent = null, depth = 0, inheritedZ = 0) => {
    if (!node.bounds) return;
    const meta = registryMeta(node.type);
    const ownZ = Number(node.zIndex || 0);
    if (node.action || meta?.interactive) {
      const descriptor = makeDescriptor(surfaceElement, node, order++, geometry);
      descriptor.zIndex += inheritedZ + depth;
      if (node.type === 'CrtTitlebar') descriptor.zIndex += 200;
      if (node.id?.startsWith?.('minimize-') || node.id?.startsWith?.('maximize-') || node.id?.startsWith?.('close-')) descriptor.zIndex += 310;
      if (node.id?.startsWith?.('resize-')) descriptor.zIndex += 400;
      if (node.type === 'CrtIcon') descriptor.zIndex += 40;
      if (node.type === 'CrtTaskButton') descriptor.zIndex += 600;
      if (node.type === 'CrtMenuItem') descriptor.zIndex += parent?.id === 'context-menu' ? 820 : 700;
      items.push(descriptor);
    }
    const childInheritedZ = inheritedZ + (isStackingContainer(node) ? ownZ * 1000 : ownZ);
    (node.children || []).forEach((child) => visit(child, node, depth + 1, childInheritedZ));
  };
  visit(scene);
  return items.sort((a, b) => {
    if (a.zIndex !== b.zIndex) return b.zIndex - a.zIndex;
    const areaA = a.rect.w * a.rect.h;
    const areaB = b.rect.w * b.rect.h;
    if (Math.abs(areaA - areaB) > 0.01) return areaA - areaB;
    return b.order - a.order;
  });
}
