const ACTION_ID_PATTERN = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/i;

export function isSerializableActionId(value) {
  return typeof value === 'string' && ACTION_ID_PATTERN.test(value);
}

export function actionDescriptor(actionId, payload = {}) {
  return { actionId, payload };
}
