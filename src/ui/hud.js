// Everything on screen while driving. Two layouts share the same elements:
//   desktop: the route climbs up the left edge, speed sits bottom right
//   phone or small window (.compact): the route runs along the top so both thumbs have room
import { ICONS } from './icons.js';
import { pic } from './menu.js';
import { remember } from './wildlog.js';
import { h, liveText, liveVar, liveClass, clock, kmh } from './dom.js';

const REV_LEN = 100; // the rev arc uses pathLength=100 so fill is just a percentage

/** Kilometres left of this ride, up or down; on the endless road, kilometres driven */
export function toGo({ state, route, sim }) { const R = state.rules, core = sim?.core, goal = core?.goal ?? R?.stops.at(-1)?.s ?? route.finishS; return (R?.cfg.endless ? R.distance : Math.max(0, (goal - state.player.s) * (core?.way || 1))) / 1000; }

export function createHud(ctx) {
  const { bus, state, route } = ctx;
  const btn = (icon, label, cmd) => h('button.btn.round', { type: 'button', 'aria-label': label, title: label, onclick: (e) => { bus.emit('ui:click'); cmd(); if (e.detail) e.currentTarget.blur(); } }, icon);

  // --- Milestone and route strip
  const place = h('span', null, 'Ponmudi'), km = h('b'), alt = h('span.flag'), next = h('span.next');
  const span = route.finishS - route.startS, frac = (s) => Math.min(1, Math.max(0, (s - route.startS) / span));
  const ticks = route.pins.map((p) => h('i.tick', { style: `--at:${frac(route.pinMid[p.pin]).toFixed(4)}` }));
  const nextAt = h('div.at', null, next), here = h('div.here', null, h('i.arrow'), alt);
  const rail = h('div.rail', null, h('i.done'), ticks, nextAt, here);
  const routeEl = h('div.route', { role: 'img', 'aria-label': 'Progress up the mountain' }, h('div.stone', null, place, h('span.km', null, km, ' km')), rail);

  // --- Clock and buttons
  const time = h('span.time', { role: 'timer', 'aria-label': 'Ride time' });
  const mute = btn(ICONS.sound, 'Mute', () => bus.emit('cmd:mute')); mute.classList.add('mute'); mute.insertAdjacentHTML('beforeend', ICONS.muted); const snap = btn(ICONS.picture, 'Photo mode', () => bus.emit('cmd:photo')); snap.classList.add('snap');
  const top = h('div.topright', null, h('div.tray', null, btn(ICONS.camera, 'Change camera', () => bus.emit('cmd:camera')), snap, mute), time, btn(ICONS.pause, 'Pause', () => bus.emit('cmd:pause')));

  // --- Speed: a plate with the round head of a milestone; the revs run around it
  const speed = h('b.num'), gear = h('span.gear', { 'aria-hidden': 'true' });
  const dial = h('div.speed', { role: 'img', 'aria-label': 'Speed' },
    `<svg class="arc" viewBox="0 0 160 136" aria-hidden="true"><path class="track" pathLength="${REV_LEN}" d="M13 126V80a67 67 0 0 1 134 0v46"/><path class="red" pathLength="${REV_LEN}" d="M13 126V80a67 67 0 0 1 134 0v46"/><path class="rev" pathLength="${REV_LEN}" d="M13 126V80a67 67 0 0 1 134 0v46"/></svg>`,
    speed, h('span.unit', null, 'km/h'), gear);

  // --- Boost: a brass bar beside the dial
  const boost = h('div.boost', { role: 'img', 'aria-label': 'Boost' }, h('span', null, ICONS.boost, 'Boost', h('kbd', null, 'Shift')), h('i.gauge'));

  // --- Coins picked up on this ride
  const coins = h('b'), purse = h('div.picked', { role: 'img', 'aria-label': 'Coins this ride' }, ICONS.coin, coins); let coinsNow = -1;
  function paintCoins() { const n = state.mode === 'demo' ? 0 : ctx.rewards?.ride?.coins || 0; if (n === coinsNow) return; const up = n > coinsNow; coinsNow = n; coins.textContent = n.toLocaleString('en-IN'); purse.classList.toggle('on', n > 0); if (up && n) { purse.classList.remove('bump'); void purse.offsetWidth; purse.classList.add('bump'); } }

  // --- Short praise for a good move, and a card for whoever is standing on the road
  const cheerEn = h('b'), cheerMl = h('span.ml', { lang: 'ml' }), cheer = h('div.cheer', { role: 'status' }, cheerMl, cheerEn);
  const wPic = h('img', { alt: '' }), wName = h('strong'), wMal = h('span.ml', { lang: 'ml' }), wLine = h('p'), wNew = h('span.new', null, 'New'), wild = h('div.wildcard', { role: 'status' }, h('span.shot', null, wPic), h('div', null, h('div.names', null, wName, wMal, wNew), wLine));
  let cheerLeft = 0, wildLeft = 0; const CHEERS = [['കൊള്ളാം!', 'Overtake'], ['കിടു!', 'Two in a row'], ['പൊളി!', 'Three in a row'], ['അടിപൊളി!', 'Four in a row'], ['തകർത്തു!', 'Unstoppable']];
  const say = (ml, en, cls, t = 1.5) => { cheerMl.textContent = ml; cheerEn.textContent = en; cheer.className = `cheer ${cls}`; void cheer.offsetWidth; cheer.classList.add('on'); cheerLeft = t; };
  let paid = 0; bus.on('earn', (e) => { if (e.why === 'overtake' || e.why === 'close') paid = e.coins; }); const plus = () => { const n = paid; paid = 0; return n ? `, +${n}` : ''; };
  const mine = () => state.mode === 'ride';
  bus.on('overtake', (e) => { if (!mine()) return; const n = Math.max(1, e.streak || 1), c = CHEERS[Math.min(n, CHEERS.length) - 1]; say(c[0], (n > 5 ? `${n} in a row` : c[1]) + plus(), 'good'); });
  bus.on('close', () => { if (mine()) say('അയ്യോ!', `That was close${plus()}`, 'near', 1.2); });
  bus.on('wild', (e) => { if (state.mode === 'menu') return; const first = mine() && remember(e.kind); wPic.src = pic(e.kind); wName.textContent = e.name; wMal.textContent = e.mal; wLine.textContent = e.line; wNew.textContent = e.rare ? 'Rare' : 'New'; wNew.hidden = !first && !e.rare; wild.classList.add('on'); wildLeft = 5.5; });
  bus.on('wild:horn', () => { if (mine()) say('മിണ്ടാതിരി!', 'Quiet, you upset them', 'near', 2); });

  bus.on('collect', (e) => say('മഞ്ചാടി!', `${e.count} of ${e.total} bowls found`, 'good', 2.4)); bus.on('golden', (e) => say('സ്വർണ്ണം!', `Golden bowl of the day, +${e.coins}`, 'good', 3)); bus.on('viewpoint:near', () => say('കാഴ്ച!', 'Viewpoint ahead. Stop for a moment', 'good', 3.2)); bus.on('viewpoint', (e) => say('കിടിലൻ!', `${e.name} found`, 'good', 3));

  // --- Hairpin board and the one message slot at the bottom
  const pinNo = h('b'), pinName = h('strong'), pinMal = h('span.ml', { lang: 'ml' }), pinArrow = h('span.turn', null, ICONS.hairpin);
  const pinCard = h('div.pinboard', { role: 'status' }, h('div.no', null, pinNo, h('span', null, 'of 22')), pinArrow, h('div.who', null, pinName, pinMal));
  const msgText = h('span'), msgBtn = h('button.btn.small', { type: 'button' }), msg = h('div.message', { role: 'status' }, msgText, msgBtn);
  const fps = h('span.fps', { 'aria-hidden': 'true' });
  const count = h('div.count', { role: 'status', 'aria-live': 'assertive' }, h('b'));

  const el = h('section.hud', { 'aria-label': 'Ride display' }, routeEl, top, boost, purse, dial, pinCard, cheer, wild, msg, fps);

  const set = {
    place: liveText(place), km: liveText(km), alt: liveText(alt), next: liveText(next), time: liveText(time), speed: liveText(speed), gear: liveText(gear), fps: liveText(fps),
    p: liveVar(rail, '--p'), nextAt: liveVar(rail, '--n'), rev: liveVar(dial, '--rev'), fuel: liveVar(boost, '--f'), boosting: liveClass(boost, 'burn'), empty: liveClass(boost, 'dry'), rush: liveClass(el, 'rush'), hot: liveClass(dial, 'hot'), idle: liveClass(el, 'idle'), last: liveClass(rail, 'last'),
  };
  let passed = -1;

  // Hairpin boards queue: each gets its full time, and a stale one is dropped rather than shown late.
  const queue = []; let pinLeft = 0, gap = 0;
  const showPin = (e) => {
    pinNo.textContent = e.pin; pinName.textContent = e.name; pinMal.textContent = e.mal;
    pinArrow.classList.toggle('right', route.curvatureAt(route.pinMid[e.pin]) * (ctx.sim?.core?.way || 1) < 0);
    pinCard.classList.add('on'); pinLeft = 2.6;
  };
  bus.on('pin', (e) => { queue.push(e); while (queue.length > 2) queue.shift(); });
  const clearPins = () => { cheerLeft = wildLeft = 0; cheer.classList.remove('on'); wild.classList.remove('on'); queue.length = 0; pinLeft = gap = 0; pinCard.classList.remove('on'); };

  let msgKey = null;
  /** Show one message at a time. key null hides it. */
  function message(key, text, button) {
    if (key === msgKey) return; msgKey = key; msg.classList.toggle('on', !!key); if (!key) return;
    msgText.textContent = text; msgBtn.hidden = !button;
    if (button) { msgBtn.textContent = button.label; msgBtn.onclick = (e) => { bus.emit('ui:click'); button.run(); if (e.detail) msgBtn.blur(); }; }
  }

  bus.on('countdown', (n) => beat(n));
  function beat(n) { const b = count.firstChild; b.textContent = n > 0 ? n : 'Go'; b.classList.remove('beat'); void b.offsetWidth; b.classList.add('beat'); count.classList.toggle('on', true); goLeft = n > 0 ? 9 : 0.8; }
  let goLeft = 0, still = 0;
  addEventListener('pointermove', () => { still = 0; }, { passive: true });
  el.addEventListener('focusin', () => { still = 0; });

  let revShown = 0;
  return {
    el, count, message, clearPins, beat, say,
    stopCount() { goLeft = 0; count.classList.remove('on'); },
    setMuted(m) { mute.classList.toggle('off', m); mute.setAttribute('aria-label', m ? 'Turn sound on' : 'Mute'); mute.title = m ? 'Turn sound on' : 'Mute'; },
    update(dt, showFps) {
      const p = state.player; if (!p) return;
      const core = ctx.sim?.core, way = core?.way || 1, R = state.rules, goal = core?.goal ?? R?.stops.at(-1)?.s ?? route.finishS; // up or down, and where this ride ends
      const f = frac(p.s), up = route.nextPin(p.s), n = way > 0 ? up : up - 1;
      set.p(f.toFixed(3)); set.km(toGo(ctx).toFixed(1)); paintCoins();
      set.place(R?.cfg.endless ? 'Driven' : goal > route.finishS - 60 ? 'Ponmudi' : 'To go');
      set.alt(`${Math.round(route.altitudeAt(p.s) / 5) * 5} m`);
      const none = n > 22 || n < 1 || (way < 0 && route.pinMid[n] < goal) || (way > 0 && goal < route.pinStart[n]); set.last(none); if (!none) { set.next(String(n)); set.nextAt(frac(route.pinMid[n]).toFixed(4)); }
      if (up - 1 !== passed) { passed = up - 1; ticks.forEach((t, i) => t.classList.toggle('past', i < passed)); }
      set.time(clock(state.rideTime));
      set.speed(String(kmh(p.speed)));
      set.gear(p.reverse || p.speed < -0.3 ? 'R' : String(p.gear || 1));
      revShown += ((p.rpm || 0) - revShown) * Math.min(1, dt * 14);
      set.rev(String(Math.round(Math.min(1, Math.max(0, revShown)) * 100))); set.hot(revShown > 0.88);
      set.fuel((p.fuel ?? 1).toFixed(2)); set.boosting(!!p.boosting); set.empty((p.fuel ?? 1) < 0.08); set.rush(!!p.boosting);
      still += dt; set.idle(still > 3);

      if (state.mode !== 'paused') {
        if (pinLeft > 0) { pinLeft -= dt; if (pinLeft <= 0) { pinCard.classList.remove('on'); gap = 0.35; } }
        else if (gap > 0) gap -= dt;
        else if (queue.length) showPin(queue.shift());
        if (cheerLeft > 0 && (cheerLeft -= dt) <= 0) cheer.classList.remove('on'); if (wildLeft > 0 && (wildLeft -= dt) <= 0) wild.classList.remove('on');
        if (goLeft > 0) { goLeft -= dt; if (goLeft <= 0) count.classList.remove('on'); }
      }
      if (showFps) set.fps(`${Math.round(ctx.fps || 0)} fps`);
    },
  };
}
