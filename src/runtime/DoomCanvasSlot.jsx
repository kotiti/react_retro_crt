import { useEffect, useRef, useState } from 'react';
import { DOOM } from 'wasm-doom';
import { clearDoomFrame, setDoomFrame } from './doomFrameBuffer.js';

export function DoomCanvasSlot({ className = '', canvasClassName = '', statusClassName = '' }) {
  const hostRef = useRef(null);
  const canvasRef = useRef(null);
  const doomRef = useRef(null);
  const imageDataRef = useRef(null);
  const aliveRef = useRef(true);
  const keyCountRef = useRef(0);
  const [status, setStatus] = useState('Ready');
  const [booting, setBooting] = useState(false);
  const [started, setStarted] = useState(false);

  const startDoom = async () => {
    if (doomRef.current || booting) {
      hostRef.current?.focus();
      return { started: true, status };
    }
    const canvas = canvasRef.current;
    if (!canvas) return { started: false, status: 'Canvas missing' };
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      setStatus('Canvas2D unavailable');
      return { started: false, status: 'Canvas2D unavailable' };
    }

    setBooting(true);
    setStatus('Booting');
    canvas.width = 640;
    canvas.height = 400;
    imageDataRef.current = ctx.createImageData(640, 400);

    try {
      const doom = new DOOM({
        screenWidth: 320,
        screenHeight: 200,
        wasmURL: '/assets/doom/doom.wasm',
        // CRT ON renders the live DOM game through the compositor and receives
        // pointer events on SourceInputLayer, so the hidden host element is not
        // a reliable keyboard target. Bind to window while DOOM is running so
        // controls work identically in CRT ON/OFF after the game is started.
        keyboardTarget: window,
        enableLogs: false,
        onFrameRender: ({ screen }) => {
          if (!aliveRef.current) return;
          setDoomFrame(screen, 640, 400);
          const imageData = imageDataRef.current;
          if (!imageData) return;
          imageData.data.set(screen);
          ctx.putImageData(imageData, 0, 0);
        },
      });
      doomRef.current = doom;
      await doom.start();
      hostRef.current?.focus();
      setStarted(true);
      setStatus('Running');
      return { started: true, status: 'Running' };
    } catch (error) {
      doomRef.current = null;
      const message = `Failed: ${error?.message || 'unknown error'}`;
      setStatus(message);
      console.error('Embedded DOOM boot failed', error);
      return { started: false, status: message };
    } finally {
      setBooting(false);
    }
  };

  useEffect(() => {
    aliveRef.current = true;
    const api = {
      start: startDoom,
      isRunning: () => started || !!doomRef.current,
      status: () => status,
      focus: () => hostRef.current?.focus(),
      keyCount: () => keyCountRef.current,
    };
    window.__REACT_RETRO_CRT_DOOM_START = api.start;
    window.__REACT_RETRO_CRT_DOOM_STATUS = api;
    return () => {
      aliveRef.current = false;
      doomRef.current = null;
      clearDoomFrame();
      if (window.__REACT_RETRO_CRT_DOOM_START === api.start) delete window.__REACT_RETRO_CRT_DOOM_START;
      if (window.__REACT_RETRO_CRT_DOOM_STATUS === api) delete window.__REACT_RETRO_CRT_DOOM_STATUS;
    };
  }, [started, status]);

  useEffect(() => {
    if (!started && !doomRef.current) return undefined;
    const onKeyDown = () => {
      keyCountRef.current += 1;
      window.__REACT_RETRO_CRT_DOOM_KEY_COUNT = keyCountRef.current;
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [started]);

  return (
    <div className={className} ref={hostRef} tabIndex={0} data-testid="doom-runtime-host" data-doom-status={status}>
      <canvas ref={canvasRef} data-testid="doom-canvas" className={canvasClassName} width="640" height="400" />
      <span className={statusClassName} data-testid="doom-status">{booting ? 'Booting' : started ? 'Running' : status}</span>
    </div>
  );
}
