// Launch check: what the game does in each frame after it starts, so a stutter can be traced to its cause.
//   node tools/launch.mjs --out /tmp/launch/a.json [--base old.json] [--levels low,medium,high] [--port 5180] [--ride 25] [--auto]
// The graphics chip's own drawing is left out (draw calls do nothing), so the times are the work the game and the driver do:
// building shaders, sending pictures and shapes, and running the game. --auto plays with the automatic graphics level.
import { execSync, spawnSync } from 'child_process'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const A = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''), v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) A[k] = true; else { A[k] = v; i++; } }
const port = Number(A.port) || 5180, ride = Number(A.ride) || 25, up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

function spy() { // runs in the page before the game
  const G = WebGL2RenderingContext.prototype, S = window.__spy = { frames: [], marks: {}, long: [], now: null }, zero = () => ({ programs: 0, shaderMs: 0, texMB: 0, texMs: 0, bufMB: 0, targets: 0, draws: 0, at: [] }); let c = zero(); S.c = () => c;
  const timed = (n, key, f) => { const o = G[n]; G[n] = function (...a) { const t = performance.now(), r = o.apply(this, a), d = performance.now() - t; if (key) c[key] += d; f?.(a, d); return r; }; };
  const size = (a) => { const d = a.at(-1), e = a.at(-2), v = ArrayBuffer.isView(d) ? d : ArrayBuffer.isView(e) ? e : null, q = v ? null : d; return v ? v.byteLength : q?.width ? q.width * q.height * 4 : 0; };
  timed('linkProgram', 'shaderMs', () => c.programs++); for (const n of ['compileShader', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getActiveUniform', 'getUniformLocation']) timed(n, 'shaderMs');
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D']) timed(n, 'texMs', (a) => { c.texMB += size(a) / 1048576; }); timed('generateMipmap', 'texMs');
  for (const n of ['texStorage2D', 'texStorage3D', 'renderbufferStorage', 'renderbufferStorageMultisample']) timed(n, null, () => c.targets++);
  for (const n of ['bufferData', 'bufferSubData']) { const o = G[n]; G[n] = function (...a) { c.bufMB += (typeof a[1] === 'number' && n === 'bufferData' ? a[1] : a[4] ? a[4] * (a[2].BYTES_PER_ELEMENT || 1) : ArrayBuffer.isView(a[2] ?? a[1]) ? (a[2] ?? a[1]).byteLength : a[1]?.byteLength || 0) / 1048576; return o.apply(this, a); }; }
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) G[n] = function () { c.draws++; };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) S.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => raf.call(window, (t) => { if (!window.__game?.ready) return f(t); S.load ||= c; S.at ||= performance.now(); c = zero(); const a = performance.now(); f(t); const d = performance.now() - a; if (c.draws || d > 4) S.frames.push({ t: Math.round(a), ms: +d.toFixed(1), mode: __game.ctx.state.mode, q: __game.ctx.quality.name, s: Math.round(__game.ctx.state.player?.s || 0), ...c, shaderMs: +c.shaderMs.toFixed(1), texMs: +c.texMs.toFixed(1), texMB: +c.texMB.toFixed(2), bufMB: +c.bufMB.toFixed(2) }); });
}
const pct = (l, p) => { const s = [...l].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const runs = A.auto ? ['auto'] : String(A.levels || 'low,medium,high').split(','), rows = [];
for (const q of runs) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), p = await c.newPage(), errors = new Set(); p.on('pageerror', (e) => errors.add(e.message)); p.on('console', (m) => m.type() === 'error' && errors.add(m.text().slice(0, 300))); await p.addInitScript(spy);
  await p.goto(`http://localhost:${port}/?veh=${A.veh || 'ksrtc'}${q === 'auto' ? '' : `&q=${q}`}`); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 240000 }); const boot = await p.evaluate(() => { __spy.load ||= { ...__spy.c() }; return { ms: Math.round(__spy.at || performance.now()), stall: __spy.long.reduce((n, e) => n + Math.max(0, e[1] - 50), 0), worst: Math.max(0, ...__spy.long.map((e) => e[1])), load: __spy.load, phases: window.__game.boot || null }; });
  await p.waitForTimeout(4000); await p.evaluate(() => { __spy.start = performance.now(); __game.ctx.bus.emit('cmd:demo'); }); await p.waitForTimeout(ride * 1000);
  const S = await p.evaluate(() => ({ frames: __spy.frames, start: __spy.start })), menu = S.frames.filter((f) => f.t < S.start), drive = S.frames.filter((f) => f.t >= S.start), sum = (l, k) => +l.reduce((n, f) => n + f[k], 0).toFixed(1);
  const part = (l) => ({ frames: l.length, mid: pct(l.map((f) => f.ms), 0.5), p99: pct(l.map((f) => f.ms), 0.99), worst: pct(l.map((f) => f.ms), 1), over16: l.filter((f) => f.ms > 16.7).length, over50: l.filter((f) => f.ms > 50).length, programs: sum(l, 'programs'), texMB: sum(l, 'texMB'), bufMB: sum(l, 'bufMB'), targets: sum(l, 'targets') });
  const row = { q, boot, menu: part(menu), drive: part(drive), worst: [...S.frames].sort((x, y) => y.ms - x.ms).slice(0, 14), errors: [...errors] }; rows.push(row); await c.close();
  console.log(`\n${q}: ready after ${(boot.ms / 1000).toFixed(1)} s, longest freeze while loading ${boot.worst} ms, ${boot.load.programs} shaders, ${boot.load.texMB.toFixed(0)} MB pictures sent${errors.size ? ` ERRORS ${[...errors].join(' | ')}` : ''}`); if (boot.phases) console.log('  phases', JSON.stringify(boot.phases));
  for (const k of ['menu', 'drive']) { const o = row[k]; console.log(`  ${k.padEnd(5)} ${o.frames} frames, middle ${o.mid} ms, 99% under ${o.p99}, worst ${o.worst}, over 16.7 ms: ${o.over16}, over 50 ms: ${o.over50}, new shaders ${o.programs}, pictures ${o.texMB} MB, shapes ${o.bufMB} MB, targets made ${o.targets}`); }
  for (const f of row.worst) console.log(`    ${((f.t - S.start) / 1000).toFixed(1).padStart(6)} s ${f.mode.padEnd(5)} ${f.q.padEnd(6)} ${String(f.ms).padStart(7)} ms  shaders ${f.programs} (${f.shaderMs} ms)  pictures ${f.texMB} MB (${f.texMs} ms)  shapes ${f.bufMB} MB  targets ${f.targets}`);
}
await b.close(); if (A.out) { fs.mkdirSync(path.dirname(A.out), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify(rows, null, 1)); }
if (A.base) for (const r of rows) { const o = JSON.parse(fs.readFileSync(A.base)).find((x) => x.q === r.q); if (o) console.log(`${r.q}: ready ${o.boot.ms} -> ${r.boot.ms} ms, longest freeze ${o.boot.worst} -> ${r.boot.worst}; ` + ['menu', 'drive'].map((k) => `${k} 99% ${o[k].p99} -> ${r[k].p99} ms, worst ${o[k].worst} -> ${r[k].worst}, over 50 ms ${o[k].over50} -> ${r[k].over50}, shaders ${o[k].programs} -> ${r[k].programs}`).join('; ')); }
