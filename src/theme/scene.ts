// Background picture. The user's own image stays in this browser and is never uploaded.
const KEY = 'vdev_scene';
const DB_NAME = 'vdev_theme';
const STORE = 'images';
const MAX_SIDE = 2560;
const MAX_BYTES = 20 * 1024 * 1024;

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** theme: picture of the chosen look · own: uploaded image · none: plain colour */
export interface Scene { source: 'theme' | 'own' | 'none'; show: number }

export const DEFAULT_SCENE: Scene = { source: 'theme', show: 30 };

/** Past this, page text gets lost in the picture */
export const MAX_SHOW = 60;

export const readScene = (): Scene => {
  try {
    const { source, show } = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      source: ['theme', 'own', 'none'].includes(source) ? source : DEFAULT_SCENE.source,
      show: Number.isFinite(show) ? Math.min(MAX_SHOW, Math.max(10, show)) : DEFAULT_SCENE.show,
    };
  } catch { return DEFAULT_SCENE; }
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

export const loadOwnImage = () => store<Blob | undefined>('readonly', (s) => s.get('own')).catch(() => undefined);

/** Shrinks the picture before storing it: a phone photo would otherwise slow every page down */
export const saveOwnImage = async (file: File): Promise<Blob> => {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WebP');
  if (file.size > MAX_BYTES) throw new Error('Ảnh tối đa 20 MB');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Không đọc được ảnh này'); });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('Không xử lý được ảnh này');
  await store('readwrite', (s) => s.put(blob, 'own')).catch(() => { throw new Error('Trình duyệt không cho lưu ảnh'); });
  return blob;
};
