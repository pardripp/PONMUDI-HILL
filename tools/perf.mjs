// Speed check: draw calls, triangles, textures and frame time at fixed places, for each graphics level.
//   node tools/perf.mjs --out /tmp/perf/before.json                       measure and save
//   node tools/perf.mjs --out /tmp/perf/after.json --base /tmp/perf/before.json    measure and compare
//   options: --levels low,medium,high  --phone low,medium,high,ultra  --veh ksrtc  --port 5180  --frames 3  --counts (no times: levels run side by side, much quicker)  --night (also one place after dark)
// Frame times come from software drawing, so only compare them with runs on the same machine with nothing else running.
import { execSync, spawnSync } from 'child_process'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const A = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''), v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) A[k] = true; else { A[k] = v; i++; } }
const list = (v, d) => (v === undefined ? d : v === true || v === 'none' ? [] : String(v).split(',')), port = Number(A.port) || 5180, FRAMES = A.counts ? 0 : Number(A.frames) || 3;
/** name: metres along the road */
const PLACES = { village: 790, tea: 1900, forest: 3300, mist: 5200, summit: 6900 };
const up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
const rows = [], runs = [...list(A.levels, ['low', 'medium', 'high']).map((q) => ['laptop', q]), ...list(A.phone, ['low', 'high']).map((q) => ['phone', q])];

async function measure([device, q]) {
  const c = await b.newContext(device === 'phone' ? { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 } : { viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }), p = await c.newPage(), errors = new Set();
  p.on('pageerror', (e) => errors.add(e.message)); p.on('console', (m) => m.type() === 'error' && errors.add(m.text().slice(0, 300)));
  const t0 = Date.now(); await p.goto(`http://localhost:${port}/?test=1&q=${q}&veh=${A.veh || 'ksrtc'}`); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 400000 }); const boot = Date.now() - t0;
  await p.evaluate(() => {
    document.getElementById('boot')?.remove(); const g = __game, r = g.ctx.renderer, gl = r.getContext(); g.ctx.bus.emit('cmd:start'); g.ctx.state.countdown = 0; g.setMode('ride'); r.info.autoReset = false;
    const px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits for the picture to be drawn
    let who = null; const top = (o) => { let n = o; while (n.parent && n.parent !== g.ctx.scene) n = n.parent; return n.name || (n.type === 'Group' ? 'vehicles' : o.name || n.type); }, direct = r.renderBufferDirect;
    r.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { const a = r.info.render.calls, t = r.info.render.triangles; direct.call(this, cam, sc, geo, mat, obj, grp); if (who) { const k = top(obj), w = who[k] ||= [0, 0]; w[0] += r.info.render.calls - a; w[1] += r.info.render.triangles - t; } };
    window.__perf = (s, frames) => {
      g.follow(); g.goto(s); g.advance(1.5); for (let i = 0; i < 1; i++) g.draw(1 / 30); finish();
      const ms = []; for (let i = 0; i < frames; i++) { const t = performance.now(); g.draw(1 / 60); finish(); ms.push(performance.now() - t); }
      who = {}; r.info.reset(); g.draw(0); const o = { calls: r.info.render.calls, tris: r.info.render.triangles, ms: frames ? +ms.sort((x, y) => x - y)[frames >> 1].toFixed(1) : 0, who }; who = null; return o;
    };
    window.__memory = () => { // rough size of every picture on the graphics chip
      const seen = new Set(); let bytes = 0; const add = (t) => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const d = t.source?.data, w = d?.width || t.image?.width || 0, h = d?.height || t.image?.height || 0; bytes += w * h * (d?.depth || 1) * 4 * (t.generateMipmaps ? 1.33 : 1); };
      g.ctx.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const k in m) add(m[k]); for (const k in m.uniforms || {}) add(m.uniforms[k]?.value); } });
      return { programs: r.info.programs.length, textures: r.info.memory.textures, geometries: r.info.memory.geometries, textureMB: +(bytes / 1048576).toFixed(0), heapMB: +((performance.memory?.usedJSHeapSize || 0) / 1048576).toFixed(0) };
    };
  });
  const places = {}; for (const k in PLACES) places[k] = await p.evaluate(([s, f]) => __perf(s, f), [PLACES[k], FRAMES]);
  if (A.night) { await p.evaluate(() => { __game.ctx.state.env.night = 1; __game.ctx.bus.emit('night', 1); }); places.night = await p.evaluate(([s, f]) => __perf(s, f), [PLACES.village, FRAMES]); }
  const row = { device, q, boot, ...(await p.evaluate(() => { globalThis.gc?.(); return __memory(); })), places, errors: [...errors] }; rows.push(row); await c.close();
  const say = []; say.push(`\n${device} ${q}: start ${(boot / 1000).toFixed(1)} s, ${row.programs} shaders, ${row.textures} textures (~${row.textureMB} MB), ${row.geometries} shapes, ${row.heapMB} MB memory${errors.size ? `, ERRORS: ${[...errors].join(' | ')}` : ''}`);
  for (const k in places) { const o = places[k], big = Object.entries(o.who).sort((x, y) => y[1][1] - x[1][1]).slice(0, 4).map(([n, v]) => `${n} ${(v[1] / 1000).toFixed(0)}k/${v[0]}`).join(', '); say.push(`  ${k.padEnd(8)} ${String(o.calls).padStart(4)} draws  ${(o.tris / 1000).toFixed(0).padStart(5)}k triangles  ${String(o.ms).padStart(7)} ms   ${big}`); }
  console.log(say.join('\n'));
}
if (A.counts) await Promise.all(runs.map(measure)); else for (const r of runs) await measure(r);
await b.close();
const root = new URL('..', import.meta.url).pathname, size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0), assetsMB = +(size(path.join(root, 'assets')) / 1048576).toFixed(1); console.log(`\nassets ${assetsMB} MB`);
if (A.out) { fs.mkdirSync(path.dirname(A.out), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify({ assetsMB, rows }, null, 1)); console.log('saved', A.out); }
if (A.base) {
  const B = JSON.parse(fs.readFileSync(A.base)), pc = (x, y) => `${x >= y ? '+' : ''}${Math.round((x / y - 1) * 100)}%`; console.log(`\nCompared with ${A.base} (assets ${B.assetsMB} -> ${assetsMB} MB)`);
  for (const r of rows) { const o = B.rows.find((x) => x.device === r.device && x.q === r.q); if (!o) continue; console.log(`${r.device} ${r.q}: textures ${o.textureMB} -> ${r.textureMB} MB, memory ${o.heapMB} -> ${r.heapMB} MB, shaders ${o.programs} -> ${r.programs}`); for (const k in r.places) { const x = r.places[k], y = o.places[k]; if (y) console.log(`  ${k.padEnd(8)} draws ${y.calls} -> ${x.calls} (${pc(x.calls, y.calls)})  triangles ${(y.tris / 1000).toFixed(0)}k -> ${(x.tris / 1000).toFixed(0)}k (${pc(x.tris, y.tris)})  ${x.ms && y.ms ? `time ${y.ms} -> ${x.ms} ms (${pc(x.ms, y.ms)})` : ''}`); } }
}
