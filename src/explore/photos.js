// The photo shelf: pictures the player has taken, kept on this device in IndexedDB (too big for the saved progress).
const NAME = 'ponmudi_photos', STORE = 'photos'; export const ROOM = 80, CLIPS = 6; // pictures, and clips, which are much bigger
let db = null, mem = null; // mem: used when the browser blocks storage, so photo mode still works until the page closes
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function open() {
  return db ||= new Promise((ok, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); }).catch((e) => { console.warn('[photos] kept for this visit only', e?.message); mem = new Map(); return null; });
}
const store = async (mode) => { const d = await open(); return d && d.transaction(STORE, mode).objectStore(STORE); };
export async function all() { const s = await store('readonly'), l = s ? await ask(s.getAll()) : [...mem.values()]; return l.sort((a, b) => b.at - a.at); }
/** Returns false when the shelf is full or the device has no room. Nothing old is ever thrown away. */
export async function keep(p) {
  const full = (list) => list.filter((q) => !!q.clip === !!p.clip).length >= (p.clip ? CLIPS : ROOM);
  try { const had = await all(); if (full(had)) return false; const s = await store('readwrite'); if (!s) { mem.set(p.id, p); return true; } await ask(s.put(p)); return true; } catch (e) { console.warn('[photos]', e?.message); return false; }
}
export async function drop(id) { const s = await store('readwrite'); if (s) await ask(s.delete(id)); else mem.delete(id); }
