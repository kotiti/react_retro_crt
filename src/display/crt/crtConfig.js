import { CRT_STAGE_HEIGHT, CRT_STAGE_WIDTH } from '../../state/osStore.js';
import { defaultCrtProfile, profileToRuntimeGeometry } from './profile/crtProfile.js';

export const CRT_CONFIG = Object.freeze({
  stageWidth: CRT_STAGE_WIDTH,
  stageHeight: CRT_STAGE_HEIGHT,
  curvature: 0.22,
  frameSize: 0.02,
  edgeRoundness: 0.035,
  edgeSoftness: 0.12,
  matteX: 0.04,
  matteY: 0.032,
  scanline: 0.1,
  mask: 0.03,
  bloom: 0.13,
  chroma: 0.00075,
  vignette: 0.58,
});

export function getDefaultCrtConfig() {
  return profileToRuntimeGeometry(defaultCrtProfile()).crtConfig;
}
