// Vanta.js and this three.js version ship without types
declare module 'three';
declare module 'vanta' {
  export type VantaOptions = Record<string, unknown> & { el: HTMLElement; THREE: unknown };
  export interface VantaEffect { destroy: () => void }
}
declare module 'vanta/dist/*' {
  import type { VantaEffect, VantaOptions } from 'vanta';
  const start: ((options: VantaOptions) => VantaEffect) | { default: (options: VantaOptions) => VantaEffect };
  export default start;
}
declare module 'three/examples/jsm/*';
