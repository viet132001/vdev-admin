// Colours come from each theme's official repository (Catppuccin, Dracula, Nord...).
export interface Palette {
  id: string;
  name: string;
  dark: boolean;
  app: string;
  card: string;
  sidebar: string;
  hover: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  link: string;
  green: string;
  yellow: string;
  red: string;
  purple: string;
}

type Row = [id: string, name: string, colors: string];

// Order: app card sidebar hover border text muted accent link green yellow red purple
const DARK: Row[] = [
  ['catppuccin-mocha', 'Catppuccin Mocha', '11111b 1e1e2e 181825 313244 45475a cdd6f4 a6adc8 cba6f7 89b4fa a6e3a1 f9e2af f38ba8 cba6f7'],
  ['catppuccin-macchiato', 'Catppuccin Macchiato', '181926 24273a 1e2030 363a4f 494d64 cad3f5 a5adcb c6a0f6 8aadf4 a6da95 eed49f ed8796 c6a0f6'],
  ['tokyo-night', 'Tokyo Night', '13131a 1a1b26 16161e 202330 363b54 a9b1d6 787c99 7aa2f7 7dcfff 73daca e0af68 f7768e bb9af7'],
  ['dracula', 'Dracula', '21222c 282a36 21222c 44475a 44475a f8f8f2 6272a4 bd93f9 8be9fd 50fa7b f1fa8c ff5555 ff79c6'],
  ['one-dark', 'One Dark Pro', '1d1f23 282c34 21252b 2c313a 3e4452 abb2bf abb2bf 61afef 61afef 8cc265 d18f52 e05561 c162de'],
  ['nord', 'Nord', '2e3440 3b4252 2e3440 434c5e 4c566a eceff4 d8dee9 88c0d0 81a1c1 a3be8c ebcb8b bf616a b48ead'],
  ['gruvbox-dark', 'Gruvbox tối', '1d2021 282828 32302f 3c3836 504945 ebdbb2 a89984 fe8019 83a598 b8bb26 fabd2f fb4934 d3869b'],
  ['rose-pine', 'Rosé Pine', '191724 1f1d2e 26233a 26233a 393552 e0def4 908caa ebbcba 9ccfd8 9ccfd8 f6c177 eb6f92 c4a7e7'],
  ['rose-pine-moon', 'Rosé Pine Moon', '232136 2a273f 232136 393552 393552 e0def4 908caa ea9a97 9ccfd8 9ccfd8 f6c177 eb6f92 c4a7e7'],
  ['kanagawa', 'Kanagawa', '16161d 1f1f28 181820 2a2a37 363646 dcd7ba 727169 7e9cd8 7e9cd8 98bb6c e6c384 e46876 957fb8'],
  ['everforest-dark', 'Everforest tối', '232a2e 2d353b 343f44 3d484d 475258 d3c6aa 9da9a0 a7c080 7fbbb3 a7c080 dbbc7f e67e80 d699b6'],
  ['solarized-dark', 'Solarized tối', '002b36 073642 002b36 073642 586e75 eee8d5 93a1a1 268bd2 268bd2 859900 b58900 dc322f 6c71c4'],
  ['night-owl', 'Night Owl', '011627 0b253a 011627 234d70 234d70 d6deeb 89a4bb 82aaff 82aaff 22da6e c5e478 ef5350 c792ea'],
];

