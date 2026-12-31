// All sample data in one place. Recordings are fetched; everything else is synthesised here, a slice at a time so the
// page never stalls. If a recording is missing the synthesised layers carry on alone.
import { RATE, ENGINES, BIRDS, SHOTS, CALLS, engineLoop, beltLoop, noiseLoop, insectLoop, squealLoop, carHornLoop, valleyEcho } from './synth.js';

const FILES = new URL('../../assets/audio/', import.meta.url);

export async function createBank(ac, { fetchFile = (n) => fetch(new URL(n, FILES)) } = {}) {
  const buf = (chans) => { const c = Array.isArray(chans) ? chans : [chans], b = ac.createBuffer(c.length, c[0].length, RATE); c.forEach((d, i) => b.copyToChannel(d, i)); return b; };
  const bank = { loops: {}, shots: {}, birds: {}, engines: {}, rec: {} };
  let t = performance.now(); const breathe = async () => { if (performance.now() - t > 12) { await new Promise((r) => setTimeout(r)); t = performance.now(); } };
  const loop = (r) => ({ buffer: buf(r.data), start: 0, end: r.data.length / RATE, hz: r.hz || 0 });

  // Recordings first in the queue (network), synthesis while they travel
  const recordings = (async () => {
    const info = await (await fetchFile('loops.json')).json();
    await Promise.all(Object.keys(info).map(async (n) => { try { const b = await ac.decodeAudioData(await (await fetchFile(`${n}.mp3`)).arrayBuffer()), m = info[n]; bank.rec[n] = m.length ? { buffer: b, start: m.start, end: m.start + m.length, hz: m.hz } : { buffer: b }; } catch (e) { console.warn(`[audio] ${n} not available, using synthesis only`, e.message); } }));
  })().catch((e) => console.warn('[audio] recordings not available, using synthesis only', e.message));

  for (const k in SHOTS) { bank.shots[k] = buf(SHOTS[k]()); await breathe(); }
  for (const k in CALLS) { bank.shots[k] = buf(CALLS[k]()); await breathe(); }
  for (const k of ['rumble', 'hiss', 'wind', 'gravel', 'river']) { bank.loops[k] = loop(noiseLoop(k)); await breathe(); }
  bank.loops.squeal = loop(squealLoop()); await breathe(); bank.loops.belt = loop(beltLoop()); bank.loops.carHorn = loop(carHornLoop()); await breathe();
  for (const k in ENGINES) { bank.engines[k] = []; for (const s of ENGINES[k]) { bank.engines[k].push(loop(engineLoop(s))); await breathe(); } }
  bank.loops.insects = loop(insectLoop()); await breathe();
  for (const k in BIRDS) { bank.birds[k] = []; for (let i = 0; i < 3; i++) { bank.birds[k].push(buf(BIRDS[k](100 + i * 7).data)); await breathe(); } }
  // A convolver only takes buffers at the context's own rate, so stretch the echo to fit
  const k = RATE / ac.sampleRate, tail = valleyEcho().map((d) => Float32Array.from({ length: Math.floor(d.length / k) - 2 }, (_, i) => { const x = i * k, j = x | 0; return (d[j] + ((d[j + 1] || 0) - d[j]) * (x - j)) * k; }));
  bank.echo = ac.createBuffer(2, tail[0].length, ac.sampleRate); tail.forEach((d, i) => bank.echo.copyToChannel(d, i));
  await recordings; return bank;
}
