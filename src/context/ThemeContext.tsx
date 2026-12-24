import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { PALETTES, paletteVars, type Palette } from '../theme/palettes';
import { SKINS } from '../theme/skins';
import { loadOwnImage, readScene, saveOwnImage, storeScene, type Scene } from '../theme/scene';

export type ThemePref = 'light' | 'dark' | 'system' | 'custom';
export interface CustomTheme { id: string; accent?: string }
type Resolved = 'light' | 'dark';

const STORAGE_KEY = 'vdev_theme';
const CUSTOM_KEY = 'vdev_palette';
const LOOKS: Palette[] = [...SKINS, ...PALETTES];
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
    const { id, accent } = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}');
    if (LOOKS.some((p) => p.id === id)) {
      return { id, accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : undefined };
    }
  } catch { /* storage blocked or broken value: use the first palette */ }
  return { id: PALETTES[0].id };
};

export const paletteOf = (custom: CustomTheme) => LOOKS.find((p) => p.id === custom.id) || PALETTES[0];
const skinOf = (custom: CustomTheme) => SKINS.find((s) => s.id === custom.id)?.id;

const resolve = (pref: ThemePref, custom: CustomTheme): Resolved => {
  if (pref === 'custom') return paletteOf(custom).dark ? 'dark' : 'light';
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
  const palette = paletteOf(custom);
  const vars = paletteVars(palette, custom.accent);
  const skin = skinOf(custom);
  root.dataset.palette = palette.id;
  if (skin) root.dataset.skin = skin;
  else delete root.dataset.skin;
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  // Keep the computed values too, so index.html can paint them before the app loads
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ ...custom, skin, theme, vars })); } catch { /* ignore */ }
};

interface ThemeCtx {
  theme: ThemePref;
  resolved: Resolved;
  setTheme: (t: ThemePref) => void;
  custom: CustomTheme;
  /** Pick a palette / accent and switch to the custom theme */
  setCustom: (c: CustomTheme) => void;
  /** Id of the full look in use, if any */
  skin?: string;
  scene: Scene;
  setScene: (s: Scene) => void;
  /** Object URL of the user's own picture */
  ownImage?: string;
  /** Stores the picture in this browser and shows it; throws with a readable message */
  uploadImage: (file: File) => Promise<void>;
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
  const [ownBlob, setOwnBlob] = useState<Blob>();
  const [ownImage, setOwnImage] = useState<string>();

  useEffect(() => { loadOwnImage().then((blob) => { if (blob) setOwnBlob((current) => current || blob); }); }, []);
  useEffect(() => {
    if (!ownBlob) return;
    const url = URL.createObjectURL(ownBlob);
    setOwnImage(url);
    return () => URL.revokeObjectURL(url);
  }, [ownBlob]);
  useEffect(() => {
    const { body } = document;
    body.dataset.scene = scene.source === 'own' && !ownImage ? 'theme' : scene.source;
    body.style.setProperty('--scene-show', String(scene.show / 100));
    if (ownImage) body.style.setProperty('--own-image', `url("${ownImage}")`);
  }, [scene, ownImage]);

  const setScene = useCallback((s: Scene) => { setSceneState(s); storeScene(s); }, []);
  const uploadImage = useCallback(async (file: File) => {
    setOwnBlob(await saveOwnImage(file));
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

  return <ThemeContext.Provider value={{ theme, resolved, setTheme, custom, setCustom, skin: theme === 'custom' ? skinOf(custom) : undefined, scene, setScene, ownImage, uploadImage }}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeCtx => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
