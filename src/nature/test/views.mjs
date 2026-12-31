// Prints camera positions that look at the named places, for tools/shot.mjs --look.
//   node --import ./src/nature/test/three-hook.mjs src/nature/test/views.mjs "pin 4:9:2" "chaya:8:2:0.5"      name:distance:height[:turn[:nth]]
import fs from 'node:fs'; import { loadTerrain } from '../../core/terrain.js'; import { plan } from '../plan.js'; import { loadTrees } from '../plants.js';
const dir = new URL('../../../assets/nature/', import.meta.url), read = async (f) => { const b = fs.readFileSync(new URL(f, dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const terrain = await loadTerrain(), W = await plan(terrain, await loadTrees(read)); const out = [];
for (const a of process.argv.slice(2)) { const [name, d, h, turn = 0, nth = 0] = a.split(':'), l = W.sites.log.filter((q) => q[0] === name && q[3])[+nth]; if (!l) { console.error('no', name); continue; } const p = l[3], y = p.yaw + +turn, x = p.x + Math.sin(y) * +d, z = p.z + Math.cos(y) * +d; out.push([{ x, y: Math.max(p.floor, terrain.height(x, z)) + +h, z }, { x: p.x, y: p.floor + +h * 0.75, z: p.z }, 55]); }
console.log(JSON.stringify(out));
