import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../state/osStore.js';

export const DEFAULT_SOURCE_GEOMETRY = Object.freeze({
  sourceWidth: CRT_STAGE_WIDTH,
  sourceHeight: CRT_STAGE_HEIGHT,
  stageWidth: CRT_STAGE_WIDTH,
  stageHeight: CRT_STAGE_HEIGHT,
  taskbarHeight: TASKBAR_HEIGHT,
});

export function geometryValues(geometry = DEFAULT_SOURCE_GEOMETRY) {
  return {
    stageW: geometry.sourceWidth || geometry.stageWidth || CRT_STAGE_WIDTH,
    stageH: geometry.sourceHeight || geometry.stageHeight || CRT_STAGE_HEIGHT,
    taskbarH: geometry.taskbarHeight || TASKBAR_HEIGHT,
  };
}

export function getSourceStageTransform(geometry = DEFAULT_SOURCE_GEOMETRY) {
  const { stageW, stageH, taskbarH } = geometryValues(geometry);
  // The primitive scene is geometry-aware: a 4:3 profile builds a 4:3 scene,
  // not a letterboxed 16:9 scene. Keep the source coordinate space identical
  // to the active CRT source size so DOM and CRT renderers hit-test the same
  // nodes and text wrapping does not drift between ON/OFF modes.
  return {
    stageW,
    stageH,
    taskbarH,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    renderedWidth: stageW,
    renderedHeight: stageH,
    canonicalWidth: stageW,
    canonicalHeight: stageH,
  };
}

export function canonicalRectToStage(rect, geometry = DEFAULT_SOURCE_GEOMETRY) {
  const transform = getSourceStageTransform(geometry);
  return {
    x: transform.offsetX + rect.x * transform.scale,
    y: transform.offsetY + rect.y * transform.scale,
    w: rect.w * transform.scale,
    h: rect.h * transform.scale,
  };
}

export function stagePointToCanonical(point, geometry = DEFAULT_SOURCE_GEOMETRY) {
  const transform = getSourceStageTransform(geometry);
  return {
    x: (point.x - transform.offsetX) / transform.scale,
    y: (point.y - transform.offsetY) / transform.scale,
  };
}

export function stageDeltaToCanonical(delta, geometry = DEFAULT_SOURCE_GEOMETRY) {
  const transform = getSourceStageTransform(geometry);
  return {
    dx: delta.dx / transform.scale,
    dy: delta.dy / transform.scale,
  };
}
