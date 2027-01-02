// Two ways to draw a small thing: the full one, and a plain one for Low. Both are kept in the same mesh, sorted as
// [plain | always | full], so Low draws the front part, the other levels the back part, and no draw is added.

/** plain may be null: Low then leaves the detail out */
export function either(K, plain, full) { const l = K.lean ||= []; for (const [f, kind] of [[plain, 0], [full, 2]]) if (f) { const a = K.i.length; f(); if (K.i.length > a) l.push([a, K.i.length, kind]); } return K; }
export const extra = (K, full) => either(K, null, full);

/** Sort the finished meshes ('place' for each kit, 'near' for the kit's own close-up part) and follow the graphics level */
export function leanPlaces(sites, group, ctx) {
  const mine = [], todo = { place: [], near: [] }; for (const k of sites.cells.values()) { if (k.count) { todo.place.push(k); if (k.near?.count) todo.near.push(k.near); } }
  for (const name in todo) group.children.filter((m) => m.name === name).forEach((m, j) => {
    const k = todo[name][j], ix = m.geometry.index; if (!k?.lean?.length || ix.count !== k.i.length) return; const kind = new Uint8Array(k.i.length).fill(1); for (const [a, b, q] of k.lean) for (let i = a; i < b; i++) if (kind[i] === 1) kind[i] = q; // the innermost choice was noted first
    const out = new ix.array.constructor(ix.count), from = [0, 0, 0]; let n = 0; for (const q of [0, 1, 2]) { from[q] = n; for (let i = 0; i < k.i.length; i++) if (kind[i] === q) out[n++] = k.i[i]; } ix.array.set(out); ix.needsUpdate = true; mine.push([m.geometry, from, n]);
  });
  const set = (q) => { const low = q?.name === 'low'; for (const [g, from, n] of mine) low ? g.setDrawRange(0, from[2]) : g.setDrawRange(from[1], n - from[1]); }; set(ctx.quality); ctx.bus?.on('quality', set);
}
