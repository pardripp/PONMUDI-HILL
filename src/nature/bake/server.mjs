// Tiny static server + headless page used by the bake scripts. Maps /v2/ to the game folder and /ez/ to the ez-tree package.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const ROOT = new URL('../../../', import.meta.url).pathname, EZ = process.env.EZTREE || new URL('../../../node_modules/@dgreenheck/ez-tree/', import.meta.url).pathname;
const T = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', bin: 'application/octet-stream', json: 'application/json' };
const page = `<!doctype html><meta charset=utf-8><body style="margin:0"><script type=importmap>{"imports":{"three":"/v2/vendor/three.module.js","three/addons/":"/v2/vendor/addons/"}}</script>`;
export async function open(size = { width: 1024, height: 1024 }) {
  const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(page); } const f = p.startsWith('/v2/') ? ROOT + p.slice(4) : p.startsWith('/ez/') ? EZ + p.slice(4) : p.startsWith('/tmp/') ? p : ''; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f).slice(1)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: size }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message, e.stack)); p.on('console', (m) => { if (!/GPU stall/.test(m.text())) console.log('[page]', m.text().slice(0, 1500)); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  return { page: p, close: async () => { await b.close(); srv.close(); } };
}
/** data:URL -> file */
export const savePng = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
