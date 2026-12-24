import type { Palette } from './palettes';
import type { Effect } from './effects';

export type Category = 'anime' | 'game' | 'neon' | 'doom' | 'retro' | 'cute' | 'code';
export type Source = 'doki' | 'omarchy' | 'gogh' | 'daisyui' | 'official';

/** A theme the user can pick. The 400 of them live in library.ts, which only loads with the theme popup. */
export interface Look extends Palette {
  category: Category;
  source: Source;
  /** Anime / game the theme is about */
  series?: string;
  /** Button and frame style, see [data-skin] in skins.css */
  shape?: string;
  /** Id in BADGES */
  badge?: string;
  /** Id in SCENES */
  scene?: string;
  effect?: Effect;
}

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: 'anime', name: 'Anime' },
  { id: 'game', name: 'Game & phim' },
  { id: 'neon', name: 'Neon' },
  { id: 'doom', name: 'Tận thế' },
  { id: 'retro', name: 'Retro' },
  { id: 'cute', name: 'Dễ thương' },
  { id: 'code', name: 'Lập trình' },
];

export const SOURCES: Record<Source, { name: string; url?: string }> = {
  doki: { name: 'Doki Theme', url: 'https://github.com/doki-theme/doki-master-theme' },
  omarchy: { name: 'Omarchy', url: 'https://github.com/topics/omarchy-theme' },
  gogh: { name: 'Gogh', url: 'https://github.com/Gogh-Co/Gogh' },
  daisyui: { name: 'daisyUI', url: 'https://github.com/saadeghi/daisyui' },
  official: { name: 'Bản chính thức' },
};

/** Signature under the logo */
export const mottoOf = (look: Look) => (look.shape || look.scene ? look.series || look.name : undefined);
