// Paints the foliage and building surfaces and packs them as grids (4 columns of 512 px).   node src/nature/bake/textures.mjs
// Colour and alpha are separate opaque images, so the colour under transparent pixels survives and leaf edges never get a pale halo.
import { execFileSync } from 'child_process'; import fs from 'fs'; import { open, savePng } from './server.mjs'; import { FOLIAGE } from '../layers.js';
const here = new URL('./', import.meta.url).pathname, tmp = '/tmp/nature-bake', bark = (process.env.EZTREE || here + '../../../node_modules/@dgreenheck/ez-tree/') + 'src/lib/assets/bark/';
fs.mkdirSync(tmp, { recursive: true });
const { page, close } = await open(); const photo = new Set(['bark', 'barkpale', 'barkpine', 'rock']);
for (const n of FOLIAGE) if (!photo.has(n)) { savePng(await page.evaluate(async (n) => { const m = await import('/v2/src/nature/bake/paint-leaves.js'), b = await m.paintLayer(n, 512).convertToBlob(); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }, n), `${tmp}/${n}.png`); console.log('painted', n); }
await close(); execFileSync('python3', [here + 'surfaces.py', tmp], { stdio: 'inherit' }); execFileSync('python3', [here + 'pack.py', tmp, bark, new URL('../../../assets/nature/', import.meta.url).pathname, FOLIAGE.join(',')], { stdio: 'inherit' });
