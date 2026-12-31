// node simplify.mjs in.bin out.bin targets.json : quadric simplification that keeps texture seams (picks existing vertices only)
import fs from 'fs'; import { MeshoptSimplifier as M } from 'meshoptimizer'; await M.ready;
const [,, inp, out] = process.argv, J = JSON.parse(fs.readFileSync(inp + '.json')), b = fs.readFileSync(inp), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), n = J.n, P = new Float32Array(ab, 0, n * 3), A = new Float32Array(ab, n * 12, n * J.na), res = [];
let o = n * 12 + n * J.na * 4; const groups = J.groups.map((g) => { const T = new Uint32Array(ab, o, g.t * 3); o += g.t * 12; return T; });
const bufs = []; J.groups.forEach((g, i) => { const r = []; for (const t of g.targets) { let I = groups[i]; if (t < g.t) { const lock = new Uint8Array(n); [I] = M.simplifyWithAttributes(groups[i], P, 3, A, J.na, J.weights, lock, t * 3, g.err ?? 1, g.flags || []); if (I.length > t * 3 * 1.25 && g.sloppy) [I] = M.simplifySloppy(groups[i], P, 3, null, t * 3, 1); } r.push(I.length / 3); bufs.push(Buffer.from(I.buffer, I.byteOffset, I.byteLength)); } res.push(r); });
fs.writeFileSync(out, Buffer.concat(bufs)); fs.writeFileSync(out + '.json', JSON.stringify(res));
