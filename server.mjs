// Local server: node server.mjs  ->  http://localhost:5200/
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = Number(process.env.PORT) || 5200;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', bin: 'application/octet-stream', glb: 'model/gltf-binary', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', woff2: 'font/woff2' };
http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end(); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || p.split('/').some((x) => x.startsWith('.'))) { r.writeHead(403); return r.end('Forbidden'); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('Not found'); } r.writeHead(200, { 'Content-Type': T[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Close the other game window and try again.` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`Ponmudi is running at http://localhost:${PORT}/  (keep this window open, Ctrl+C to stop)`));
