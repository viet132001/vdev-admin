/** Bundled pictures. Every one comes from an open-source repository; licences are in public/third-party.txt. */
export interface ScenePicture { id: string; name: string; repo: string; thumb: string; image: string; video?: string; loop?: boolean }

const urls = (files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.\w+$/g, ''), url as string]));
const images = urls(import.meta.glob('./media/scenes/*.webp', { eager: true, query: '?url', import: 'default' }));
const thumbs = urls(import.meta.glob('./media/thumbs/*.webp', { eager: true, query: '?url', import: 'default' }));
const videos = urls(import.meta.glob('./media/video/*.mp4', { eager: true, query: '?url', import: 'default' }));
export const BADGES = urls(import.meta.glob('./media/badges/*.webp', { eager: true, query: '?url', import: 'default' }));

// id, name, repository, "loop" when the video repeats seamlessly (the others play once and stop on the picture)
const ROWS: [string, string, string, string?][] = [
  ['neko-moon', 'Neko Moon', 'Deoxizn/omarchy-nyarch-theme', 'loop'],
  ['neko-rooftop', 'Neko Rooftop', 'Deoxizn/omarchy-nyarch-theme'],
  ['neko-sakura', 'Neko Sakura', 'Deoxizn/omarchy-nyarch-theme'],
  ['neko-rain', 'Neon Rain', 'Deoxizn/omarchy-nyarch-theme'],
  ['hanami-lanterns', 'Hanami Lanterns', 'toddvasquez/omarchy-cherry-blossom-night-theme'],
  ['shrine-town', 'Shrine Town', 'toddvasquez/omarchy-cherry-blossom-night-theme'],
  ['hanami-path', 'Hanami Path', 'toddvasquez/omarchy-cherry-blossom-day-theme'],
  ['hillside-picnic', 'Hillside Picnic', 'toddvasquez/omarchy-cherry-blossom-day-theme'],
  ['station-street', 'Station Street 90s', 'toddvasquez/omarchy-cherry-blossom-day-theme'],
  ['forgotten-forest', 'The Forgotten Forest', 'abdulhafeef/omarchy-tsukiyo-theme'],
  ['silent-samurai', 'The Silent Samurai', 'abdulhafeef/omarchy-tsukiyo-theme'],
  ['neo-midnight', 'Neo Midnight', 'abdulhafeef/omarchy-tsukiyo-theme'],
  ['lunar-arcana', 'Lunar Arcana', 'abdulhafeef/omarchy-tsukiyo-theme'],
  ['sakura-bridge', 'Sakura Bridge', 'AsemHub/omarchy-clawmarchy-theme'],
  ['underwater-shrine', 'Underwater Shrine', 'AsemHub/omarchy-clawmarchy-theme'],
  ['lantern-festival', 'Lantern Festival', 'AsemHub/omarchy-clawmarchy-theme'],
  ['cloud-town', 'Cloud Town', 'erikrjohansson/omarchy-cumulus-theme'],
  ['cottage', 'Cottage', 'erikrjohansson/omarchy-cumulus-theme'],
  ['airship', 'Airship', 'erikrjohansson/omarchy-cumulus-theme'],
  ['lighthouse', 'Lighthouse', 'erikrjohansson/omarchy-cumulus-theme'],
  ['outpost-forest', 'Outpost Forest', 'simoz/omarchy-outpost-theme'],
  ['outpost-hills', 'Outpost Hills', 'simoz/omarchy-outpost-theme'],
  ['outpost-steppe', 'Outpost Steppe Night', 'simoz/omarchy-outpost-theme'],
  ['outpost-tundra', 'Outpost Tundra Dawn', 'simoz/omarchy-outpost-theme'],
  ['outpost-ruins', 'Overgrown Ruins Night', 'simoz/omarchy-outpost-theme'],
  ['outpost-volcanic', 'Volcanic Night', 'simoz/omarchy-outpost-theme'],
  ['outpost-water-city', 'Water City Night', 'simoz/omarchy-outpost-theme'],
  ['autumn-fuji', 'Autumn Fuji', 'fsrodrig/omarchy-japan-autumn-theme'],
  ['autumn-samurai', 'Autumn Samurai', 'fsrodrig/omarchy-japan-autumn-theme'],
  ['jade-mountain', 'Jade Mountain', 'dhh/omarchy-jade-horse-theme'],
  ['ink-horse', 'Ink Horse', 'dhh/omarchy-jade-horse-theme'],
  ['arcade-den', 'Arcade Den', 'jocahdj/omarchy-arcade-dusk-theme', 'loop'],
  ['amber-terminal', 'Amber Terminal', 'jocahdj/omarchy-arcade-dusk-theme'],
  ['robot-workshop', 'Robot Workshop', 'jocahdj/omarchy-arcade-dusk-theme'],
  ['synchro-array', 'Synchro Array', '0xQuan93/omarchy-sync-01-theme'],
  ['terminal-gate', 'Terminal Gate', '0xQuan93/omarchy-sync-01-theme'],
  ['horse-acropolis', 'Horse and Acropolis', 'janooh37-hue/omarchy-bellerophon-theme'],
  ['cliff-rider', 'Cliff Rider', 'janooh37-hue/omarchy-bellerophon-theme'],
  ['lantern-waste', 'Lantern Waste', 'bjarneo/omarchy-narnia-theme'],
  ['eastern-sea', 'The Eastern Sea', 'bjarneo/omarchy-narnia-theme'],
  ['thermal-plain', 'Thermal Plain', 'leaflessbranch/omarchy-abyssal-cartographer-theme'],
  ['green-street', 'Green Street', 'BVisagie/omarchy-matrix-theme'],
  ['carrier', 'Carrier', 'bjarneo/omarchy-hakr-theme'],
  ['ghost', 'Ghost', 'bjarneo/omarchy-hakr-theme'],
  ['uplink', 'Uplink', 'bjarneo/omarchy-hakr-theme'],
  ['daemon', 'Daemon', 'bjarneo/omarchy-hakr-theme'],
  ['toxic-ruin', 'Toxic Ruin', 'StaleUser0101/omarchy-toxic-undead-theme'],
  ['zombie-bus-stop', 'Zombie Bus Stop', 'nico-m-dev/omarchy-zomarchy-theme'],
  ['seven-candles', 'Seven Candles', 'OldJobobo/omarchy-the-last-inch-theme', 'loop'],
  ['the-pit', 'The Pit', 'OldJobobo/omarchy-the-last-inch-theme', 'loop'],
  ['road-of-ashes', 'Road of Ashes', 'DankCoder8360/omarchy-violet-oni-theme'],
  ['wasteland', 'Wasteland', 'ventu/omarchy-wasteland-theme'],
  ['snow-village', 'Snow Village', 'moderncanvas/omarchy-tannenbaum-theme', 'loop'],
  ['geometric-tree', 'Geometric Tree', 'moderncanvas/omarchy-tannenbaum-theme', 'loop'],
];

export const SCENES: ScenePicture[] = ROWS.map(([id, name, repo, loop]) => ({ id, name, repo, thumb: thumbs[id], image: images[id], video: videos[id], loop: !!loop }));
