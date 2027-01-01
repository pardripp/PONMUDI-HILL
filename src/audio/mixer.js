// The sound desk. Knows nothing about the game: it gets one plain description of the moment (see `Scene` below) and
// turns knobs smoothly. Works on a live AudioContext and on an OfflineAudioContext, which is how it is tested.
//
//   engine, tyres, wind, traffic, ambience, one-shots -> world (ducked by the pause menu) -+
//   horn, bell, birds, impacts               -> valley echo -> world                       +-> master -> limiter -> out
//   interface clicks ---------------------------------------------------------------------+
import { clamp, lerp, smoothstep } from '../core/noise.js';

const VOICES = 4, SOUND = 343;
// Firing rate at tick-over and at the red line, how loud, and how the recordings are laid over the synthesis
const TUNE = {
  ksrtc:    { lo: 30, hi: 112, gain: 0.62, dull: 620, open: 4200, rec: [['bus_idle', 0.75, 20, 62], ['bus_pull', 0.8, 50, 170]], synth: 0.55, shift: 0.26, hornRate: 1 },
  bullet:   { lo: 7.6, hi: 36, gain: 0.78, dull: 700, open: 3600, rec: [], synth: 1, shift: 0.14, hornRate: 0.86 },
  splendor: { lo: 12.5, hi: 62, gain: 0.5, dull: 1100, open: 6200, rec: [['bike_run', 0.6, 30, 90]], synth: 0.7, shift: 0.11, hornRate: 1 },
  kaadan:   { lo: 25, hi: 122, gain: 0.62, dull: 640, open: 4000, rec: [], synth: 1, shift: 0.17, hornRate: 0.92 },
  // `like` borrows the engine of another vehicle
  scooty:   { lo: 14, hi: 58, gain: 0.48, dull: 1000, open: 5600, rec: [['bike_run', 0.6, 30, 90]], synth: 0.7, shift: 0, hornRate: 1.08, like: 'splendor' },
  auto:     { lo: 34, hi: 74, gain: 0.5, dull: 1200, open: 5200, rec: [], synth: 1, shift: 0.12, hornRate: 1.12 },
  jeep:     { lo: 26, hi: 104, gain: 0.6, dull: 620, open: 3800, rec: [], synth: 1, shift: 0.18, hornRate: 0.95, like: 'kaadan' },
  pickup:   { lo: 27, hi: 108, gain: 0.56, dull: 660, open: 3800, rec: [], synth: 1, shift: 0.16, hornRate: 1, like: 'kaadan' },
  tractor:  { lo: 9, hi: 32, gain: 0.74, dull: 620, open: 3000, rec: [], synth: 1, shift: 0.16, hornRate: 0.8, like: 'bullet' },
  van:      { lo: 27, hi: 104, gain: 0.56, dull: 640, open: 3600, rec: [], synth: 1, shift: 0.17, hornRate: 0.96, like: 'ksrtc' },
  lorry:    { lo: 29, hi: 104, gain: 0.64, dull: 580, open: 3800, rec: [['bus_idle', 0.75, 20, 62], ['bus_pull', 0.8, 50, 170]], synth: 0.6, shift: 0.26, hornRate: 0.9, like: 'ksrtc' },
};
/** Traffic: which loop, its normal rate at rest and flat out, loudness */
const PASSING = { car: ['car', 0, 0.55, 1.5, 0.8], jeep: ['ksrtc', 1, 0.7, 1.35, 0.8], auto: ['auto', 0, 0.7, 1.6, 0.85], lorry: ['ksrtc', 1, 0.5, 1.05, 1.25], bus: ['ksrtc', 1, 0.52, 1.15, 1.25], bike: ['splendor', 1, 0.7, 1.7, 0.7],
  van: ['kaadan', 1, 0.6, 1.4, 0.8], ambulance: ['kaadan', 1, 0.65, 1.6, 0.8], pickup: ['ksrtc', 1, 0.75, 1.45, 0.75], tanker: ['ksrtc', 1, 0.5, 1.05, 1.25], tractor: ['bullet', 1, 0.8, 1.3, 1.2] };

