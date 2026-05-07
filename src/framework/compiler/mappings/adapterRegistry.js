export const ADAPTER_REGISTRY = Object.freeze({
  select: {
    status: 'repairable',
    recommendedAdapter: 'selectToCrtDropdown',
    preferredPrimitive: 'CrtMenu',
    diagnosticCode: 'CRT_TRANSFORM_MISSING_ADAPTER',
  },
});

export function adapterForTag(tagName) {
  return ADAPTER_REGISTRY[String(tagName).toLowerCase()] || null;
}
