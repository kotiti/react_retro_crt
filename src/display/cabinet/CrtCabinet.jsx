import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function CrtCabinet({ runtime }) {
  const canvasRef = useRef(null);
  const enabled = runtime?.profile?.cabinet?.enabled && runtime?.profile?.cabinet?.type === 'simple-three';
  const screenCssWidth = Math.max(1, (runtime?.sourceWidth || 1600) * (runtime?.scale || 1));
  const screenCssHeight = Math.max(1, (runtime?.sourceHeight || 900) * (runtime?.scale || 1));
  const bezelPx = Math.round(Math.max(42, Math.min(180, screenCssWidth * (runtime?.profile?.cabinet?.bezelSize || 0.06))));
  const bottomPx = Math.round(bezelPx * 1.32);
  const screenTopPx = bezelPx * 0.58;
  const frameAlignYPx = bottomPx / 2 - bezelPx * 0.08;
  const cssPx = (value) => `${Number(value).toFixed(3)}px`;
  const frameStyle = {
    '--cabinet-screen-w': cssPx(screenCssWidth),
    '--cabinet-screen-h': cssPx(screenCssHeight),
    '--cabinet-bezel': `${bezelPx}px`,
    '--cabinet-bottom': `${bottomPx}px`,
    '--cabinet-screen-y': cssPx(screenTopPx),
    '--cabinet-align-y': cssPx(frameAlignYPx),
    '--cabinet-depth': `${Math.round(18 + (runtime?.profile?.cabinet?.depth || 0.18) * 80)}px`,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return undefined;
    let disposed = false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, depth: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    camera.position.set(0, 0, 7);

    const group = new THREE.Group();
    const aspect = runtime.aspectRatio || 16 / 9;
    const screenW = 4.8 * Math.min(1.25, Math.max(0.75, aspect / (16 / 9)));
    const screenH = screenW / aspect;
    const bezel = runtime.profile.cabinet.bezelSize * 8;
    const depth = Math.max(0.18, runtime.profile.cabinet.depth * 3);

    const outerGeo = new THREE.BoxGeometry(screenW + bezel * 2.6, screenH + bezel * 2.5, depth);
    const outerMat = new THREE.MeshStandardMaterial({ color: 0x18231c, roughness: 0.78, metalness: 0.12 });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.z = -0.35;
    group.add(outer);

    const glassGeo = new THREE.PlaneGeometry(screenW + bezel * 1.1, screenH + bezel * 0.9, 16, 10);
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x0b1b15, transparent: true, opacity: 0.34, side: THREE.DoubleSide });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.z = -0.08;
    group.add(glass);

    const lipGeo = new THREE.TorusGeometry(Math.max(screenW, screenH) * 0.55, 0.025, 8, 96);
    const lipMat = new THREE.MeshBasicMaterial({ color: 0x385247, transparent: true, opacity: 0.5 });
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.scale.set(aspect * 0.9, 0.56, 1);
    lip.position.z = 0.01;
    group.add(lip);

    scene.add(group);
    scene.add(new THREE.AmbientLight(0x6a806d, 1.4));
    const light = new THREE.DirectionalLight(0x8fb196, 1.2);
    light.position.set(-2, 3, 4);
    scene.add(light);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = Math.max(0.1, rect.width / Math.max(1, rect.height));
      camera.updateProjectionMatrix();
      render();
    };
    const render = () => {
      if (disposed) return;
      group.rotation.x = -0.035;
      group.rotation.y = 0.008;
      renderer.render(scene, camera);
    };
    resize();
    render();
    window.addEventListener('resize', resize);
    return () => {
      disposed = true;
      window.removeEventListener('resize', resize);
      outerGeo.dispose(); glassGeo.dispose(); lipGeo.dispose(); outerMat.dispose(); glassMat.dispose(); lipMat.dispose(); renderer.dispose();
    };
  }, [enabled, runtime?.sourceWidth, runtime?.sourceHeight, runtime?.profile?.cabinet?.bezelSize, runtime?.profile?.cabinet?.depth]);

  if (!enabled) return null;
  return (
    <>
      <div className="crt-cabinet-frame" data-testid="crt-cabinet-frame" style={frameStyle} aria-hidden="true">
        <div className="crt-cabinet-frame__top" />
        <div className="crt-cabinet-frame__left" />
        <div className="crt-cabinet-frame__right" />
        <div className="crt-cabinet-frame__bottom" />
        <div className="crt-cabinet-frame__badge">CRT-UX 2099</div>
        <div className="crt-cabinet-frame__vent" />
      </div>
      <canvas ref={canvasRef} className="crt-cabinet-model" data-testid="crt-cabinet-model" aria-hidden="true" />
    </>
  );
}
