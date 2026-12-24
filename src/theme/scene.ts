// Background picture. The user's own file stays in this browser and is never uploaded.
const KEY = 'vdev_scene';
const DB_NAME = 'vdev_theme';
const STORE = 'images';
const MAX_SIDE = 2560;
const MB = 1024 * 1024;

const PICTURES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEOS = ['video/mp4', 'video/webm'];
export const OWN_TYPES = [...PICTURES, ...VIDEOS];

/** theme: background of the chosen look · pic: a bundled picture (id) · fx: a moving background (id) · own: the user's file · none: plain colour */
export interface Scene { source: 'theme' | 'pic' | 'fx' | 'own' | 'none'; id?: string; show: number; motion: boolean }

/** `still` stands in for a moving file while motion is off */
export interface OwnMedia { file: Blob; still?: Blob }

/** Past this, page text gets lost in the picture */
export const MAX_SHOW = 50;

export const readScene = (): Scene => {
  const fallback: Scene = { source: 'theme', show: 30, motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const { source, id, show, motion } = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      source: ['theme', 'pic', 'fx', 'own', 'none'].includes(source) ? source : fallback.source,
      id: typeof id === 'string' ? id : undefined,
      show: Number.isFinite(show) ? Math.min(MAX_SHOW, Math.max(10, show)) : fallback.show,
      motion: typeof motion === 'boolean' ? motion : fallback.motion,
    };
  } catch { return fallback; }
};

export const storeScene = (scene: Scene) => {
  try { localStorage.setItem(KEY, JSON.stringify(scene)); } catch { /* ignore */ }
};

const store = async <T,>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
};

export const loadOwnMedia = () => store<OwnMedia | undefined>('readonly', (s) => s.get('own'))
  .then((m) => (m?.file ? m : undefined)).catch(() => undefined);

const isAnimated = async (file: File) => {
  if (file.type !== 'image/webp') return file.type === 'image/gif';
  // Animated WebP carries an ANIM chunk right after the file header
  return new TextDecoder('latin1').decode(await file.slice(0, 64).arrayBuffer()).includes('ANIM');
};

/** One frame, shrunk: a phone photo would otherwise slow every page down */
const toStill = async (file: File) => {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Không đọc được ảnh này'); });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('Không xử lý được ảnh này');
  return blob;
};

const checkVideo = (file: File) => new Promise<void>((resolve, reject) => {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  const done = (ok: boolean) => {
    URL.revokeObjectURL(url);
    if (ok) resolve(); else reject(new Error('Trình duyệt không phát được video này'));
  };
  video.onloadeddata = () => done(video.videoWidth > 0);
  video.onerror = () => done(false);
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
});

export const saveOwnMedia = async (file: File): Promise<OwnMedia> => {
  if (!OWN_TYPES.includes(file.type)) throw new Error('Chỉ nhận JPG, PNG, WebP, GIF, MP4 hoặc WebM');
  const video = VIDEOS.includes(file.type);
  const max = video ? 60 : 20;
  if (file.size > max * MB) throw new Error(`${video ? 'Video' : 'Ảnh'} tối đa ${max} MB`);
  let media: OwnMedia;
  if (video) {
    await checkVideo(file);
    media = { file };
  } else {
    const still = await toStill(file);
    media = (await isAnimated(file)) ? { file, still } : { file: still };
  }
  await store('readwrite', (s) => s.put(media, 'own')).catch(() => { throw new Error('Trình duyệt không cho lưu file này'); });
  return media;
};
