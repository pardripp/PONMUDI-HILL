// Scripted screenshots: node tools/lab.mjs steps.mjs outDir [veh] [WxH] [q] [touch]
// steps.mjs: export default async ({ page, ev, snap }) => { await ev(`g.goto(700)`); await snap('name'); }
import { execSync, spawnSync } from 'child_process'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', 'timeout', '560', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const [, , file, out, veh = 'ksrtc', size = '1280x720', q = 'high', touch] = process.argv, [W, H] = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const up = () => new Promise((r) => http.get('http://localhost:5180/index.html', (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=5180 nohup node ${new URL('../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: W, height: H }, hasTouch: !!touch, isMobile: !!touch }), err = new Map(), E = (s) => err.set(s, (err.get(s) || 0) + 1);
page.on('pageerror', (e) => E('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|ReadPixels|KHR_parallel/.test(t))) E(`${m.type()}: ${t.slice(0, 500)}`); }); page.on('response', (r) => { if (r.status() >= 400) E(`${r.status()} ${r.url()}`); });
await page.goto(`http://localhost:5180/?test=1&q=${q}&veh=${veh}`); await page.waitForFunction(() => window.__game?.ready, null, { timeout: 240000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); window.g = window.__game;
  // camera relative to the player: back(-)/ahead(+), left(+)/right(-), up; look height, fov
  window.cam = (f, l, u, ty = 1, fov = 45) => { const p = g.ctx.state.player, h = p.heading, S = Math.sin(h), C = Math.cos(h); g.look({ x: p.x + S * f + C * l, y: p.y + u, z: p.z + C * f - S * l }, { x: p.x, y: p.y + ty, z: p.z }, fov); };
  window.ride = () => { g.ctx.bus.emit('cmd:start'); g.ctx.state.countdown = 0; g.setMode('ride'); }; window.hud = (on) => { document.querySelector('#ui').style.display = on ? '' : 'none'; }; });
const ev = (js) => page.evaluate(`(async()=>{${js}})()`), files = [];
const snap = async (n, draws = 2) => { await page.evaluate((d) => { for (let i = 0; i < d; i++) g.draw(1 / 30); }, draws); const f = path.join(out, n + '.png'); await page.screenshot({ path: f, timeout: 120000 }); files.push(f); };
try { await (await import(pathToFileURL(path.resolve(file)))).default({ page, ev, snap }); } catch (e) { console.log('STEP ERROR', e.message.slice(0, 500)); }
console.log(err.size ? 'ERRORS:\n' + [...err].map(([k, n]) => `x${n} ${k}`).join('\n') : 'no errors'); await b.close();
if (files.length > 1) { const c = files.length <= 4 ? 2 : 3; execSync(`montage ${files.join(' ')} -tile ${c}x -geometry ${Math.round(1650 / c)}x+3+3 ${out}/sheet.jpg`); }
