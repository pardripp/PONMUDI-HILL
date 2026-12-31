// Coachwork: a wall wrapped around a rounded-rectangle floor plan. Rows go up, stations go around.
// Buses, cabins, car bodies and greenhouses are all shells; openings are simply cells without paint.
import { smooth, tube, slab, roundRect } from './parts.js';

/**
 * Stations around the plan, starting at the front centre and going towards the left (+x) side.
 * front/back: fractions 0..1 of the straight half width; left/right: z positions; corner: segments per corner.
 */
export function stations({ front = [0], back = [0], left = [], right = left, corner = 4 }) {
  const o = [], arc = (sx, sz, flip) => { for (let k = 0; k <= corner; k++) o.push({ k: 'c', sx, sz, a: (flip ? 1 - k / corner : k / corner) * Math.PI / 2 }); }, up = (l) => [...new Set(l)].sort((a, b) => a - b), dn = (l) => up(l).reverse();
  for (const u of up(front)) o.push({ k: 'f', u }); arc(1, 1, false); for (const z of dn(left)) o.push({ k: 'l', z }); arc(1, -1, true); for (const u of dn(back)) o.push({ k: 'b', u }); for (const u of up(back)) if (u) o.push({ k: 'b', u: -u }); arc(-1, -1, false); for (const z of up(right)) o.push({ k: 'r', z }); arc(-1, 1, true); for (const u of dn(front)) if (u) o.push({ k: 'f', u: -u });
  return o;
}

/** Point of a station on a row. Row: { x: half width, f: front z, b: back z, r: corner radius, y: number | (x, z) => y, bow: front curve, bowB: back curve }. */
export function at(row, st, base) {
  const r = Math.min(row.r, row.x), xi = row.x - r, f = row.f, b = row.b; let x, z;
  if (st.k === 'f') { x = st.u * xi; z = f; } else if (st.k === 'b') { x = st.u * xi; z = b; } else if (st.k === 'c') { x = st.sx * (xi + Math.sin(st.a) * r); z = st.sz > 0 ? f - r + Math.cos(st.a) * r : b + r - Math.cos(st.a) * r; } else { const t = (st.z - base.b) / (base.f - base.b); z = b + t * (f - b); z = Math.min(f - r, Math.max(b + r, z)); x = st.k === 'l' ? row.x : -row.x; }
  const q = 1 - (x / row.x) ** 2; if (row.bow && z >= f - r - 1e-6) z += row.bow * q; if (row.bowB && z <= b + r + 1e-6) z -= row.bowB * q;
  return [x, typeof row.y === 'function' ? row.y(x, z) : row.y, z];
}

/** Build the wall. tag(rowIndex, face 'f'|'b'|'l'|'r'|'c', x, z) names the paint of each cell. */
export function shell(rows, sts, tag, { base = rows[0], crease = 30 } = {}) {
  const S = sts.length, o = { p: [], i: [], g: [] }, B = sts.map((s) => at({ ...base, y: 0, bow: 0, bowB: 0 }, s, base));
  for (const r of rows) for (const s of sts) o.p.push(...at(r, s, base));
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < S; j++) {
    const j1 = (j + 1) % S, a = k * S + j, b = k * S + j1, dx = Math.abs(B[j1][0] - B[j][0]), dz = Math.abs(B[j1][2] - B[j][2]), x = (B[j][0] + B[j1][0]) / 2, z = (B[j][2] + B[j1][2]) / 2;
    const face = dz < 1e-4 ? (z > (base.f + base.b) / 2 ? 'f' : 'b') : dx < 1e-4 ? (x > 0 ? 'l' : 'r') : 'c', g = tag(k, face, x, z);
    o.i.push(a, b, b + S, a, b + S, a + S); o.g.push(g, g);
  }
  return smooth(o, crease);
}

/** Lower edge that rises over the wheels: arches [[z, y, radius], ...]. */
export const archEdge = (low, arches) => (x, z) => { let y = typeof low === 'function' ? low(z) : low; for (const [az, ay, R] of arches) { const d = z - az; if (Math.abs(d) < R) y = Math.max(y, ay + Math.sqrt(R * R - d * d)); } return y; };
/** z positions that follow the arches smoothly. */
export const archStations = (arches, seg = 12) => arches.flatMap(([z, , R]) => Array.from({ length: seg + 1 }, (_, k) => z + R * 0.9999 * Math.cos(k / seg * Math.PI)));

/** Wheel well (dark half drum, open below) and its lip on the outside. side: +1 left, -1 right. */
export function wheelWell(m, side, z, y, R, xOut, xIn, { seg = 12, lip = '#1c1d1e', lipR = 0.014, low = y - 0.1 } = {}) {
  const pts = [[z + R, low]]; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI; pts.push([z + R * Math.cos(a), y + R * Math.sin(a)]); } pts.push([z - R, low]);
  const o = { p: [], i: [] }, n = pts.length; for (const x of [xOut * side, xIn * side]) for (const [pz, py] of pts) o.p.push(x, py, pz);
  for (let k = 0; k < n - 1; k++) { const q = [k, k + 1, k + 1 + n, k, k + 1 + n, k + n]; if (side > 0) q.reverse(); o.i.push(...q); }
  const c = o.p.length / 3; o.p.push(xIn * side, y, z); for (let k = 0; k < n - 1; k++) side > 0 ? o.i.push(c, n + k + 1, n + k) : o.i.push(c, n + k, n + k + 1); // inner wall
  m.ink('#1d1c1b', 'matt').add(smooth(o, 50));
  if (lipR) m.ink(lip, 'rubber').add(tube(pts.map(([pz, py]) => [xOut * side, py, pz]), lipR, { rad: 5, caps: false }));
}

/** Window frame in the side plane, centred on (z, y); hole has round corners, the outer edge is square. */
export const sideFrame = (w, h, depth, border = 0.03, r = 0.06, seg = 3) => slab([[-w / 2 - border / 2, -h / 2 - border / 2], [w / 2 + border / 2, -h / 2 - border / 2], [w / 2 + border / 2, h / 2 + border / 2], [-w / 2 - border / 2, h / 2 + border / 2]], depth, { holes: [roundRect(w - border, h - border, r, seg)] });
