import type { Container, ISourceOptions } from '@tsparticles/engine';

export type Effect = 'snow' | 'stars' | 'fireflies' | 'embers';

const OPTIONS: Record<Effect, (accent: string) => ISourceOptions['particles']> = {
  snow: () => ({
    number: { value: 70 },
    paint: { fill: { color: { value: '#ffffff' }, enable: true } },
    opacity: { value: { min: 0.25, max: 0.7 } },
    size: { value: { min: 1, max: 4 } },
    move: { enable: true, direction: 'bottom', outModes: 'out', speed: { min: 0.4, max: 1.4 } },
  }),
  stars: (accent) => ({
    number: { value: 70 },
    paint: { fill: { color: { value: ['#ffffff', accent] }, enable: true } },
    opacity: { value: { min: 0.1, max: 0.8 }, animation: { enable: true, speed: 0.5 } },
    size: { value: { min: 0.6, max: 2 } },
    move: { enable: true, direction: 'none', outModes: 'out', speed: 0.12 },
  }),
  fireflies: (accent) => ({
    number: { value: 26 },
    paint: { fill: { color: { value: ['#ffe9a8', accent] }, enable: true } },
    opacity: { value: { min: 0, max: 0.8 }, animation: { enable: true, speed: 0.7 } },
    size: { value: { min: 1, max: 3 } },
    move: { enable: true, direction: 'none', random: true, outModes: 'out', speed: 0.5 },
  }),
  embers: (accent) => ({
    number: { value: 36 },
    paint: { fill: { color: { value: ['#ff9b3d', '#ff5b2e', accent] }, enable: true } },
    opacity: { value: { min: 0.1, max: 0.8 }, animation: { enable: true, speed: 1 } },
    size: { value: { min: 0.8, max: 2.6 } },
    move: { enable: true, direction: 'top', random: true, outModes: 'out', speed: { min: 0.4, max: 1.3 } },
  }),
};

const loadEngine = async () => {
  const [{ tsParticles }, { loadBasic }] = await Promise.all([import('@tsparticles/engine'), import('@tsparticles/basic')]);
  await loadBasic(tsParticles);
  return tsParticles;
};
let engine: ReturnType<typeof loadEngine> | undefined;

/** Loads tsParticles on first use, so people without an effect never download it */
export const startEffect = async (element: HTMLElement, effect: Effect, accent: string): Promise<Container | undefined> => {
  engine ??= loadEngine();
  return (await engine).load({
    id: `vdev-effect-${effect}`,
    element,
    // Background decoration: 30 fps is enough and keeps laptops quiet
    options: { fullScreen: { enable: false }, fpsLimit: 30, detectRetina: false, pauseOnBlur: true, particles: OPTIONS[effect](accent) },
  });
};
