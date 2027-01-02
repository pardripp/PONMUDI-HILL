// Pause, settings, controls, wildlife log and the finish board. All share one form: a cream kasavu board under a tiled gable.
import { VEHICLES, GRAPHICS } from '../core/config.js';
import { PHONE } from '../core/device.js';
import { ICONS, GABLE } from './icons.js';
import { WILD } from './wildlog.js';
import { toGo } from './hud.js';
import { h, clock, kmh } from './dom.js';

const SITE = 'https://pardripp.github.io/PONMUDI-HILL/'; // the Android app has no address of its own to share
export const btn = (cls, icon, label, onclick) => h(`button.btn${cls}`, { type: 'button', onclick }, icon, label);

export function board(id, title, body, foot) {
  const head = h('h2', { id: `${id}-title` }, title);
  return h(`section.board.${id}`, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': `${id}-title`, tabindex: '-1' },
    GABLE, h('header', null, head), h('i.kasavu'), h('div.body', null, body), foot && h('footer', null, foot));
}

// ---------------------------------------------------------------- Pause
export function createPause(ctx, open) {
  const { bus, state, route, rewards } = ctx, go = (cmd) => () => { bus.emit('ui:click'); bus.emit(cmd); }, sofar = h('dl.sofar');
  /** Where the ride stands, so a pause is also a look at the map */
  function fill() {
    const p = state.player, R = state.rules, F = (k, ...v) => h('div', null, h('dt', null, k), h('dd', null, ...v)); if (!p || state.resumeTo === 'demo') return sofar.replaceChildren();
    const d = toGo(ctx), pins = Math.max(0, Math.min(22, route.nextPin(p.s) - 1)), down = (ctx.sim?.core?.way || 1) < 0, n = rewards?.ride?.coins || 0;
    sofar.replaceChildren(...[F('Time', clock(state.rideTime)), F(R?.cfg.endless ? 'Driven' : 'To go', `${d.toFixed(1)} km`), !R?.cfg.endless && F(down ? 'Bends left' : 'Hairpins', down ? String(pins) : `${pins} of 22`), F('Coins', h('span.coins', null, ICONS.coin, n.toLocaleString('en-IN')))].filter(Boolean));
  }
  return { fill, el: board('pause', 'Paused', [sofar, h('div.stack', null,
    btn('.go', ICONS.play, 'Resume', go('cmd:resume')), btn('.line', ICONS.retry, 'Start again', go('cmd:restart')),
    btn('.line', ICONS.picture, 'Photo mode', go('cmd:photo')), btn('.line', ICONS.settings, 'Settings', () => open('settings')), btn('.line', ICONS.home, 'Main menu', go('cmd:home')))]) };
}

