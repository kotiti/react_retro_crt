import { useOsStore } from '../state/osStore.js';
import { collectSourceHitDescriptors } from '../ui/layout/sourceHitModel.js';
import { getCrtRuntimeGeometry } from '../display/crt/profile/crtProfileStore.js';

const SELECTOR = [
  '[data-source-control]',
  'button',
  '[role="button"]',
  '[data-testid^="window-"]',
].join(',');

const KIND_PRIORITY = {
  resize: 400,
  button: 300,
  titlebar: 200,
  'desktop-icon': 120,
  window: -100,
};

function isVisible(element) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none';
}

function rectToSource(rect, surfaceRect, geometry = getCrtRuntimeGeometry()) {
  const scaleX = surfaceRect.width / geometry.sourceWidth;
  const scaleY = surfaceRect.height / geometry.sourceHeight;
  return {
    x: (rect.left - surfaceRect.left) / scaleX,
    y: (rect.top - surfaceRect.top) / scaleY,
    w: rect.width / scaleX,
    h: rect.height / scaleY,
  };
}

function contains(rect, point) {
  return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.w && point.y <= rect.y + rect.h;
}

function kindForElement(element) {
  if (element.dataset.sourceKind) return element.dataset.sourceKind;
  if (element.matches('button,[role="button"]')) return 'button';
  if (element.dataset.testid?.startsWith('window-')) return 'window';
  return 'region';
}

function descriptorFromElement(element, surfaceRect, order, geometry) {
  const rect = rectToSource(element.getBoundingClientRect(), surfaceRect, geometry);
  const style = window.getComputedStyle(element);
  const id = element.dataset.sourceId || element.dataset.testid || element.id || `control-${order}`;
  const kind = kindForElement(element);
  const label = element.dataset.sourceLabel || element.getAttribute('aria-label') || element.title || element.textContent?.trim() || id;
  const priority = KIND_PRIORITY[kind] ?? 0;
  return {
    id,
    kind,
    role: element.dataset.sourceRole || element.getAttribute('role') || (element.matches('button') ? 'button' : kind),
    label,
    rect,
    zIndex: (Number.parseInt(style.zIndex, 10) || 0) + priority,
    order,
    windowId: element.dataset.windowId || element.dataset.sourceWindowId || element.dataset.testid?.replace(/^window-/, '') || null,
    element,
    disabled: element.disabled || element.getAttribute('aria-disabled') === 'true',
  };
}

function shouldUseCanvasDescriptors(surfaceElement) {
  const canvas = surfaceElement?.querySelector?.('[data-testid="game-source-canvas"]');
  return !!canvas && window.getComputedStyle(canvas).display !== 'none';
}

export function collectHitDescriptors(surfaceElement, options = {}) {
  if (!surfaceElement) return [];
  if (shouldUseCanvasDescriptors(surfaceElement)) {
    return collectSourceHitDescriptors(useOsStore.getState(), surfaceElement, { ...options, geometry: getCrtRuntimeGeometry() });
  }
  const surfaceRect = surfaceElement.getBoundingClientRect();
  return Array.from(surfaceElement.querySelectorAll(SELECTOR))
    .filter((element) => isVisible(element))
    .map((element, order) => descriptorFromElement(element, surfaceRect, order, getCrtRuntimeGeometry()))
    .filter((item) => item.rect.w > 0 && item.rect.h > 0)
    .sort((a, b) => {
      if (a.zIndex !== b.zIndex) return b.zIndex - a.zIndex;
      const areaA = a.rect.w * a.rect.h;
      const areaB = b.rect.w * b.rect.h;
      if (Math.abs(areaA - areaB) > 0.01) return areaA - areaB;
      return b.order - a.order;
    });
}

export function hitTestDescriptor(surfaceElement, point, options = {}) {
  return collectHitDescriptors(surfaceElement, options).find((descriptor) => !descriptor.disabled && contains(descriptor.rect, point)) || null;
}

export function descriptorCenter(descriptor) {
  return {
    x: descriptor.rect.x + descriptor.rect.w / 2,
    y: descriptor.rect.y + descriptor.rect.h / 2,
  };
}

export function findDescriptor(surfaceElement, id, options = {}) {
  return collectHitDescriptors(surfaceElement, options).find((descriptor) => descriptor.id === id || descriptor.element?.dataset?.testid === id) || null;
}