export function createMixer(ac, bank) {
  const T = () => ac.currentTime;
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const biquad = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  /** Glide a parameter. Skips tiny changes, so a steady scene costs nothing. */
  const last = new WeakMap();
  const glide = (p, v, tau = 0.06) => { const o = last.get(p); if (o !== undefined && Math.abs(o - v) <= Math.abs(o) * 0.004 + 1e-5) return; last.set(p, v); p.setTargetAtTime(v, T(), tau); };

  // ---- output: master volume, limiter, and a soft ceiling so nothing can ever clip
  const ceiling = ac.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.5, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  ceiling.curve = curve; const pre = gain(1 / 1.5, ceiling); ceiling.connect(ac.destination);
  const limiter = ac.createDynamicsCompressor(); Object.entries({ threshold: -10, knee: 6, ratio: 14, attack: 0.003, release: 0.16 }).forEach(([k, v]) => { limiter[k].value = v; }); limiter.connect(pre);
  const master = gain(0, limiter), world = gain(0, master), clicks = gain(0.5, master);
  const echo = ac.createConvolver(); echo.normalize = false; echo.buffer = bank.echo; const echoIn = gain(1, echo); echo.connect(gain(0.5, world));
  // Echo Point: a clear repeat off the far wall of the valley
  const slap = ac.createDelay(1.2); slap.delayTime.value = 0.62; const slapIn = gain(0, slap), slapBack = gain(0.42, slap); slap.connect(slapBack); slap.connect(gain(0.6, world)); echoIn.connect(slapIn);

  const loopNode = (l, to, rate = 1) => { const s = ac.createBufferSource(); s.buffer = l.buffer; s.loop = true; s.loopStart = l.start; s.loopEnd = l.end; s.playbackRate.value = rate; s.connect(to); s.start(T(), l.start + ((l.end - l.start) * 0.37)); return s; };
  const bed = (name, to, f) => { const g = gain(0, to), flt = f ? biquad(f[0], f[1], f[2] ?? 0.6, g) : null, src = loopNode(bank.loops[name], flt || g); return { g: g.gain, f: flt?.frequency, rate: src.playbackRate }; };
  /** Play a buffer once */
  function shot(buffer, { vol = 1, rate = 1, pan = 0, wet = 0, to = world, when = 0, low = 0 } = {}) {
    if (!buffer || vol < 0.003) return; const s = ac.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate; const g = ac.createGain(); g.gain.value = vol; let n = s;
    if (low) { const f = biquad('lowpass', low, 0.5, g); n.connect(f); } else n.connect(g);
    let end = g; if (pan) { end = ac.createStereoPanner(); end.pan.value = clamp(pan, -1, 1); g.connect(end); } end.connect(to); if (wet) { const w = gain(wet, echoIn); end.connect(w); s.onended = () => { w.disconnect(); end.disconnect(); }; } else s.onended = () => end.disconnect();
    s.start(T() + when);
  }

  // ---- the player's engine
  const engineBus = gain(1, world);
  function createEngine(kind) {
    const t = TUNE[kind], out = gain(0, engineBus), clutch = gain(1, out), tone = biquad('lowpass', 1500, 0.4, clutch), body = biquad('lowshelf', 160, 0.7, tone); body.gain.value = 0;
    // Under load the exhaust note hardens: a gently driven copy, mid band only
    const bite = gain(0, tone), shaper = ac.createWaveShaper(); shaper.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2) * 0.5); shaper.connect(bite); const mid = biquad('bandpass', 620, 0.5, shaper);
    const layers = [], srcs = [], put = (l, vol, lo, hi) => { const g = gain(0); g.connect(body); g.connect(mid); const s = loopNode(l, g); srcs.push(s); layers.push({ g: g.gain, r: s.playbackRate, hz: l.hz, vol, lo, hi }); };
    const S = bank.engines[t.like || kind]; S.forEach((l, i) => put(l, t.synth, i ? S[i - 1].hz : 0, i < S.length - 1 ? S[i + 1].hz : 1e9));
    for (const [n, v, lo, hi] of t.rec) if (bank.rec[n]) put(bank.rec[n], v, lo, hi);
    const belt = t.belt ? gain(0, clutch) : null, beltSrc = belt && loopNode(bank.loops.belt, belt); if (beltSrc) srcs.push(beltSrc);
    let load = 0;
    return {
      kind, dip(sec) { const n = T(); clutch.gain.cancelScheduledValues(n); clutch.gain.setTargetAtTime(0.3, n, sec * 0.18); clutch.gain.setTargetAtTime(1, n + sec * 0.6, sec * 0.25); },
      set({ rpm, throttle, muffled, dt }) {
        load += (throttle - load) * Math.min(1, dt * 9);
        const hz = t.lo * Math.pow(t.hi / t.lo, clamp((rpm - 0.12) / 0.88, 0, 1.08));
        for (const l of layers) { // equal-power crossfade in pitch, so each layer is used near its own note
          const up = l.lo ? clamp(Math.log(hz / l.lo) / Math.log(l.hz / l.lo), 0, 1) : 1, dn = l.hi < 1e8 ? clamp(Math.log(l.hi / hz) / Math.log(l.hi / l.hz), 0, 1) : 1;
          glide(l.g, l.vol * Math.sin(Math.min(up, dn) * Math.PI / 2), 0.05); glide(l.r, clamp(hz / l.hz, 0.35, 2.6), 0.035);
        }
        glide(out.gain, t.gain * (0.42 + 0.2 * rpm + 0.38 * load), 0.05); glide(bite.gain, 0.5 * load * (0.4 + 0.6 * rpm), 0.05);
        glide(tone.frequency, lerp(t.dull, t.open, clamp(0.15 + 0.55 * load + 0.3 * rpm, 0, 1)) * (muffled ? 0.42 : 1), 0.06); glide(body.gain, muffled ? 5 : 2.5 * load, 0.1);
        if (belt) { glide(belt.gain, t.belt * (0.15 + rpm * rpm) * (0.5 + 0.5 * load), 0.08); glide(beltSrc.playbackRate, 0.5 + rpm * 1.1, 0.05); }
      },
      stop() { const n = T(); out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0, n, 0.05); for (const s of srcs) s.stop(n + 0.5); srcs[0].onended = () => out.disconnect(); },
    };
  }
  let engine = null;

  // ---- road, air, weather and places. All run all the time at zero until wanted.
  const near = gain(1, world), outside = biquad('lowpass', 18000, 0.3, world);
  const tyre = bed('rumble', near, ['lowpass', 500]), gravel = bed('gravel', near), spray = bed('hiss', near, ['bandpass', 3200, 0.5]), squeal = bed('squeal', near, ['lowpass', 3800]);
  const wind = bed('wind', near, ['lowpass', 500]), river = bed('river', outside), insects = bed('insects', outside), breeze = bed('wind', outside, ['bandpass', 420, 0.7]), rain = bed('hiss', outside, ['lowpass', 7000]);

  // ---- horns: a held loop with its own attack and release, slightly flat as the air arrives
  const horns = {};
  function hornFor(name, rec, low) {
    if (horns[name]) return horns[name]; const g = gain(0, world), w = gain(0.35, echoIn); g.connect(w); const l = bank.rec[rec] || bank.loops.carHorn;
    const a = loopNode(l, g), b = low ? loopNode(l, gain(0.5, g), 1.26) : null; return (horns[name] = { on: false, set(on, vol, rate) { if (on === this.on) return; this.on = on; const n = T(); g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(on ? vol : 0, n, on ? 0.012 : 0.035);
      if (on) for (const [s, k] of [[a, 1], [b, 1.26]]) if (s) { s.playbackRate.cancelScheduledValues(n); s.playbackRate.setValueAtTime(rate * k * 0.955, n); s.playbackRate.setTargetAtTime(rate * k, n, 0.04); } else if (low) shot(bank.rec.air_brake?.buffer, { vol: 0.05, rate: 1.7 }); } });
  }

  // ---- traffic: a few voices handed to whoever is closest
  const voices = Array.from({ length: VOICES }, () => { const pan = ac.createStereoPanner(); pan.connect(world); const g = gain(0, pan), low = biquad('lowpass', 2500, 0.4, g), road = gain(0, low); loopNode(bank.loops.rumble, road, 1.3); const horn = gain(0, g); loopNode(bank.loops.carHorn, horn, 0.94 + Math.random() * 0.14); const hs = gain(0.5, echoIn); horn.connect(hs); return { pan: pan.pan, g: g.gain, low: low.frequency, road: road.gain, horn: horn.gain, inlet: low, src: null, eg: null, who: null, kind: null, free: 0, d: 0, v: 0, age: 0 }; });
  function giveVoice(v, c) {
    const [set, i, , , vol] = PASSING[c.kind] || PASSING.car;
    if (v.kind !== c.kind) { const n = T(); if (v.src) { v.src.stop(n + 0.02); v.eg.disconnect(); } v.eg = gain(vol, v.inlet); v.src = loopNode(bank.engines[set][i], v.eg); v.kind = c.kind; }
    v.who = c; v.d = -1; v.v = 0; v.age = 0;
  }
  const pick = [], far = new Map(); // far: distance to each vehicle this frame
  const nearer = (a, b) => far.get(a) - far.get(b);
  function traffic(list, ear, dt, quiet) {
    pick.length = 0; for (const c of list) { if (!c.active) continue; const dx = c.x - ear.x, dy = (c.y - ear.y) * 2.5, dz = c.z - ear.z; const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 95) { far.set(c, d); pick.push(c); } }
    pick.sort(nearer); if (pick.length > VOICES) pick.length = VOICES;
    for (const v of voices) if (v.who && !pick.includes(v.who)) { v.who = null; v.free = T() + 0.25; glide(v.g, 0, 0.05); glide(v.horn, 0, 0.03); } // fade out fully before anyone else gets it
    for (const c of pick) if (!voices.some((v) => v.who === c)) { const v = voices.find((q) => !q.who && T() >= q.free); if (v) giveVoice(v, c); }
    for (const v of voices) {
      const c = v.who; if (!c) continue; const [, , r0, r1] = PASSING[c.kind] || PASSING.car, d = far.get(c), sp = Math.min(1, Math.abs(c.speed || 0) / 14);
      if (dt > 0) { const raw = v.d < 0 ? 0 : clamp((v.d - d) / dt, -45, 45); v.v += (raw - v.v) * Math.min(1, dt * 8); v.d = d; v.age += dt; }
      const side = ((c.x - ear.x) * ear.rx + (c.z - ear.z) * ear.rz) / Math.max(d, 4), fall = Math.min(1, 7 / (d + 3)) * smoothstep(95, 60, d);
      glide(v.g, 0.62 * fall * quiet, 0.07); glide(v.pan, clamp(side * 0.85, -0.85, 0.85), 0.06); glide(v.low, clamp(9000 / (1 + d * 0.09), 700, 9000), 0.08);
      glide(v.src.playbackRate, (r0 + (r1 - r0) * sp) * (1 + 1.3 * v.v / SOUND), 0.05); glide(v.road, 0.5 * sp, 0.1); glide(v.horn, c.horn ? 0.5 : 0, 0.02);
    }
  }

  let gust = 0, gustTo = 0.5, gustT = 0, birdT = 1.5, wasGear = null, brakeHeld = 0, airReady = 0, bumpReady = 0, hitReady = 0, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let paused = false;

  return {
    /** level 0..1 from the settings, muted by the button */
    out: ceiling,
    volume(v, muted) { glide(master.gain, muted ? 0 : v * v * 1.15, 0.03); },
    setPaused(p) { paused = p; }, setEngine(kind) { if (engine?.kind === kind) return; engine?.stop(); engine = createEngine(kind); wasGear = null; },
    ui(name) { shot(bank.shots.tap, { to: clicks, vol: name === 'move' ? 0.35 : 0.6, rate: name === 'move' ? 1.5 : 1 }); },
    bell(times) { for (let i = 0; i < times; i++) shot(bank.shots.bell, { vol: 0.3, when: i * 0.19, wet: 0.25, rate: 1 + i * 0.004 }); },
    fanfare() { [1, 1.26, 1.5, 2].forEach((r, i) => shot(bank.shots.bell, { vol: 0.24, rate: r * 0.56, when: 0.1 + i * 0.16, wet: 0.5 })); },
    /** An animal calls from the forest or the road */
    step({ power = 0.5, pan = 0 }) { shot(bank.shots.thud, { vol: 0.8 * power, pan, rate: 0.62 + rnd() * 0.1, low: 420 }); },
    call(name, { vol = 0.5, pan = 0, far = 0 }) { shot(bank.shots[name], { vol, pan, rate: 0.94 + rnd() * 0.12, wet: 0.3 + 0.6 * far, low: lerp(9000, 1800, far) }); },
    boost() { shot(bank.shots.rush, { vol: 0.42, rate: 1 }); }, siren(vol, pan) { shot(bank.shots.siren, { vol, pan, wet: 0.4 }); },
    reward(n) { shot(bank.shots.bell, { vol: 0.11, rate: 0.75 * 2 ** (Math.min(n, 8) / 12 * 1.5), wet: 0.3 }); },
    hit({ power, kind, pan }) {
      if (T() < hitReady) return; hitReady = T() + 0.09; const v = 0.25 + 0.75 * power;
      shot(bank.shots.thud, { vol: 0.95 * v, rate: 1.15 - 0.35 * power, pan: pan * 0.5 }); if (kind !== 'ground' && power > 0.08) shot(bank.shots.crunch, { vol: 0.6 * v * v, rate: 0.85 + rnd() * 0.3, pan, wet: 0.3 * power }); if (kind === 'barrier') shot(bank.shots.scrape, { vol: 0.35 * v, rate: 0.85 + rnd() * 0.25, pan });
    },
    /**
     * Scene: { dt, mode gain `level`, inside, player:{kind,rpm,throttle,brake,speed,slip,surface,gear,bump,horn,airborne}, ear:{x,y,z,rx,rz}, traffic[],
     *          wet, rain, zones:{forest,birds,wind,river,insects}, bird: kind list, echoPoint 0..1 }
     */
    update(s) {
      const p = s.player, dt = s.dt, v = Math.abs(p.speed), n = T(), bus = p.kind === 'ksrtc'; glide(world.gain, paused ? 0 : s.level, paused ? 0.05 : 0.12);
      if (!engine || engine.kind !== p.kind) this.setEngine(p.kind);
      engine.set({ rpm: p.rpm, throttle: paused ? 0 : p.throttle, muffled: s.inside && bus, dt });
      if (paused) { for (const k in horns) horns[k].set(false); return; }

      // gear change: breath in the engine note, a knock from the box
      if (wasGear !== null && p.gear !== wasGear && TUNE[p.kind].shift && v > 0.5) { engine.dip(TUNE[p.kind].shift); shot(bank.shots.clunk, { vol: bus ? 0.22 : 0.12, rate: bus ? 0.75 : 1.15 }); if (p.kind === 'bullet' && p.gear < wasGear && p.rpm > 0.5) shot(bank.shots.pop, { vol: 0.3, when: 0.08 }); }
      wasGear = p.gear;
      // air brakes sigh when the pedal comes up; a little squeal as the bus stops
      if (bus) { if (p.brake > 0.3 && v > 0.3) brakeHeld += dt; else if (p.brake < 0.1) { if (brakeHeld > 0.35 && n > airReady) { shot(bank.rec.air_brake?.buffer, { vol: 0.16 + 0.16 * Math.min(1, brakeHeld / 2), rate: 0.95 + rnd() * 0.12 }); airReady = n + 1.4; } brakeHeld = 0; } if (brakeHeld > 0.5 && v < 2.2 && v > 0.8 && n > bumpReady) { shot(bank.rec.squeal?.buffer, { vol: 0.09, rate: 0.9 + rnd() * 0.1 }); bumpReady = n + 2; } }
      // tyres
      const dirt = p.surface === 'road' ? 0 : 1, grip = p.airborne ? 0 : 1, roll = Math.pow(Math.min(1.2, v / 24), 1.25), slide = grip * smoothstep(0.35, 0.95, p.slip) * smoothstep(1.2, 5, v);
      glide(tyre.g, grip * roll * (bus ? 0.55 : 0.36) * (dirt ? 1.35 : 1), 0.08); glide(tyre.f, 260 + v * (dirt ? 18 : 52), 0.1); glide(tyre.rate, 0.75 + v * 0.018, 0.12);
      glide(gravel.g, grip * dirt * Math.min(1, v / 9) * 0.5 + dirt * slide * 0.3, 0.06); glide(gravel.rate, 0.8 + v * 0.02, 0.1);
      glide(spray.g, grip * s.wet * roll * 0.34 * (dirt ? 0.3 : 1), 0.1); glide(spray.f, 2400 + v * 70, 0.15);
      glide(squeal.g, dirt ? 0 : slide * 0.3 * (1 - s.wet * 0.55), 0.045); glide(squeal.rate, (bus ? 0.72 : 1) * (0.86 + 0.22 * p.slip), 0.06);
      if (!p.airborne && Math.abs(p.bump || 0) > 5 && v > 2 && n > bumpReady) { bumpReady = n + 0.16; const k = clamp((Math.abs(p.bump) - 5) / 18, 0, 1); shot(bank.shots.rattle, { vol: (bus ? 0.3 : 0.16) * (0.3 + 0.7 * k), rate: (bus ? 0.8 : 1.25) + rnd() * 0.2 }); }
      // air rushing past; gentler behind the windscreen
      glide(wind.g, (p.boosting ? 1.6 : 1) * Math.pow(Math.min(1.2, v / 30), 1.9) * (bus ? 0.2 : 0.42), 0.12); glide(wind.f, 380 + v * 34, 0.12);

      // places
      if ((gustT -= dt) < 0) { gustT = 1.2 + rnd() * 3; gustTo = 0.25 + rnd() * 0.75; } gust += (gustTo - gust) * Math.min(1, dt * 0.8);
      const z = s.zones; glide(outside.frequency, s.inside && bus ? 1500 : 18000, 0.15); glide(river.g, z.river * 0.33, 0.25); glide(insects.g, z.insects * 0.15 * (1 - 0.6 * s.rain), 0.5); glide(breeze.g, z.wind * (0.1 + 0.34 * gust), 0.3); glide(breeze.f, 300 + 420 * gust, 0.35); glide(rain.g, s.rain * 0.3, 0.4);
      if ((birdT -= dt) < 0) { birdT = 1.4 + rnd() * 5 / Math.max(0.25, z.birds); if (z.birds > 0.05 && s.bird.length) { const set = bank.birds[s.bird[Math.floor(rnd() * s.bird.length)]], far = rnd(); shot(set[Math.floor(rnd() * set.length)], { vol: z.birds * lerp(0.2, 0.05, far) * (1 - 0.7 * s.rain) * (s.inside && bus ? 0.4 : 1), rate: 0.92 + rnd() * 0.16, pan: rnd() * 1.7 - 0.85, wet: lerp(0.3, 1.2, far), low: lerp(9000, 3500, far) }); } }
      glide(slapIn.gain, s.echoPoint * 0.8, 0.2);

      // horn
      if (p.horn || Object.keys(horns).length) { const h = bus ? hornFor('bus', 'horn_air', true) : hornFor('bike', 'horn_bike', false); for (const k in horns) if (horns[k] !== h) horns[k].set(false); h.set(!!p.horn, bus ? 0.5 : 0.26, TUNE[p.kind].hornRate); }
      traffic(s.traffic, s.ear, dt, s.inside && bus ? 0.6 : 1);
    },
  };
}
