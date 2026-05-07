import { useRef } from 'react';
import { useOsStore } from '../state/osStore.js';
import { SemanticLayer } from '../accessibility/SemanticLayer.jsx';
import { SourceInputLayer } from '../input/SourceInputLayer.jsx';
import { CrtCompositor } from './crt/CrtCompositor.jsx';
import { SourceCanvas } from './source-canvas/SourceCanvas.jsx';
import { useCrtProfileStore } from './crt/profile/crtProfileStore.js';
import { profileToRuntimeGeometry } from './crt/profile/crtProfile.js';

export function DisplayHost({ alertOpen = false, runtime: providedRuntime, scene, children }) {
  const { crtEnabled } = useOsStore();
  const profile = useCrtProfileStore((state) => state.profile);
  const sourceRef = useRef(null);
  const sourceCanvasRef = useRef(null);
  const screenRef = useRef(null);
  const runtime = providedRuntime || profileToRuntimeGeometry(profile);

  return (
    <div className="crt-screen" data-testid="crt-screen" ref={screenRef} data-source-width={runtime.sourceWidth} data-source-height={runtime.sourceHeight}>
      <div className="crt-source-surface" ref={sourceRef} data-testid="crt-source-surface">
        <SourceCanvas canvasRef={sourceCanvasRef} alertOpen={alertOpen} runtime={runtime} scene={scene} />
        <div className="crt-desktop" data-testid="crt-desktop">
          {children}
          <SemanticLayer />
        </div>
      </div>
      <CrtCompositor sourceCanvasRef={sourceCanvasRef} enabled sourceRuntime={runtime} />
      <SourceInputLayer screenRef={screenRef} sourceRef={sourceRef} enabled={crtEnabled} alertOpen={alertOpen} warped={crtEnabled} runtime={runtime} scene={scene} />
      <div className="crt-overlay crt-scanlines" aria-hidden="true" />
      <div className="crt-overlay crt-glare" aria-hidden="true" />
      <div className="crt-overlay crt-vignette" aria-hidden="true" />
      <div className="crt-overlay crt-phosphor" aria-hidden="true" />
    </div>
  );
}