const LIGHT: Row[] = [
  ['catppuccin-latte', 'Catppuccin Latte', 'e6e9ef eff1f5 e6e9ef dce0e8 ccd0da 4c4f69 6c6f85 8839ef 1e66f5 40a02b df8e1d d20f39 8839ef'],
  ['rose-pine-dawn', 'Rosé Pine Dawn', 'faf4ed fffaf3 f2e9e1 f2e9e1 dfdad9 464261 797593 907aa9 286983 286983 ea9d34 b4637a 907aa9'],
  ['solarized-light', 'Solarized sáng', 'eee8d5 fdf6e3 eee8d5 eee8d5 d9d2c0 073642 586e75 268bd2 268bd2 859900 b58900 dc322f 6c71c4'],
  ['gruvbox-light', 'Gruvbox sáng', 'f2e5bc fbf1c7 f2e5bc ebdbb2 d5c4a1 3c3836 7c6f64 af3a03 076678 79740e b57614 9d0006 8f3f71'],
  ['everforest-light', 'Everforest sáng', 'f2efdf fffbef f8f5e4 edeada e8e5d5 5c6a72 829181 8da101 3a94c5 8da101 dfa000 f85552 df69ba'],
  ['tokyo-light', 'Tokyo Night sáng', 'd6d8df e6e7ed d6d8df e1e2e8 c1c2c7 343b59 707280 2959aa 2959aa 33635c 8f5e15 8c4351 7b43ba'],
  ['kanagawa-lotus', 'Kanagawa Lotus', 'e5ddb0 f2ecbc e5ddb0 dcd5ac d5cea3 545464 716e61 4d699b 4d699b 6f894e 836f4a c84053 624c83'],
];

export const toPalette = (dark: boolean) => ([id, name, colors]: Row): Palette => {
  const [app, card, sidebar, hover, border, text, muted, accent, link, green, yellow, red, purple] = colors.split(' ').map((c) => `#${c}`);
  return { id, name, dark, app, card, sidebar, hover, border, text, muted, accent, link, green, yellow, red, purple };
};

export const PALETTES: Palette[] = [...DARK.map(toPalette(true)), ...LIGHT.map(toPalette(false))];

/** Quick accent colours, usable with every palette. */
export const ACCENTS: { name: string; color: string }[] = [
  { name: 'Đỏ', color: '#ef4444' },
  { name: 'Cam', color: '#f97316' },
  { name: 'Vàng', color: '#eab308' },
  { name: 'Xanh lá', color: '#22c55e' },
  { name: 'Ngọc', color: '#14b8a6' },
  { name: 'Xanh trời', color: '#0ea5e9' },
  { name: 'Xanh dương', color: '#3b82f6' },
  { name: 'Chàm', color: '#6366f1' },
  { name: 'Tím', color: '#a855f7' },
  { name: 'Hồng', color: '#ec4899' },
];

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: string, b: string, t: number) => {
  const y = rgb(b);
  return `#${rgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const readableOn = (bg: string) => (contrast('#ffffff', bg) >= contrast('#0b0b0f', bg) ? '#ffffff' : '#0b0b0f');

/** CSS variables for a palette. Many themes have dim text, so colours are pushed towards white / black until readable.
    `onPicture`: page text lies on a picture and needs more headroom. */
export const paletteVars = (p: Palette, accent = p.accent, onPicture = false): Record<string, string> => {
  const backgrounds = [p.app, p.card, p.sidebar, p.hover];
  const legible = (color: string, min: number) => {
    let out = color;
    for (let t = 0.05; t <= 1 && backgrounds.some((bg) => contrast(out, bg) < min); t += 0.05) {
      out = mix(color, p.dark ? '#ffffff' : '#000000', t);
    }
    return out;
  };
  const main = legible(accent, 4.5);
  const purple = legible(p.purple, 4.5);
  const warning = legible(p.yellow, 4.5);
  const danger = legible(p.red, 4.5);
  return {
    '--primary': main,
    '--primary-hover': mix(main, p.text, 0.2),
    '--primary-light': p.hover,
    '--primary-fg': readableOn(main),
    '--accent': main,
    '--accent-fg': readableOn(main),
    '--link': legible(p.link, 4.5),
    '--success': legible(p.green, 4.5),
    '--warning': warning,
    '--danger': danger,
    '--merged': purple,
    '--lv-error': danger,
    '--lv-warn': warning,
    '--lv-bar': mix(p.border, p.text, 0.15),
    '--bg-app': p.app,
    '--bg-card': p.card,
    '--bg-sidebar': p.sidebar,
    '--bg-subtle': mix(p.card, p.sidebar, 0.5),
    '--bg-hover': p.hover,
    '--text-main': legible(p.text, onPicture ? 9 : 7),
    '--text-muted': legible(p.muted, onPicture ? 7 : 4.5),
    '--border-color': p.border,
    '--border-strong': mix(p.border, p.text, 0.2),
  };
};
