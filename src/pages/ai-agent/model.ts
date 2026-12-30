// Where the character's file comes from. It isn't ours to publish and this repo is public, so it is never part of the site:
// it lives in a note of an admin, which the BE hands to every signed-in account, with a copy in this browser.
import { api, authFetch } from '../../services/api';
import { BRIDGE_URL } from './bridge';

const KEPT_KEY = `${BRIDGE_URL}/avatar`;
// The BE looks the note up by this title (shared-character.controller.ts)
const NOTE_TITLE = 'VDEV AI Agent: nhân vật 3D (đừng xoá)';
/** Base64 adds a third and the BE takes 10 MB of JSON */
const MAX_BYTES = 6 * 1024 * 1024;

const openStore = () => caches.open('vdev-avatar');
const keep = async (file: ArrayBuffer) => {
  try { await (await openStore()).put(KEPT_KEY, new Response(file)); } catch { /* private window or full disk: it downloads again next time */ }
};
const kept = async (): Promise<ArrayBuffer | null> => {
  try { return (await (await (await openStore()).match(KEPT_KEY))?.arrayBuffer()) ?? null; } catch { return null; }
};

const toBase64 = (file: ArrayBuffer) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([file]));
});
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

const modelNotes = async (): Promise<{ id: string }[]> =>
  (await api.get('/api/notes', { noCache: true })).filter((n: { title: string }) => n.title === NOTE_TITLE);

/** The one everybody sees; null when no admin has saved any */
const sharedModel = async (): Promise<ArrayBuffer | null> => {
  const res = await authFetch('/api/ai-agent/character');
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Không tải được nhân vật');
  const file = await res.arrayBuffer();
  await keep(file);
  return file;
};

/** This browser's copy, else the shared one, else the account's own; null when there is none */
export const loadModel = async (): Promise<ArrayBuffer | null> => {
  const local = await kept();
  if (local) {
    // A replaced character shows on the next visit; an unchanged one only costs a 304
    sharedModel().catch(() => {});
    return local;
  }
  const shared = await sharedModel();
  if (shared) return shared;
  for (const { id } of await modelNotes()) {
    const content = (await api.get(`/api/notes/${id}`, { noCache: true })).noteBlocks?.[0]?.content;
    if (!content) continue;
    const file = fromBase64(content);
    await keep(file);
    return file;
  }
  return null;
};

/** From the bridge; also refreshes this browser's copy */
export const downloadModel = async () => {
  const res = await fetch(`${BRIDGE_URL}/avatar`);
  if (!res.ok) throw new Error('Không tải được nhân vật');
  const file = await res.arrayBuffer();
  await keep(file);
  return file;
};

/** Saves a picked .glb to the account, so everyone signed in sees the character */
export const saveModel = async (picked: File) => {
  if (picked.size > MAX_BYTES) throw new Error('File tối đa 6 MB.');
  const file = await picked.arrayBuffer();
  if (new TextDecoder().decode(file.slice(0, 4)) !== 'glTF') throw new Error('Chỉ nhận file .glb.');
  const old = await modelNotes();
  const note = await api.post('/api/notes', { title: NOTE_TITLE });
  await api.post(`/api/notes/${note.id}/blocks`, { type: 'TEXT', content: await toBase64(file), orderIndex: 0 });
  // Only once the new one is complete
  for (const { id } of old) await api.delete(`/api/notes/${id}`);
  await keep(file);
  return file;
};
