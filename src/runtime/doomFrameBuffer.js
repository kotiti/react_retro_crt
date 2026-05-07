const DOOM_FRAME_EVENT = 'cliux-source-redraw';

let latestFrame = null;
let lastNotifyAt = 0;

export function setDoomFrame(screen, width = 640, height = 400) {
  latestFrame = { screen, width, height, updatedAt: performance.now() };
  const now = latestFrame.updatedAt;
  if (now - lastNotifyAt > 33) {
    lastNotifyAt = now;
    window.dispatchEvent(new CustomEvent(DOOM_FRAME_EVENT, { detail: { source: 'doom' } }));
  }
}

export function getDoomFrame() {
  return latestFrame;
}

export function clearDoomFrame() {
  latestFrame = null;
  window.dispatchEvent(new CustomEvent(DOOM_FRAME_EVENT, { detail: { source: 'doom-clear' } }));
}

export { DOOM_FRAME_EVENT };
