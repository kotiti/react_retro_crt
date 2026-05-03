import { create } from 'zustand';
import { DEFAULT_PROFILE_ID, defaultCrtProfile, normalizeCrtProfile, parseProfileJson, PRESET_PROFILES, profileToRuntimeGeometry, setPathValue } from './crtProfile.js';

const STORAGE_KEY = 'cli-ux.crt-profile.v3.lastProfile';

function readStoredProfile() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion !== 1 || parsed?.defaultProfileId !== DEFAULT_PROFILE_ID) return null;
    if (!parsed.profile?.id || parsed.profile?.schemaVersion !== 1) return null;
    return parsed.profile;
  } catch {
    return null;
  }
}

function persist(profile) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify({
      schemaVersion: 1,
      defaultProfileId: DEFAULT_PROFILE_ID,
      profile,
    }));
  } catch {}
}

const storedProfile = readStoredProfile();

function initialProfile() {
  return normalizeCrtProfile(storedProfile || defaultCrtProfile());
}

export const useCrtProfileStore = create((set, get) => ({
  profile: initialProfile(),
  presets: PRESET_PROFILES.map((profile) => normalizeCrtProfile(profile)),
  lastError: null,
  profileSource: storedProfile ? 'localStorage' : 'default',
  setCrtProfilePatch: (path, value) => set((state) => {
    const next = normalizeCrtProfile(setPathValue(state.profile, path, value));
    persist(next);
    return { profile: next, lastError: null, profileSource: 'session' };
  }),
  selectPreset: (id) => set((state) => {
    const preset = state.presets.find((item) => item.id === id) || state.presets[0];
    const next = normalizeCrtProfile(preset);
    persist(next);
    return { profile: next, lastError: null, profileSource: 'preset' };
  }),
  loadCrtProfile: (json) => {
    try {
      const next = normalizeCrtProfile(parseProfileJson(json));
      persist(next);
      set({ profile: next, lastError: null, profileSource: 'import' });
      return { ok: true, profile: next };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ lastError: message });
      return { ok: false, error: message };
    }
  },
  exportCrtProfile: () => JSON.stringify(get().profile, null, 2),
  resetCrtProfile: () => set(() => {
    const next = defaultCrtProfile();
    persist(next);
    return { profile: next, lastError: null, profileSource: 'default' };
  }),
  runtimeGeometry: (viewport) => profileToRuntimeGeometry(get().profile, viewport),
}));

export function getCrtRuntimeGeometry(viewport) {
  return profileToRuntimeGeometry(useCrtProfileStore.getState().profile, viewport);
}

if (typeof window !== 'undefined') {
  window.__CRT_PROFILE_STORE = useCrtProfileStore;
}
