import { toPalette, type Palette } from './palettes';
import anime from './art/anime.svg';
import wibu from './art/wibu.svg';
import doomsday from './art/doomsday.svg';
import manga from './art/manga.svg';
import mecha from './art/mecha.svg';
import pixel from './art/pixel.svg';

/** A full look: colours here, shapes and pictures in skins.css under [data-skin]. All artwork is our own. */
export interface Skin extends Palette { scene: string }

const skin = (dark: boolean, id: string, name: string, colors: string, scene: string): Skin => ({ ...toPalette(dark)([id, name, colors]), scene });

// Text colours sit well above the 4.5 contrast minimum: page text can lie directly on the picture
export const SKINS: Skin[] = [
  skin(false, 'anime', 'Anime', 'fdeff4 fffafc fdf3f7 fbe3ec f1c3d4 3a2030 6b4458 c2255c 3b5bdb 2b7a4b 8a5600 c92a2a 7b3fb5', anime),
  skin(true, 'wibu', 'Wibu', '0f0822 1a1033 150c2b 2a1a4f 43307a f8f1ff cdbdec ff6fbe 6fdcff 5df2b0 ffd966 ff7d92 b794ff', wibu),
  skin(true, 'doomsday', 'Doomsday', '120d0a 1d1612 17110e 2e221b 4d392c f7ecde d2bda8 ff8a1f ffb454 a9cc4a ffce3a ff6a4d d9a873', doomsday),
  skin(false, 'manga', 'Manga', 'f6f6f3 ffffff f7f7f4 e9e9e4 b9b9b2 0a0a0a 404040 c70325 1d3fbb 1b6e38 7a4f00 c70325 6a2bb5', manga),
  skin(true, 'mecha', 'Mecha', '070d18 0e1726 0b1320 1a2940 27405f eaf3ff b4c8e0 35d0ff 7fc0ff 4fe3a1 ffd24a ff7070 b09aff', mecha),
  skin(true, 'pixel', 'Pixel', '161a3a 20264f 1b2044 303a73 4b57a0 f8f8ff c8cef4 ffd23f 8cdcff 78e682 ffc061 ff8585 cbaaff', pixel),
];
