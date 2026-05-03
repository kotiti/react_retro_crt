import { CRT_CONFIG } from './crtConfig.js';

export function distortUv(uv, config = CRT_CONFIG) {
  const frameSize = config.frameSize;
  const curvature = config.curvature;
  const coverCompensation = Math.min(0.18, Math.max(0, curvature * 0.3 + frameSize * 1.8));
  const compensated = {
    x: (uv.x - 0.5) * (1 - coverCompensation) + 0.5,
    y: (uv.y - 0.5) * (1 - coverCompensation) + 0.5,
  };
  const padded = {
    x: compensated.x * (1 + frameSize * 2) - frameSize,
    y: compensated.y * (1 + frameSize * 2) - frameSize,
  };
  const cc = { x: padded.x - 0.5, y: padded.y - 0.5 };
  const distortion = (cc.x * cc.x + cc.y * cc.y) * curvature;
  const factor = (1 + distortion) * distortion;
  return {
    x: padded.x + cc.x * factor,
    y: padded.y + cc.y * factor,
  };
}

export function inverseDistortUv(sourceUv, config = CRT_CONFIG) {
  let guess = { x: sourceUv.x, y: sourceUv.y };
  for (let i = 0; i < 9; i += 1) {
    const mapped = distortUv(guess, config);
    const error = { x: mapped.x - sourceUv.x, y: mapped.y - sourceUv.y };
    guess = {
      x: guess.x - error.x * 0.86,
      y: guess.y - error.y * 0.86,
    };
  }
  return guess;
}

export function viewportToOutputUv(screenRect, clientX, clientY) {
  return {
    x: (clientX - screenRect.left) / screenRect.width,
    y: (clientY - screenRect.top) / screenRect.height,
  };
}

export function layerToSourceUv(layerUv, config = CRT_CONFIG) {
  const matteX = config.matteX ?? 0;
  const matteY = config.matteY ?? 0;
  const contentW = Math.max(0.01, 1 - matteX * 2);
  const contentH = Math.max(0.01, 1 - matteY * 2);
  return {
    x: (layerUv.x - matteX) / contentW,
    y: (layerUv.y - matteY) / contentH,
  };
}

export function sourceToLayerUv(sourceUv, config = CRT_CONFIG) {
  const matteX = config.matteX ?? 0;
  const matteY = config.matteY ?? 0;
  const contentW = Math.max(0.01, 1 - matteX * 2);
  const contentH = Math.max(0.01, 1 - matteY * 2);
  return {
    x: matteX + sourceUv.x * contentW,
    y: matteY + sourceUv.y * contentH,
  };
}


export function outputUvToSourcePoint(outputUv, config = CRT_CONFIG) {
  const layerUv = distortUv(outputUv, config);
  const sourceUv = layerToSourceUv(layerUv, config);
  const sourceInside = sourceUv.x >= 0 && sourceUv.x <= 1 && sourceUv.y >= 0 && sourceUv.y <= 1;
  return {
    x: sourceUv.x * config.stageWidth,
    y: sourceUv.y * config.stageHeight,
    uv: sourceUv,
    layerUv,
    inside: sourceInside,
  };
}

export function sourcePointToOutputUv(point, config = CRT_CONFIG) {
  const sourceUv = {
    x: point.x / config.stageWidth,
    y: point.y / config.stageHeight,
  };
  return inverseDistortUv(sourceToLayerUv(sourceUv, config), config);
}

export function sourcePointToViewport(screenRect, point, config = CRT_CONFIG) {
  const uv = sourcePointToOutputUv(point, config);
  return {
    x: screenRect.left + uv.x * screenRect.width,
    y: screenRect.top + uv.y * screenRect.height,
    uv,
  };
}

export function viewportToSourcePoint(screenRect, clientX, clientY, config = CRT_CONFIG) {
  const outputUv = viewportToOutputUv(screenRect, clientX, clientY);
  return {
    outputUv,
    ...outputUvToSourcePoint(outputUv, config),
  };
}
