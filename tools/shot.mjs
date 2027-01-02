// Screenshot + test tool. One browser at a time (locked), software rendering, so it is slow: batch your shots.
//   node tools/shot.mjs --out /tmp/a --s 100,1650,3000            chase-cam shots at distances
//   options: --use world,vehicles  --veh bullet  --q high  --size 960x540  --mode ride|menu|demo|paused|finished
//            --look '[{"s":1700,"off":20,"up":8},{"s":1730,"up":1}]'  (free camera; repeatable via JSON array of pairs)
//            --advance 2 (seconds simulated before each shot)  --draws 3 (frames drawn before each shot; feeds particles/wind)
//            --date 2027-09-12 (pretend it is that day: festivals, monsoon)
//            --eval 'js returning JSON' (runs at the end, `g` = window.__game)   --pre 'js' (runs before shots)   --sheet (also make a contact sheet)
import { execSync, spawnSync } from 'child_process'; import fs from 'fs'; import http from 'http'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', 'timeout', '400', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const require = createRequire(import.meta.url), { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const A = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''), v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) A[k] = true; else { A[k] = v; i++; } }
const [W, H] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/shot', port = Number(A.port) || 5180; fs.mkdirSync(out, { recursive: true });
const up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: !!A.touch, isMobile: !!A.touch }); const err = new Map(); const E = (s) => err.set(s, (err.get(s) || 0) + 1);
p.on('pageerror', (e) => E('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|ReadPixels|KHR_parallel/.test(t))) E(`${m.type()}: ${t.slice(0, 700)}`); else if (/^\[boot|^\[test/.test(t)) console.log(t); });
p.on('response', (r) => { if (r.status() >= 400) E(`${r.status()} ${r.url()}`); });
const q = new URLSearchParams({ test: 1, q: A.q || 'high' }); if (A.use) q.set('use', A.use); if (A.veh) q.set('veh', A.veh); if (A.date) q.set('date', A.date);
await p.goto(`http://localhost:${port}/?${q}`); try { await p.waitForFunction(() => window.__game?.ready || (/Could not/.test(document.getElementById('bootText')?.textContent) && (() => { throw new Error('boot'); })()), null, { timeout: 240000 }); } catch { console.log('NOT READY', await p.textContent('#bootText')); console.log([...err.keys()].join('\n')); await b.close(); process.exit(1); }
const files = []; const snap = async (n) => { const f = `${out}/${n}.png`; await p.evaluate(({ d }) => { for (let i = 0; i < d; i++) __game.draw(1 / 30); }, { d: Number(A.draws) || 2 }); await p.screenshot({ path: f, timeout: 120000 }); files.push(f); console.log('saved', f); };
await p.evaluate(() => { document.getElementById('boot')?.remove(); });
try {
  const mode = A.mode || 'ride'; await p.evaluate((m) => { const g = __game; if (m !== 'menu') { g.ctx.bus.emit('cmd:start'); g.ctx.state.countdown = 0; g.setMode('ride'); if (m !== 'ride') g.setMode(m); } }, mode);
  if (A.pre) console.log('pre:', JSON.stringify(await p.evaluate(`(async()=>{const g=window.__game;${A.pre}})()`)));
  if (A.s) for (const s of String(A.s).split(',')) { await p.evaluate(({ s, a }) => { __game.follow(); __game.goto(s); __game.advance(a); }, { s: +s, a: Number(A.advance ?? 1.5) }); await snap(`s${s}`); }
  if (A.look) { let L = JSON.parse(A.look); if (!Array.isArray(L[0])) L = [L]; for (let i = 0; i < L.length; i++) { await p.evaluate(([a, c, f]) => __game.look(a, c, f), L[i]); await snap(`look${i}`); } }
  if (!A.s && !A.look && !A.noshot) { await p.evaluate((a) => __game.advance(a), Number(A.advance ?? 0.5)); await snap(mode); }
  if (A.eval) console.log('eval:', JSON.stringify(await p.evaluate(`(async()=>{const g=window.__game;${A.eval}})()`)));
  console.log('info:', JSON.stringify(await p.evaluate(() => { const r = __game.ctx.renderer; r.info.autoReset = false; r.info.reset(); __game.draw(0); const o = { calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length }; r.info.autoReset = true; return o; })));
} catch (e) { console.log('TOOL ERROR', e.message.slice(0, 600)); }
console.log(err.size ? 'ERRORS:\n' + [...err].map(([k, n]) => `x${n} ${k}`).join('\n') : 'no errors'); await b.close();
if (A.sheet && files.length > 1) { const c = Math.ceil(Math.sqrt(files.length)); execSync(`montage ${files.join(' ')} -tile ${c}x -geometry ${Math.min(800, Math.round(1600 / c))}x+4+4 ${out}/sheet.jpg`); console.log('sheet', out + '/sheet.jpg'); }
