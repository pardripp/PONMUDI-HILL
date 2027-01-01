// The whole online service on this computer, for trying the game without a real one: node online/dev/service.mjs
// Serves the game at http://localhost:5210/ with the real setup.sql on a throwaway Postgres. "Sign in with Google" signs in
// straight away as the person named in ?as=, or a new one. Needs Postgres 15+ and Playwright's copy of ws.
import http from 'http'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module'; import { openDb } from './db.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', woff2: 'font/woff2' };

export async function startService({ port = 5210, life = 3600 } = {}) {
  const db = await openDb(), secret = crypto.randomBytes(16).toString('hex'), codes = new Map(), fresh = new Map(), log = [], lines = new Set(), down = { on: false }, count = { said: 0 }; let who = null;
  const sign = (t) => crypto.createHmac('sha256', secret).update(t).digest('base64url'), jwt = (sub) => { const t = `${b64({ alg: 'HS256' })}.${b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + life })}`; return `${t}.${sign(t)}`; };
  const check = (t) => { const [a, b, c] = String(t || '').split('.'); if (!c || sign(`${a}.${b}`) !== c) return null; const p = JSON.parse(Buffer.from(b, 'base64url')); return p.exp * 1000 > Date.now() ? p.sub : null; };
  const session = (id) => { const r = crypto.randomUUID(); fresh.set(r, id); return { access_token: jwt(id), refresh_token: r, expires_in: life, token_type: 'bearer' }; };
  const server = http.createServer(async (q, r) => {
    const u = new URL(q.url, `http://localhost:${port}`), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json', ...cors }); r.end(o === undefined ? '' : JSON.stringify(o)); };
    if (q.method === 'OPTIONS') return json(204); if (/^\/(auth|rest)\//.test(u.pathname)) { if (down.on) return q.socket.destroy(); log.push(u.pathname); }
    let body = {}; if (q.method === 'POST') { const a = []; for await (const d of q) a.push(d); try { body = JSON.parse(Buffer.concat(a) || '{}'); } catch { return json(400, { message: 'json' }); } if (q.headers.apikey !== 'dev-key') return json(401, { message: 'no apikey' }); }
    try {
      if (u.pathname === '/auth/v1/authorize') { const code = crypto.randomUUID(); codes.set(code, { id: await db.user(`${who || crypto.randomUUID()}@example.com`), hash: u.searchParams.get('code_challenge') }); r.writeHead(302, { Location: `${u.searchParams.get('redirect_to')}?code=${code}` }); return r.end(); }
      if (u.pathname === '/auth/v1/token') {
        if (u.searchParams.get('grant_type') === 'pkce') { const c = codes.get(body.auth_code); codes.delete(body.auth_code); if (!c || crypto.createHash('sha256').update(body.code_verifier).digest('base64url') !== c.hash) return json(400, { error_code: 'bad_code_verifier' }); return json(200, session(c.id)); }
        const id = fresh.get(body.refresh_token); fresh.delete(body.refresh_token); return id ? json(200, session(id)) : json(400, { error_code: 'refresh_token_not_found' });
      }
      if (u.pathname === '/auth/v1/logout') return json(204);
      const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname); if (fn) { const a = q.headers.authorization?.slice(7), id = a ? check(a) : null; if (a && !id) return json(401, { message: 'JWT expired' }); try { return json(200, await db.call(id, fn[1], body)); } catch (e) { return json(400, { message: e.message }); } }
    } catch (e) { return json(500, { message: e.message }); }
    if (u.pathname === '/src/online/service.json') return json(200, { url: `http://localhost:${port}`, key: 'dev-key' });
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(ROOT + path.sep)) return json(403); fs.readFile(f, (e, d) => { if (e) return json(404); r.writeHead(200, { 'Content-Type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); });
  });
  // The race channel, with the same membership rule as the policies in setup.sql
  const need = createRequire(import.meta.url), { wsServer } = need(path.join(path.dirname(createRequire(fs.realpathSync(need.resolve(process.env.PLAYWRIGHT || 'playwright'))).resolve('playwright-core/package.json')), 'lib/utilsBundle.js')), wss = new wsServer({ noServer: true });
  server.on('upgrade', (q, s, h) => { if (down.on || !q.url.startsWith('/realtime/v1/websocket?apikey=dev-key')) return s.destroy(); wss.handleUpgrade(q, s, h, (ws) => { lines.add(ws); ws.rooms = new Map(); ws.on('close', () => lines.delete(ws)); ws.on('message', async (m) => {
    const [jr, ref, topic, event, p] = JSON.parse(m), reply = (status) => ws.send(JSON.stringify([jr, ref, topic, 'phx_reply', { status, response: {} }])); if (event === 'heartbeat') return reply('ok');
    if (event === 'phx_join') { const id = check(p.access_token), t = topic.slice(9), ok = id && p.config.private && (await db.as(id, `select public.pm_in_race('${t.replace(/[^\w:]/g, '')}')`)) === 't'; if (ok) ws.rooms.set(topic, true); return reply(ok ? 'ok' : 'error'); }
    if (event === 'broadcast' && ws.rooms.has(topic)) { count.said++; for (const o of lines) if (o !== ws && o.rooms.has(topic)) o.send(JSON.stringify([null, null, topic, 'broadcast', p])); }
  }); }); });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { url: `http://localhost:${port}/`, db, log, down, count, as(n) { who = n; }, cut() { for (const l of lines) l.terminate(); }, async close() { for (const l of lines) l.terminate(); server.closeAllConnections(); server.close(); await db.close(); } };
}
if (process.argv[1] === import.meta.filename) { const s = await startService(); console.log(`Ponmudi with a stand-in online service: ${s.url}  (Ctrl+C to stop)`); process.on('SIGINT', () => s.close().then(() => process.exit())); }
