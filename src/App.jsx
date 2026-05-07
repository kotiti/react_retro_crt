import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useOsStore } from './state/osStore.js';
import { DisplayHost } from './display/DisplayHost.jsx';
import { CrtCabinet } from './display/cabinet/CrtCabinet.jsx';
import { useCrtProfileStore } from './display/crt/profile/crtProfileStore.js';
import { profileToRuntimeGeometry } from './display/crt/profile/crtProfile.js';
import { CrtTweaksPanel } from './tweaks/CrtTweaksPanel.jsx';
import { compileOsDemoScene } from './apps/os-demo/compileOsDemoScene.js';
import { DomRenderer } from './framework/renderers/dom/DomRenderer.jsx';
import { dispatchSceneAction } from './framework/interaction/sceneActions.js';
import { createGeneratedSettingsWindowScene } from '../.crt/generated/settings-window.scene.js';
import './styles/retro-os.css';
import './styles/tweaks.css';

function getViewport() {
  if (typeof window === 'undefined') return { width: 1600, height: 900 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function App() {
  const osState = useOsStore(useShallow((state) => ({
    activeId: state.activeId,
    alertOpen: state.alertOpen,
    contextMenu: state.contextMenu,
    crtEnabled: state.crtEnabled,
    chatgpt: state.chatgpt,
    desktopIcons: state.desktopIcons,
    gameTime: state.gameTime,
    hoverTargetId: state.hoverTargetId,
    pickedChoice: state.pickedChoice,
    startOpen: state.startOpen,
    vfs: state.vfs,
    windows: state.windows,
  })));
  const tickClock = useOsStore((state) => state.tickClock);
  const { crtEnabled } = osState;
  const profile = useCrtProfileStore((state) => state.profile);
  const [viewport, setViewport] = useState(getViewport);
  const [transformDemoEnabled, setTransformDemoEnabled] = useState(() => (
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('crtTransformDemo')
  ));
  const runtime = useMemo(() => profileToRuntimeGeometry(profile, viewport), [profile, viewport]);
  const generatedSettingsScene = useMemo(() => createGeneratedSettingsWindowScene(), []);
  const scene = useMemo(() => {
    const compiled = compileOsDemoScene(osState, { geometry: runtime }).scene;
    if (!transformDemoEnabled) return compiled;
    return {
      ...compiled,
      children: [
        ...(compiled.children || []),
        generatedSettingsScene,
      ],
    };
  }, [osState, runtime, transformDemoEnabled, generatedSettingsScene]);
  const dispatchAction = (action, event, descriptor) => dispatchSceneAction(action, useOsStore, { ...descriptor, element: event?.currentTarget });

  useEffect(() => {
    const fitLayout = () => setViewport(getViewport());
    fitLayout();
    window.addEventListener('resize', fitLayout);
    return () => window.removeEventListener('resize', fitLayout);
  }, []);

  useEffect(() => {
    const syncTransformDemoFlag = () => {
      setTransformDemoEnabled(new URLSearchParams(window.location.search).has('crtTransformDemo'));
    };
    window.addEventListener('popstate', syncTransformDemoFlag);
    return () => window.removeEventListener('popstate', syncTransformDemoFlag);
  }, []);

  useEffect(() => {
    window.__CRT_DOM_TRANSFORM_SMOKE__ = {
      generated: true,
      rootType: generatedSettingsScene.type,
      rootId: generatedSettingsScene.id,
      childTypes: (generatedSettingsScene.children || []).map((child) => child.type),
      buttonAction: (generatedSettingsScene.children || []).find((child) => child.type === 'CrtButton')?.action?.actionId,
    };
  }, [generatedSettingsScene]);

  useEffect(() => {
    tickClock();
    const id = window.setInterval(tickClock, 1000);
    return () => window.clearInterval(id);
  }, [tickClock]);

  return (
    <main className={`crt-root ${crtEnabled ? 'crt-on' : 'crt-off'}`} data-testid="crt-root" data-crt={crtEnabled ? 'on' : 'off'} data-profile-id={profile.id}>
      <div className="crt-cabinet">
        <CrtCabinet runtime={runtime} />
        <div className="crt-stage" data-testid="crt-stage" style={{ '--stage-scale': runtime.scale, ...runtime.cssVars }}>
          <DisplayHost alertOpen={false} runtime={runtime} scene={scene}>
            <DomRenderer scene={scene} dispatchAction={dispatchAction} geometry={runtime} />
          </DisplayHost>
        </div>
      </div>
      <CrtTweaksPanel />
    </main>
  );
}

export default App;