// ---------------------------------------------------------------- Settings
export function createSettingsPanel({ bus, settings }, open, close, phone) {
  const range = (id, min, max, step, get, show, save) => {
    const out = h('output', { for: id }), input = h('input', { id, type: 'range', min, max, step });
    const paint = () => { const v = +input.value; out.textContent = show(v); input.style.setProperty('--fill', `${((v - min) / (max - min)) * 100}%`); input.setAttribute('aria-valuetext', show(v)); };
    input.addEventListener('input', () => { save(+input.value); paint(); });
    return { input, out, sync() { input.value = get(); paint(); } };
  };
  const vol = range('set-vol', 0, 1, 0.05, () => settings.volume, (v) => `${Math.round(v * 100)}%`, (v) => settings.set('volume', v));
  vol.input.addEventListener('change', () => bus.emit('ui:click')); // hear the new level
  const steer = range('set-steer', 0.5, 2, 0.05, () => settings.steer, (v) => `${v.toFixed(2)}×`, (v) => settings.set('steer', v));
  const pick = (key, short, values) => { const radios = values.map((g) => h('input', { type: 'radio', name: `set-${short}`, id: `${short}-${g}`, value: g, onchange: () => { settings.set(key, g); bus.emit('ui:click'); } })); return { radios, sync() { radios.forEach((r) => { r.checked = r.value === settings[key]; }); }, el: h('div.seg', { style: `--n:${values.length}` }, radios.map((r) => [r, h('label', { for: r.id }, r.value[0].toUpperCase() + r.value.slice(1))])) }; };
  const gfx = pick('graphics', 'gfx', PHONE ? GRAPHICS : GRAPHICS.filter((g) => g !== 'ultra'));
  // Only on phones: how the left thumb steers
  const NAMES = { slide: 'Slide', arrows: 'Arrows', tilt: 'Tilt' }, note = h('small', null, 'Slide, press or tilt'), thumbs = phone?.tilt && ['slide', 'arrows', 'tilt'].map((v) => h('input', { type: 'radio', name: 'set-thumb', id: `thumb-${v}`, value: v, onchange: async () => { bus.emit('ui:click'); if (v !== 'tilt') { phone.tilt.stop(); note.textContent = 'Slide, press or tilt'; return settings.set('thumb', v); } note.textContent = 'Checking the sensor'; const ok = await phone.tilt.start(); note.textContent = ok ? 'Turn the phone like a wheel' : 'This phone or page has no tilt sensor'; settings.set('thumb', ok ? 'tilt' : 'slide'); paintThumb(); } }));
  const swap = thumbs && h('button.swapbtn', { type: 'button', role: 'switch', 'aria-label': 'Swap sides: pedals on the left, steering on the right', onclick: () => { bus.emit('ui:click'); settings.set('swap', !settings.swap); paintThumb(); } }, ICONS.swap, 'Swap sides');
  const paintThumb = () => { thumbs?.forEach((r) => { r.checked = r.value === settings.thumb; }); swap?.setAttribute('aria-checked', settings.swap); };
  // Only in the Windows program: full screen or a window
  const screens = window.desktop && ['full', 'window'].map((v) => h('input', { type: 'radio', name: 'set-scr', id: `scr-${v}`, value: v, onchange: () => { window.desktop.setFullscreen(v === 'full'); bus.emit('ui:click'); } })), paintScreen = (on) => screens.forEach((r) => { r.checked = (r.value === 'full') === on; });
  window.desktop?.onFullscreen(paintScreen);
  // Speed numbers on the screen, for finding out why a device stutters
  const meterBtn = h('button.swapbtn', { type: 'button', role: 'switch', onclick: () => { bus.emit('ui:click'); settings.set('speed', !settings.speed); } }, 'Show speed'), paintMeter = () => meterBtn.setAttribute('aria-checked', settings.speed);
  const sync = () => { paintMeter(); window.desktop?.isFullscreen().then(paintScreen); paintThumb(); vol.sync(); steer.sync(); gfx.sync(); };
  const name = (icon, text, note, id) => h(id ? 'label.label' : 'span.label', id && { for: id }, icon, h('span', null, text, h('small', null, note)));
  const el = board('settings', 'Settings', [
    h('div.row', null, name(ICONS.sound, 'Volume', 'Engine, horn and hills', 'set-vol'), vol.input, vol.out),
    h('div.row', null, name(ICONS.wheel, 'Steering', 'Higher turns quicker', 'set-steer'), steer.input, steer.out),
    thumbs && h('div.row.thumbs', { role: 'radiogroup', 'aria-label': 'Steer with' }, h('span.label', null, ICONS.wheel, h('span', null, 'Steer with', note)), h('div.seg', { style: '--n:3' }, thumbs.map((r) => [r, h('label', { for: r.id }, NAMES[r.value])])), swap),
    h('div.row.toaround', null, name(ICONS.rain, 'Scenery', 'Light, weather, traffic'), btn('.line', null, 'Change the scenery', () => open('around'))),
    h('div.row.thumbs', { role: 'radiogroup', 'aria-label': 'Graphics quality' }, name(ICONS.picture, 'Graphics', 'Auto keeps it smooth'), gfx.el, meterBtn),
    screens && h('div.row', { role: 'radiogroup', 'aria-label': 'Screen' }, name(ICONS.screen, 'Screen', 'F11 switches any time'), h('div.seg', { style: '--n:2' }, screens.map((r) => [r, h('label', { for: r.id }, r.value === 'full' ? 'Full screen' : 'Window')]))),
  ], [btn('.text', null, 'Reset to defaults', () => { bus.emit('ui:click'); settings.reset(); sync(); }), btn('.line', ICONS.help, 'Show controls', () => open('help')), btn('.go', null, 'Done', close)]);
  bus.on('settings', () => { if (el.parentNode) sync(); });
  return { el, sync };
}

