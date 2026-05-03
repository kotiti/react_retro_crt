import { useEffect, useMemo, useState } from 'react';
import { useCrtProfileStore } from '../display/crt/profile/crtProfileStore.js';

function Field({ label, children }) {
  return <label className="tweak-field"><span>{label}</span>{children}</label>;
}

function NumberControl({ label, path, min, max, step = 0.01 }) {
  const profile = useCrtProfileStore((state) => state.profile);
  const setPatch = useCrtProfileStore((state) => state.setCrtProfilePatch);
  const value = path.split('.').reduce((acc, key) => acc?.[key], profile) ?? 0;
  return (
    <Field label={`${label}: ${Number(value).toFixed(step < 0.01 ? 4 : 2)}`}>
      <input type="range" data-tweak-path={path} data-testid={`tweak-${path}`} min={min} max={max} step={step} value={value} onChange={(event) => setPatch(path, Number(event.target.value))} />
    </Field>
  );
}

function SelectControl({ label, path, options }) {
  const profile = useCrtProfileStore((state) => state.profile);
  const setPatch = useCrtProfileStore((state) => state.setCrtProfilePatch);
  const value = path.split('.').reduce((acc, key) => acc?.[key], profile) ?? options[0]?.value;
  return (
    <Field label={label}>
      <select data-tweak-path={path} data-testid={`tweak-${path}`} value={value} onChange={(event) => setPatch(path, event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}

function CheckboxControl({ label, path }) {
  const profile = useCrtProfileStore((state) => state.profile);
  const setPatch = useCrtProfileStore((state) => state.setCrtProfilePatch);
  const value = Boolean(path.split('.').reduce((acc, key) => acc?.[key], profile));
  return <label className="tweak-checkbox"><input type="checkbox" data-tweak-path={path} data-testid={`tweak-${path}`} checked={value} onChange={(event) => setPatch(path, event.target.checked)} /> {label}</label>;
}

function ColorControl({ label, path }) {
  const profile = useCrtProfileStore((state) => state.profile);
  const setPatch = useCrtProfileStore((state) => state.setCrtProfilePatch);
  const value = path.split('.').reduce((acc, key) => acc?.[key], profile) ?? '#000000';
  return <Field label={label}><input type="color" data-tweak-path={path} data-testid={`tweak-${path}`} value={value} onChange={(event) => setPatch(path, event.target.value)} /></Field>;
}

function Group({ title, children }) {
  return <fieldset className="tweak-group"><legend>{title}</legend>{children}</fieldset>;
}

export function CrtTweaksPanel() {
  const profile = useCrtProfileStore((state) => state.profile);
  const presets = useCrtProfileStore((state) => state.presets);
  const selectPreset = useCrtProfileStore((state) => state.selectPreset);
  const exportProfile = useCrtProfileStore((state) => state.exportCrtProfile);
  const loadProfile = useCrtProfileStore((state) => state.loadCrtProfile);
  const resetProfile = useCrtProfileStore((state) => state.resetCrtProfile);
  const lastError = useCrtProfileStore((state) => state.lastError);
  const [open, setOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const exported = useMemo(() => JSON.stringify(profile, null, 2), [profile]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const doExport = () => setJsonText(exportProfile());
  const doImport = () => loadProfile(jsonText || exported);

  return (
    <aside className={`crt-tweaks ${open ? 'is-open' : ''}`} data-testid="crt-tweaks-panel" aria-label="CRT tweaks panel">
      <button type="button" className="crt-tweaks__toggle" data-testid="crt-tweaks-toggle" onClick={() => setOpen((value) => !value)}>
        CRT Tweaks
      </button>
      {open && (
        <div className="crt-tweaks__panel">
          <header><strong>CRT Profile</strong><small>{profile.label} / {profile.id}</small></header>
          <Group title="Preset">
            <Field label="Preset">
              <select value={profile.id} onChange={(event) => selectPreset(event.target.value)}>
                {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
              </select>
            </Field>
            <button type="button" data-testid="tweak-reset" onClick={resetProfile}>Reset default</button>
          </Group>
          <Group title="Screen">
            <SelectControl label="Aspect" path="screen.aspect" options={[{ value: '16:9', label: '16:9' }, { value: '4:3', label: '4:3' }, { value: '2:1', label: '2:1' }]} />
            <SelectControl label="Fit" path="screen.fit" options={[{ value: 'contain', label: 'Contain' }, { value: 'cover-height', label: 'Cover height' }, { value: 'cover-width', label: 'Cover width' }, { value: 'stretch-debug', label: 'Stretch debug' }]} />
            <SelectControl label="Sizing" path="screen.sizingMode" options={[{ value: 'fixed', label: 'Fixed' }, { value: 'fluid', label: 'Fluid' }]} />
            <NumberControl label="Overscan" path="screen.overscan" min={0} max={0.18} />
            <NumberControl label="Zoom" path="screen.zoom" min={0.75} max={1.25} />
          </Group>
          <Group title="Distortion">
            <CheckboxControl label="Curvature enabled" path="distortion.enabled" />
            <NumberControl label="Curvature" path="distortion.curvature" min={0} max={0.55} />
            <NumberControl label="Frame size" path="distortion.frameSize" min={0} max={0.09} />
          </Group>
          <Group title="Phosphor / Optics">
            <NumberControl label="Scanline" path="phosphor.scanline" min={0} max={0.45} />
            <NumberControl label="Mask" path="phosphor.mask" min={0} max={0.35} />
            <NumberControl label="Bloom" path="optics.bloom" min={0} max={0.65} />
            <NumberControl label="Chroma" path="optics.chroma" min={0} max={0.006} step={0.00005} />
            <NumberControl label="Vignette" path="optics.vignette" min={0} max={1} />
            <NumberControl label="Glare" path="optics.glare" min={0} max={0.5} />
            <NumberControl label="Glow line" path="optics.glowingLine" min={0} max={0.12} />
          </Group>
          <Group title="Color / Motion">
            <ColorControl label="Overlay" path="color.overlay" />
            <NumberControl label="Overlay opacity" path="color.overlayOpacity" min={0} max={0.6} />
            <NumberControl label="Brightness" path="color.brightness" min={0.4} max={1.8} />
            <NumberControl label="Contrast" path="color.contrast" min={0.4} max={1.8} />
            <NumberControl label="Static noise" path="motion.staticNoise" min={0} max={0.5} />
            <NumberControl label="Jitter" path="motion.jitter" min={0} max={0.25} />
            <NumberControl label="Flicker" path="motion.flicker" min={0} max={0.2} />
            <NumberControl label="Lag" path="motion.lag" min={0} max={0.85} />
          </Group>
          <Group title="Cursor / Cabinet">
            <SelectControl label="Cursor" path="cursor.mode" options={[{ value: 'crt-shader', label: 'CRT shader cursor' }, { value: 'native', label: 'Native cursor' }]} />
            <SelectControl label="Cursor style" path="cursor.style" options={[{ value: 'old-win-arrow', label: 'Old Windows arrow' }, { value: 'crosshair', label: 'Crosshair' }, { value: 'block', label: 'Block' }, { value: 'native', label: 'Native' }]} />
            <NumberControl label="Cursor scale" path="cursor.scale" min={0.5} max={2.5} />
            <CheckboxControl label="Cabinet enabled" path="cabinet.enabled" />
            <NumberControl label="Cabinet bezel" path="cabinet.bezelSize" min={0} max={0.18} />
            <NumberControl label="Cabinet depth" path="cabinet.depth" min={0} max={0.5} />
          </Group>
          <Group title="Import / Export">
            <div className="tweak-actions">
              <button type="button" data-testid="tweak-export" onClick={doExport}>Export JSON</button>
              <button type="button" data-testid="tweak-import" onClick={doImport}>Import JSON</button>
            </div>
            <textarea data-testid="tweak-json" value={jsonText} placeholder={exported} onChange={(event) => setJsonText(event.target.value)} spellCheck="false" />
            {lastError && <p className="tweak-error">{lastError}</p>}
          </Group>
        </div>
      )}
    </aside>
  );
}
