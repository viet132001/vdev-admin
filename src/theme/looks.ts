import type { Palette } from './palettes';
import type { Effect } from './effects';

export type Category = 'anime' | 'game' | 'neon' | 'doom' | 'retro' | 'cute' | 'code';
export type Source = 'doki' | 'gogh' | 'daisyui' | 'css98' | 'cssxp' | 'nes' | 'official';

/** A theme the user can pick. About 200 of them live in library.ts, which only loads with the theme popup. */
export interface Look extends Palette {
  category: Category;
  source: Source;
  /** Anime / game the theme is about */
  series?: string;
  /** Button and frame style, see [data-skin] in skins.css */
  shape?: string;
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
  gogh: { name: 'Gogh', url: 'https://github.com/Gogh-Co/Gogh' },
  daisyui: { name: 'daisyUI', url: 'https://github.com/saadeghi/daisyui' },
  css98: { name: '98.css', url: 'https://github.com/jdan/98.css' },
  cssxp: { name: 'XP.css', url: 'https://github.com/botoxparty/XP.css' },
  nes: { name: 'NES.css', url: 'https://github.com/nostalgic-css/NES.css' },
  official: { name: 'Bản chính thức' },
};

/** Signature under the logo */
export const mottoOf = (look: Look) => (look.shape || look.scene || look.effect ? look.series || look.name : undefined);
