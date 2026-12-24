import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SceneLayer, type Backdrop } from '../components/SceneLayer';
import { PALETTES, paletteVars } from '../theme/palettes';
import { mottoOf, SOURCES, type Look } from '../theme/looks';
import { SCENES } from '../theme/scenes';
import { isEffect } from '../theme/effects';
import { loadOwnMedia, readScene, saveOwnMedia, storeScene, type OwnMedia, type Scene } from '../theme/scene';

export type ThemePref = 'light' | 'dark' | 'system' | 'custom';
/** The whole look is stored, not only its id: the library (200 themes) then loads only with the popup */
export interface CustomTheme { look: Look; accent?: string }
type Resolved = 'light' | 'dark';

const STORAGE_KEY = 'vdev_theme';
const CUSTOM_KEY = 'vdev_palette';
const HEX = /^#[0-9a-f]{6}$/i;
const COLORS = ['app', 'card', 'sidebar', 'hover', 'border', 'text', 'muted', 'accent', 'link', 'green', 'yellow', 'red', 'purple'] as const;
const fromPalette = (id?: string): Look => ({ ...(PALETTES.find((p) => p.id === id) || PALETTES[0]), category: 'code', source: 'official' });
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

const readPref = (): ThemePref => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark' || v === 'system' || v === 'custom') return v;
  } catch { /* storage blocked: fall back to system */ }
  return 'system';
};

const readCustom = (): CustomTheme => {
  try {
    const { id, look, accent } = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}');
    // The source check also retires themes that were taken out of the library
    const valid = look && typeof look.name === 'string' && Object.hasOwn(SOURCES, look.source) && COLORS.every((c) => HEX.test(look[c]));
    // Older versions stored only the palette id
    return { look: valid ? look : fromPalette(id), accent: HEX.test(accent) ? accent : undefined };
  } catch { /* storage blocked or broken value: use the first palette */ }
  return { look: fromPalette() };
};

const resolve = (pref: ThemePref, custom: CustomTheme): Resolved => {
  if (pref === 'custom') return custom.look.dark ? 'dark' : 'light';
  return pref === 'system' ? (media().matches ? 'dark' : 'light') : pref;
};

// Same logic as the inline script in index.html (that one runs before paint to avoid a flash)
const apply = (theme: Resolved, custom?: CustomTheme) => {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.cssText = '';
  root.style.colorScheme = theme;
  if (!custom) {
    delete root.dataset.palette;
    delete root.dataset.skin;
    return;
  }
  const { look } = custom;
  const vars = paletteVars(look, custom.accent, !!(look.scene || look.effect));
  const motto = mottoOf(look);
  if (motto) vars['--motto'] = JSON.stringify(motto);
  // A look with a background but no shape of its own still shows its signature
  const skin = look.shape || (motto ? 'plain' : undefined);
  root.dataset.palette = look.id;
  if (skin) root.dataset.skin = skin;
  else delete root.dataset.skin;
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  // Keep the computed values too, so index.html can paint them before the app loads
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ ...custom, id: look.id, skin, theme, vars })); } catch { /* ignore */ }
};

interface ThemeCtx {
  theme: ThemePref;
  resolved: Resolved;
  setTheme: (t: ThemePref) => void;
  custom: CustomTheme;
  /** Pick a look / accent and switch to the custom theme */
  setCustom: (c: CustomTheme) => void;
  /** Look in use, unless the user is on Sáng / Tối / Hệ thống */
  look?: Look;
  scene: Scene;
  setScene: (s: Scene) => void;
  /** What is behind the page right now */
  backdrop: Backdrop;
  /** The user's own picture or video */
  own?: { url: string; still?: string; video: boolean };
  /** Stores the file in this browser and shows it; throws with a readable message */
  uploadOwn: (file: File) => Promise<void>;
}

const ThemeContext = createContext<ThemeCtx | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemePref>(readPref);
  const [custom, setCustomState] = useState<CustomTheme>(readCustom);
  const [resolved, setResolved] = useState<Resolved>(() => resolve(readPref(), readCustom()));

  useEffect(() => {
    const next = resolve(theme, custom);
    setResolved(next);
    apply(next, theme === 'custom' ? custom : undefined);
    if (theme !== 'system') return;
    // Follow the OS live only while the user picked "system"
    const mq = media();
    const onChange = () => { const r = resolve('system', custom); setResolved(r); apply(r); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme, custom]);

  const [scene, setSceneState] = useState<Scene>(readScene);
  const [ownMedia, setOwnMedia] = useState<OwnMedia>();
  const [own, setOwn] = useState<ThemeCtx['own']>();
  const look = theme === 'custom' ? custom.look : undefined;

  useEffect(() => { loadOwnMedia().then((m) => { if (m) setOwnMedia((current) => current || m); }); }, []);
  useEffect(() => {
    if (!ownMedia) return;
    const url = URL.createObjectURL(ownMedia.file);
    const still = ownMedia.still && URL.createObjectURL(ownMedia.still);
    setOwn({ url, still, video: ownMedia.file.type.startsWith('video/') });
    return () => { URL.revokeObjectURL(url); if (still) URL.revokeObjectURL(still); };
  }, [ownMedia]);

  const backdrop = useMemo<Backdrop>(() => {
    if (scene.source === 'none') return {};
    if (scene.source === 'own' && own) {
      if (own.video) return { video: own.url };
      return { image: (!scene.motion && own.still) || own.url };
    }
    if (scene.source === 'fx' && isEffect(scene.id)) return { effect: scene.id };
    const picked = scene.source === 'pic' ? SCENES.find((s) => s.id === scene.id) : undefined;
    const picture = picked || SCENES.find((s) => s.id === look?.scene);
    if (picture) return { image: picture.image };
    return isEffect(look?.effect) ? { effect: look.effect } : {};
  }, [scene.source, scene.id, scene.motion, own, look]);

  useEffect(() => {
    const { body } = document;
    if (backdrop.image || backdrop.video || backdrop.effect) body.dataset.scene = 'on';
    else delete body.dataset.scene;
    body.style.setProperty('--scene', backdrop.image ? `url("${backdrop.image}")` : 'none');
  }, [backdrop]);

  const setScene = useCallback((s: Scene) => { setSceneState(s); storeScene(s); }, []);
  const uploadOwn = useCallback(async (file: File) => {
    setOwnMedia(await saveOwnMedia(file));
    setScene({ ...readScene(), source: 'own' });
  }, [setScene]);

  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t);
    try { localStorage.setItem(STORAGE_KEY, t); } catch { /* ignore */ }
  }, []);

  const setCustom = useCallback((c: CustomTheme) => {
    setCustomState(c);
    setTheme('custom');
  }, [setTheme]);

  const plain = resolved === 'dark' ? { background: '#09090b', accent: '#a1a1aa', second: '#52525b' } : { background: '#fafafa', accent: '#71717a', second: '#d4d4d8' };
  const tones = look ? { background: look.app, accent: custom.accent || look.accent, second: look.purple } : plain;
  const hasBackdrop = !!(backdrop.image || backdrop.video || backdrop.effect);
  return (
    <ThemeContext.Provider value={{ theme, resolved, setTheme, custom, setCustom, look, scene, setScene, backdrop, own, uploadOwn }}>
      {hasBackdrop && <SceneLayer backdrop={backdrop} show={scene.show} motion={scene.motion} tones={tones} />}
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeCtx => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
