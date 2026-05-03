import { useEffect, useMemo, useState } from 'react';
import { useOsStore } from './state/osStore.js';
import { AlertBox, Desktop, OSWindow, TaskBar } from './ui/primitives/OSPrimitives.jsx';
import { CharacterPanel, InventoryPanel, JournalPanel, MainTerminal, SignalPanel } from './ui/features/GamePanels.jsx';
import { DisplayHost } from './display/DisplayHost.jsx';
import { CrtCabinet } from './display/cabinet/CrtCabinet.jsx';
import { useCrtProfileStore } from './display/crt/profile/crtProfileStore.js';
import { profileToRuntimeGeometry } from './display/crt/profile/crtProfile.js';
import { CrtTweaksPanel } from './tweaks/CrtTweaksPanel.jsx';
import './styles/retro-os.css';
import './styles/tweaks.css';

function getViewport() {
  if (typeof window === 'undefined') return { width: 1600, height: 900 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function App() {
  const { crtEnabled, tickClock } = useOsStore();
  const profile = useCrtProfileStore((state) => state.profile);
  const [alertOpen, setAlertOpen] = useState(false);
  const [viewport, setViewport] = useState(getViewport);
  const runtime = useMemo(() => profileToRuntimeGeometry(profile, viewport), [profile, viewport]);

  useEffect(() => {
    const fitLayout = () => setViewport(getViewport());
    fitLayout();
    window.addEventListener('resize', fitLayout);
    return () => window.removeEventListener('resize', fitLayout);
  }, []);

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
          <DisplayHost alertOpen={alertOpen} runtime={runtime}>
            <Desktop />
            <OSWindow id="character" title="PLAYER STATUS"><CharacterPanel /></OSWindow>
            <OSWindow id="main" title="MAIN TERMINAL"><MainTerminal /></OSWindow>
            <OSWindow id="journal" title="JOURNAL"><JournalPanel /></OSWindow>
            <OSWindow id="inventory" title="INVENTORY"><InventoryPanel /></OSWindow>
            <OSWindow id="signal" title="SIGNAL TRACE"><SignalPanel /></OSWindow>
            <TaskBar />
            <AlertBox open={alertOpen} onOpenChange={setAlertOpen} />
          </DisplayHost>
        </div>
      </div>
      <CrtTweaksPanel />
    </main>
  );
}

export default App;
