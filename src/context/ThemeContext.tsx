import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { PALETTES, paletteVars } from '../theme/palettes';

export type ThemePref = 'light' | 'dark' | 'system' | 'custom';
export interface CustomTheme { id: string; accent?: string }
type Resolved = 'light' | 'dark';

const STORAGE_KEY = 'vdev_theme';
const CUSTOM_KEY = 'vdev_palette';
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
    if (PALETTES.some((p) => p.id === id)) {
      return { id, accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : undefined };
    }
  } catch { /* storage blocked or broken value: use the first palette */ }
  return { id: PALETTES[0].id };
};

const paletteOf = (custom: CustomTheme) => PALETTES.find((p) => p.id === custom.id) || PALETTES[0];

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
    return;
  }
  const palette = paletteOf(custom);
  const vars = paletteVars(palette, custom.accent);
  root.dataset.palette = palette.id;
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  // Keep the computed values too, so index.html can paint them before the app loads
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ ...custom, theme, vars })); } catch { /* ignore */ }
};

interface ThemeCtx {
  theme: ThemePref;
  resolved: Resolved;
  setTheme: (t: ThemePref) => void;
  custom: CustomTheme;
  /** Pick a palette / accent and switch to the custom theme */
  setCustom: (c: CustomTheme) => void;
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

  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t);
    try { localStorage.setItem(STORAGE_KEY, t); } catch { /* ignore */ }
  }, []);

  const setCustom = useCallback((c: CustomTheme) => {
    setCustomState(c);
    setTheme('custom');
  }, [setTheme]);

  return <ThemeContext.Provider value={{ theme, resolved, setTheme, custom, setCustom }}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeCtx => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
