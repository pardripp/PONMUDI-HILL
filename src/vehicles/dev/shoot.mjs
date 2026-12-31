// Dev tool: node src/vehicles/dev/shoot.mjs out.png 'js using V' [WxH]   (several pairs allowed: out js out js ...)
// Waits its turn on the shared screenshot lock like tools/shot.mjs.
import { spawnSync, execSync } from 'child_process'; import http from 'http'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', 'timeout', '400', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'), port = 5180;
const up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../../../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const args = process.argv.slice(2), size = /^\d+x\d+$/.test(args.at(-1)) ? args.pop() : '1280x720', [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: h } }), errs = new Set();
p.on('pageerror', (e) => errs.add('PAGEERROR ' + e.stack?.slice(0, 600))); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|ReadPixels/.test(t))) errs.add(t.slice(0, 500)); else if (/^\[test/.test(t)) console.log(t); });
await p.goto(`http://localhost:${port}/src/vehicles/dev/view.html`); try { await p.waitForFunction(() => window.V?.ready, null, { timeout: 90000 }); } catch { console.log('not ready'); }
for (let i = 0; i + 1 < args.length; i += 2) { try { const r = await p.evaluate(`(async()=>{${args[i + 1]}})()`); if (r !== undefined) console.log(JSON.stringify(r)); await p.screenshot({ path: args[i], timeout: 120000 }); console.log('saved', args[i]); } catch (e) { console.log('ERR', e.message.slice(0, 500)); } }
for (const e of errs) console.log(e); await b.close();
