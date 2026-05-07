import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH, TASKBAR_HEIGHT } from '../../state/osStore.js';
import { collectSceneHitDescriptors } from '../../framework/interaction/sceneHitModel.js';

const DEFAULT_GEOMETRY = {
  sourceWidth: CRT_STAGE_WIDTH,
  sourceHeight: CRT_STAGE_HEIGHT,
  stageWidth: CRT_STAGE_WIDTH,
  stageHeight: CRT_STAGE_HEIGHT,
  taskbarHeight: TASKBAR_HEIGHT,
};

export function collectSourceHitDescriptors(scene, surfaceElement, { geometry = DEFAULT_GEOMETRY } = {}) {
  if (!scene) return [];
  return collectSceneHitDescriptors(scene, surfaceElement, { geometry });
}
