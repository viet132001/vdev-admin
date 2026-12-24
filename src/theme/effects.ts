import type { VantaEffect, VantaOptions } from 'vanta';

export type Effect = 'waves' | 'fog' | 'birds' | 'net' | 'clouds' | 'halo' | 'cells' | 'globe';
/** Colours the background is painted with */
export interface Tones { background: string; accent: string; second: string }

const num = (hex: string) => parseInt(hex.slice(1), 16);
const mix = (a: string, b: string, t: number) => [16, 8, 0].reduce((out, bit) => {
  const [x, y] = [a, b].map((c) => (num(c) >> bit) & 255);
  return out | (Math.round(x + (y - x) * t) << bit);
}, 0);

type Start = (options: VantaOptions) => VantaEffect;
type Load = () => Promise<{ default: Start | { default: Start } }>;
interface Kind { name: string; load: Load; options: (t: Tones) => Record<string, unknown> }

/** Vanta.js backgrounds in the theme's own colours. Each file is downloaded only when it is used. */
export const EFFECTS: Record<Effect, Kind> = {
  waves: { name: 'Sóng', load: () => import('vanta/dist/vanta.waves.min'), options: (t) => ({ color: mix(t.background, t.accent, 0.45), shininess: 40, waveHeight: 14, waveSpeed: 0.5, zoom: 0.85 }) },
  fog: { name: 'Sương', load: () => import('vanta/dist/vanta.fog.min'), options: (t) => ({ baseColor: num(t.background), lowlightColor: mix(t.background, t.second, 0.45), midtoneColor: mix(t.background, t.accent, 0.6), highlightColor: num(t.accent), blurFactor: 0.6, speed: 0.7, zoom: 0.7 }) },
  birds: { name: 'Đàn chim', load: () => import('vanta/dist/vanta.birds.min'), options: (t) => ({ backgroundColor: num(t.background), color1: num(t.accent), color2: num(t.second), birdSize: 1.3, quantity: 3, speedLimit: 3, separation: 50 }) },
  net: { name: 'Mạng lưới', load: () => import('vanta/dist/vanta.net.min'), options: (t) => ({ backgroundColor: num(t.background), color: num(t.accent), points: 9, maxDistance: 22, spacing: 18 }) },
  clouds: { name: 'Mây', load: () => import('vanta/dist/vanta.clouds.min'), options: (t) => ({ backgroundColor: num(t.background), skyColor: mix(t.background, t.accent, 0.55), cloudColor: mix(t.background, '#ffffff', 0.7), cloudShadowColor: mix(t.background, t.second, 0.5), sunColor: num(t.accent), sunGlareColor: num(t.accent), sunlightColor: num(t.second), speed: 0.6 }) },
  halo: { name: 'Hào quang', load: () => import('vanta/dist/vanta.halo.min'), options: (t) => ({ backgroundColor: num(t.background), baseColor: mix(t.background, t.accent, 0.7), amplitudeFactor: 1.2, size: 1.4 }) },
  cells: { name: 'Tế bào', load: () => import('vanta/dist/vanta.cells.min'), options: (t) => ({ color1: mix(t.background, t.accent, 0.25), color2: num(t.accent), size: 2, speed: 0.8 }) },
  globe: { name: 'Địa cầu', load: () => import('vanta/dist/vanta.globe.min'), options: (t) => ({ backgroundColor: num(t.background), color: num(t.accent), color2: num(t.second), size: 1.1 }) },
};
export const isEffect = (id?: string): id is Effect => !!id && Object.hasOwn(EFFECTS, id);

/** Starts a background in `el`. three.js comes along only here, so people without one never download it. */
export const startEffect = async (el: HTMLElement, effect: Effect, tones: Tones): Promise<VantaEffect> => {
  const { load, options } = EFFECTS[effect];
  const [THREE, vanta] = await Promise.all([import('three'), load()]);
  // These files are UMD: the bundler may wrap the function in one more `default`
  const start = typeof vanta.default === 'function' ? vanta.default : vanta.default.default;
  // Half resolution: it is a soft background, and the graphics card has far less to draw
  return start({ el, THREE, mouseControls: false, touchControls: false, gyroControls: false, minHeight: 200, minWidth: 200, scale: 2, scaleMobile: 3, ...options(tones) });
};