// ---------------------------------------------------------------- Controls: the keys drawn where the fingers find them
export function createHelp(_, open, close) {
  const cap = (k, label, cls = '') => h(`span.cap${cls}`, null, h('kbd', null, k), h('em', null, label));
  const pad = (top, left, down, right, title) => h('div.pad', null, h('div', null, cap(top, 'Go')), h('div', null, cap(left, 'Left'), cap(down, 'Brake'), cap(right, 'Right')), h('p', null, title));
  const rows = [['Horn', 'H'], ['Camera', 'C'], ['Photo mode', 'F'], ['Back on road', 'T'], ['Reverse gear', 'R'], ['Pause', 'Esc'], ['Sound', 'M']];
  const touch = [['Steer', 'Slide your thumb. Arrows, tilt and swapped sides are in Settings'], ['Go and stop', 'Pedals under your other thumb'], ['Boost', 'Hold the bolt, or slide up from Go'], ['Reverse', 'Hold the brake after you stop'], ['Handbrake', 'The round button swings the tail']];
  return { el: board('help', 'How to drive', [
    h('div.keyboard.pc', null, pad('W', 'A', 'S', 'D', 'Drive'), pad('↑', '←', '↓', '→', 'or the arrows'),
      h('div.big2', null, h('div.boostkey', null, h('kbd', null, 'Shift'), h('span', null, h('b', null, 'Boost'), 'Hold it to pull past slow traffic')), h('div.boostkey.plain', null, h('kbd', null, 'Space'), h('span', null, h('b', null, 'Handbrake'), 'Swing the tail in a hairpin')))),
    h('div.small2.pc', null, rows.map(([t, k]) => h('span', null, h('kbd', null, k), t))),
    h('dl.keylist.phone', null, touch.map(([t, d]) => h('div', null, h('dt', null, t), h('dd', null, d)))),
    h('ul.tips', null, h('li', null, ICONS.road, 'Keep left, and brake before the bend, not in it.'), h('li', null, ICONS.boost, 'Overtakes and near misses refill your boost.'), h('li', null, ICONS.paw, 'Animals cross. Stop, wait, and never honk at elephants.')),
  ], [h('p.note.pc', null, 'Gamepad works too: stick, triggers, right bumper to boost.'), !window.desktop && h('a.privacy', { href: `${SITE}privacy.html`, target: '_blank', rel: 'noopener' }, 'Privacy policy'), btn('.go', null, 'Done', close)]) };
}

