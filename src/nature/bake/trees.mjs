// Grows the trees with ez-tree (MIT), keeps only the skeleton and leaf positions, and meshes them at two levels of detail.
//   node src/nature/bake/trees.mjs   ->  assets/nature/trees.bin + trees.json
import fs from 'fs'; import { open } from './server.mjs';
const out = new URL('../../../assets/nature/', import.meta.url).pathname, { page, close } = await open();
const r = await page.evaluate(async () => { const { growAll } = await import('/v2/src/nature/bake/grow.js'); return growAll(); });
fs.writeFileSync(out + 'trees.bin', Buffer.from(r.bin, 'base64')); fs.writeFileSync(out + 'trees.json', JSON.stringify(r.meta));
for (const m of r.meta.models) console.log(m.name.padEnd(10), 'h', m.height.toFixed(1), 'r', m.radius.toFixed(1), m.lods.map((l) => `${l.verts}v ${l.tris}t`).join(' | '), 'cards', m.cards);
await close();
