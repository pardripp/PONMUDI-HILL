// Listens to the sound desk without speakers: drives every vehicle through a scripted 14 s in an OfflineAudioContext and
// checks for silence, NaN, clipping, clicks and loop seams.   node src/audio/dev/test.mjs [--out /tmp/snd]  (also writes wav files)
import { spawnSync, execSync } from 'child_process'; import http from 'http'; import fs from 'fs'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', 'timeout', '400', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'), i = process.argv.indexOf('--out'), out = i < 0 ? '/tmp/snd' : process.argv[i + 1], port = 5180; fs.mkdirSync(out, { recursive: true });
const up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../../../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }
const b = await chromium.launch(), p = await b.newPage(); p.on('console', (m) => console.log('  page:', m.text())); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<title>t</title>' })); await p.goto(`http://localhost:${port}/blank.html`);
const res = await p.evaluate(async () => {
  const { createBank } = await import('/src/audio/bank.js'), { createMixer } = await import('/src/audio/mixer.js'); const t0 = performance.now(), R = 48000, report = { bank: {}, runs: {} }, waves = {};
  const probe = new OfflineAudioContext(1, 128, R), bank = await createBank(probe); report.bankMs = Math.round(performance.now() - t0);
  // Loop seams: the jump across the seam must be no bigger than ordinary sample-to-sample movement
  const seam = (name, l) => { const d = l.buffer.getChannelData(0), sr = l.buffer.sampleRate, a = Math.round(l.start * sr), e = Math.round(l.end * sr); let m = 0, bad = 0, s = 0, pk = 0; for (let i = a + 1; i < e; i++) { m = Math.max(m, Math.abs(d[i] - d[i - 1])); if (!Number.isFinite(d[i])) bad++; s += d[i] ** 2; pk = Math.max(pk, Math.abs(d[i])); } const j = Math.abs(d[e] !== undefined && l.start ? d[e] - d[a] : d[a] - d[e - 1]); report.bank[name] = { sec: +(l.end - l.start).toFixed(2), rms: +Math.sqrt(s / (e - a)).toFixed(3), peak: +pk.toFixed(2), seam: +(j / m).toFixed(2), bad }; };
  for (const k in bank.loops) seam(k, bank.loops[k]); for (const k in bank.engines) bank.engines[k].forEach((l, i) => seam(`${k}${i}`, l)); for (const k in bank.rec) if (bank.rec[k].end) seam(k, bank.rec[k]);
  for (const kind of ['ksrtc', 'bullet', 'splendor', 'kaadan', 'places']) {
    const ac = new OfflineAudioContext(2, R * 14, R), mix = createMixer(ac, bank), veh = kind === 'places' ? 'splendor' : kind; mix.volume(1, false);
    const car = { active: true, kind: 'lorry', x: 2, y: 0, z: 120, speed: 11, horn: false }, car2 = { active: true, kind: 'auto', x: -2, y: 0, z: -60, speed: 9, horn: false };
    const s = { dt: 1 / 60, level: 1, inside: false, wet: 0, rain: 0, echoPoint: 0, bird: ['thrush', 'barbet', 'bulbul', 'koel', 'sunbird'], traffic: [car, car2], zones: { insects: 0, birds: 0, wind: 0.1, river: 0 }, ear: { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, player: { kind: veh, rpm: 0.15, throttle: 0, brake: 0, speed: 0, slip: 0, surface: 'road', gear: 1, bump: 0, horn: false, airborne: false } }, P = s.player;
    const step = (t) => { // the script: idle, pull through the gears, horn, truck passes, skid, dirt, hit, brake to a stop, pause, resume
      if (kind === 'places') { P.throttle = 0; s.zones.birds = 1; s.zones.insects = t < 5 ? 1 : 0; s.zones.river = t > 4 && t < 9 ? 1 : 0; s.zones.wind = t > 8 ? 1 : 0.1; s.rain = t > 11 ? 1 : 0; s.wet = s.rain; s.traffic = []; }
      else { P.throttle = t > 2 && t < 7 ? 1 : t > 9 && t < 10 ? 0.5 : 0; P.brake = t > 10 && t < 12 ? 1 : 0; P.speed = t < 2 ? 0 : t < 7 ? (t - 2) * 4 : t < 10 ? 20 : Math.max(0, 20 - (t - 10) * 11); P.gear = Math.min(4, 1 + Math.floor(P.speed / 5)); P.rpm = t < 2 ? 0.15 : 0.25 + 0.7 * ((P.speed % 5) / 5);
        P.horn = (t > 5 && t < 5.9) || (t > 6.1 && t < 6.3); P.slip = t > 7.5 && t < 8.3 ? 0.95 : 0; P.surface = t > 8.5 && t < 9.5 ? 'dirt' : 'road'; P.bump = Math.sin(t * 40) * 7; car.z = 120 - (t - 1) * 26; car.horn = t > 4 && t < 4.6; car2.z = -60 + t * 8; if (Math.abs(t - 9.8) < 0.005) mix.hit({ power: 1, kind: 'barrier', pan: 0.4 }); if (Math.abs(t - 0.2) < 0.005) mix.bell(2); mix.setPaused(t > 12.6 && t < 13.2); }
      mix.update(s); };
    step(0); const q = 128 / R; for (let f = 1; f < 14 * 60; f++) { const at = Math.round(f / 60 / q) * q; ac.suspend(at).then(() => { step(f / 60); ac.resume(); }); }
    const o = await ac.startRendering(), L = o.getChannelData(0), Rr = o.getChannelData(1); let bad = 0, pk = 0, clip = 0; const jumps = []; const rms = [];
    for (let i = 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(Rr[i])); if (!Number.isFinite(v)) bad++; pk = Math.max(pk, v); if (v >= 0.985) clip++; }
    // clicks: second difference far above its neighbourhood (the bell strike at 0.2 s is meant to be sharp)
    const W = 480; for (let i = W; i < L.length - W; i += W) { let m = 0, e = 0, at = 0; for (let j = i - W; j < i + W; j++) { const d = Math.abs(L[j + 1] - 2 * L[j] + L[j - 1] || 0); e += d; if (d > m) { m = d; at = j; } } e /= 2 * W; if (m > 0.08 && m > e * 22 && !(at / R > 0.19 && at / R < 0.42 && kind !== "places")) jumps.push([+(at / R).toFixed(3), +m.toFixed(3)]); }
    for (let s0 = 0; s0 < 14; s0++) { let e = 0; for (let i = s0 * R; i < (s0 + 1) * R; i++) e += L[i] ** 2; rms.push(+(20 * Math.log10(Math.sqrt(e / R) + 1e-6)).toFixed(1)); }
    report.runs[kind] = { bad, peak: +pk.toFixed(3), clip, jumps: jumps.slice(0, 8), dB: rms.join(' ') };
    const pcm = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { pcm[2 * i] = L[i] * 32767; pcm[2 * i + 1] = Rr[i] * 32767; } let bin = ''; const u = new Uint8Array(pcm.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768)); waves[kind] = btoa(bin);
  }
  return { report, waves };
});
await b.close(); console.log('bank ms', res.report.bankMs); console.table(res.report.bank); for (const k in res.report.runs) console.log(k, JSON.stringify(res.report.runs[k]));
for (const k in res.waves) { fs.writeFileSync(`${out}/${k}.pcm`, Buffer.from(res.waves[k], 'base64')); execSync(`ffmpeg -y -v error -f s16le -ar 48000 -ac 2 -i ${out}/${k}.pcm ${out}/${k}.wav && rm ${out}/${k}.pcm`); }
const fail = Object.values(res.report.runs).some((r) => r.bad || r.clip || r.jumps.length) || Object.values(res.report.bank).some((r) => r.bad || r.seam > 1.05); console.log(fail ? 'PROBLEMS' : 'sound clean'); process.exit(fail ? 1 : 0);