// ---------------------------------------------------------------- Finish: the milestone at 0 km
/** A button that shows only its picture when there is little room */
export const mini = (b) => { const t = b.lastChild; b.append(h('span', null, t.textContent)); t.remove(); b.classList.add('mini'); b.title = b.textContent; b.setAttribute('aria-label', b.textContent); return b; };
/** What the ride paid: the sum, then where it came from */
export const earnings = (r) => (r.coins ? [h('b', null, ICONS.coin, `+${r.coins.toLocaleString('en-IN')}`), h('ul', null, (r.earned || []).map(([n, c]) => h('li', null, n, h('i', null, c.toLocaleString('en-IN')))))] : []);
/** The one thing to do better for the next star. Same rule as main.js */
export function nextStar(r) {
  const par = VEHICLES[r.vehicle]?.par; if (!par || r.stars >= 3) return '';
  if (r.stars < 2) return `Next star: reach the top in ${clock(par * 1.2)}`;
  return r.time >= par ? `Third star: reach the top in ${clock(par)}${r.hits > 3 ? ', with 3 hits at most' : ''}` : 'Third star: 3 hits at most';
}
export function createFinish(ctx) {
  const { bus, state } = ctx;
  const go = (cmd) => () => { bus.emit('ui:click'); bus.emit(cmd); };
  const time = h('b.big'), flag = h('p.flagline'), best = h('dd'), hits = h('dd'), top = h('dd'), over = h('dd'), beasts = h('p.beasts'), won = h('div.pays'), aim = h('p.aim');
  const stars = h('div.stars', { role: 'img' }, ICONS.star, ICONS.star, ICONS.star);
  const shareBtn = mini(btn('.line', ICONS.share, 'Share', share)), shareText = shareBtn.lastChild;
  const el = h('section.board.finish', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'finish-title', tabindex: '-1' },
    GABLE, h('header', null, h('h2', { id: 'finish-title' }, 'Ponmudi', h('span.ml', { lang: 'ml' }, 'പൊന്മുടി')), stars), h('i.kasavu'),
    h('div.body', null, h('div.score', null, time, flag, aim),
      h('dl.facts', null, h('div', null, h('dt', null, 'Best'), best), h('div', null, h('dt', null, 'Overtakes'), over), h('div', null, h('dt', null, 'Hits'), hits), h('div', null, h('dt', null, 'Top speed'), top)), won, beasts),
    h('footer', null, btn('.go', ICONS.retry, 'Ride again', go('cmd:restart')), btn('.line.homeward', ICONS.home, 'Main menu', go('cmd:home')), btn('.line', ICONS.play, 'Replay', go('cmd:replay')), mini(btn('.line', ICONS.picture, 'Photo', go('cmd:photo'))), shareBtn));

  async function share() {
    bus.emit('ui:click'); const r = state.result; if (!r) return;
    const local = !!window.desktop || /^(localhost|127\.|\[::1)/.test(location.hostname), url = local ? undefined : /androidplatform\.net$/.test(location.hostname) ? SITE : location.origin + location.pathname;
    const text = `I took the ${VEHICLES[state.vehicle].label} up Ponmudi's 22 hairpins in ${clock(r.time, true)}. ${r.stars} of 3 stars, ${r.hits === 1 ? '1 hit' : `${r.hits} hits`}.`;
    const say = (t) => { shareText.textContent = t; shareBtn.classList.add('said'); setTimeout(() => { shareText.textContent = 'Share'; shareBtn.classList.remove('said'); }, 2200); };
    try {
      if (navigator.share) { await navigator.share({ title: 'Ponmudi: 22 Hairpins', text, url }); return; }
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text); say('Copied');
    } catch (e) { if (e?.name !== 'AbortError') say('Could not share'); }
  }

  return { el, fill() {
    const r = state.result; if (!r) return;
    time.textContent = clock(r.time, true); flag.textContent = r.eased ? `${r.easedBest ? 'Best with easier settings' : `${clock(r.time - r.best, true)} behind your best with easier settings`}. Not on the leaderboard` : r.isBest ? `Best ${VEHICLES[state.vehicle].label} time so far` : `${clock(r.time - r.best, true)} behind your best`;
    el.classList.toggle('record', !!r.isBest);
    best.textContent = clock(r.best, true); hits.textContent = r.hits; over.textContent = r.overtakes || 0; { const m = Object.entries(r.wild || {}); beasts.textContent = m.length ? `Met on the way: ${m.map(([k]) => WILD[k]?.name.toLowerCase()).filter(Boolean).join(', ')}` : ''; } top.textContent = `${kmh(r.topSpeed)} km/h`;
    won.replaceChildren(...earnings(r)); aim.textContent = nextStar({ vehicle: state.vehicle, ...r });
    stars.setAttribute('aria-label', `${r.stars} of 3 stars`); [...stars.children].forEach((s, i) => { s.classList.toggle('won', i < r.stars); s.style.setProperty('--i', i); });
  } };
}
