// Thumb controls. Writes ctx.input.touch { active, steer (+ = left), digital, throttle, brake, hand, horn, boost }.
// Three ways to steer (settings.thumb): slide a wheel, press two arrows, or tilt the phone.
// Each control captures its own pointer, so any mix of fingers works and a finger may slide off the button.
import { ICONS } from './icons.js';
import { h } from './dom.js';

export function createTouch(ctx, phone) {
  const t = ctx.input.touch, held = new Map(); // element -> { id, up }

  function hold(el, down, move, up) {
    const end = (e) => { const p = held.get(el); if (!p || (e && e.pointerId !== p.id)) return; held.delete(el); el.classList.remove('held'); up(); };
    el.addEventListener('pointerdown', (e) => {
      if (held.has(el) || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      held.set(el, { id: e.pointerId, up: end }); el.classList.add('held'); down(e);
    });
    if (move) el.addEventListener('pointermove', (e) => { if (held.get(el)?.id === e.pointerId) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Steering: the neutral point is wherever the thumb lands, so there is nothing to aim for.
  const wheel = h('div.wheel', { 'aria-hidden': 'true' },
    '<svg viewBox="0 0 64 64"><g fill="none" stroke="currentColor"><circle cx="32" cy="32" r="27" stroke-width="7"/><path d="M8 28h48M32 34v24" stroke-width="7"/></g><circle cx="32" cy="31" r="8" fill="currentColor"/></svg>');
  const pad = h('div.steer', { 'aria-label': 'Steering. Slide sideways', role: 'slider', 'aria-valuemin': -100, 'aria-valuemax': 100, 'aria-valuenow': 0 }, h('i.lt'), h('i.rt'), wheel);
  const zone = h('div.steerzone', null, pad);
  let x0 = 0, reach = 70;
  const steer = (v) => {
    // A little softer near the middle, full lock at the end of the track
    t.steer = -Math.sign(v) * Math.pow(Math.abs(v), 1.35); wheel.style.transform = `translateX(${(v * reach).toFixed(1)}px) rotate(${(v * 100).toFixed(0)}deg)`;
  };
  hold(zone, (e) => { reach = (pad.clientWidth - wheel.clientWidth) / 2 - 6; x0 = e.clientX; steer(0); },
    (e) => { let d = e.clientX - x0; if (Math.abs(d) > reach) { x0 = e.clientX - Math.sign(d) * reach; d = Math.sign(d) * reach; } steer(d / reach); },
    () => steer(0));

  // Two arrows instead of the wheel. One thumb can rock between them without lifting
  const arrows = h('div.arrows', { 'aria-label': 'Steering arrows' }, h('i.lt'), h('i.rt')); let side = 0;
  const lean = (e) => { const r = arrows.getBoundingClientRect(), s = e.clientX < r.left + r.width / 2 ? -1 : 1; if (s === side) return; side = s; t.steer = -s; arrows.dataset.on = s < 0 ? 'l' : 'r'; };
  hold(arrows, lean, lean, () => { side = 0; t.steer = 0; delete arrows.dataset.on; });
  const level = h('div.level', { 'aria-hidden': 'true' }, h('i'));

  const pedal = (cls, label, icon, name) => { const el = h(`button.pedal.${cls}`, { type: 'button', 'aria-label': label, tabindex: -1 }, icon); hold(el, () => { t[name] = name === 'horn' || name === 'boost' ? true : 1; }, null, () => { t[name] = name === 'horn' || name === 'boost' ? false : 0; }); return el; };
  const grip = '<svg viewBox="0 0 40 60" aria-hidden="true"><g fill="currentColor"><rect x="4" y="8" width="32" height="5" rx="2"/><rect x="4" y="18" width="32" height="5" rx="2"/><rect x="4" y="28" width="32" height="5" rx="2"/><rect x="4" y="38" width="32" height="5" rx="2"/><rect x="4" y="48" width="32" height="5" rx="2"/></g></svg>';
  const gas = pedal('gas', 'Accelerate', grip, 'throttle'); gas.append(h('span', null, 'Go'));
  const brake = pedal('brake', 'Brake, hold to reverse', grip, 'brake'); brake.append(h('span', null, 'Brake'));
  const hand = pedal('hand', 'Handbrake', '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="6.300"/><path d="M12 8.800v3.800M12 15.200v.1M4.300 5.800a10 10 0 0 0 0 12.400M19.700 5.800a10 10 0 0 1 0 12.400"/></g></svg>', 'hand');
  const horn = pedal('horn', 'Horn', ICONS.horn, 'horn');

  const boost = pedal('nitro', 'Boost', ICONS.boost, 'boost');

  // The gas thumb can slide up onto the bolt or across to the brake without lifting
  const over = (el, e, m = 6) => { const r = el.getBoundingClientRect(); return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; }, lit = (el, on) => { if (!held.has(el)) el.classList.toggle('held', on); };
  gas.addEventListener('pointermove', (e) => { if (held.get(gas)?.id !== e.pointerId) return; const b = over(boost, e), s = !b && over(brake, e); if (!held.has(boost)) { t.boost = b; lit(boost, b); } if (!held.has(brake)) { t.brake = s ? 1 : 0; lit(brake, s); } t.throttle = s ? 0 : 1; gas.classList.toggle('held', !s); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) gas.addEventListener(n, () => { if (!held.has(boost)) { t.boost = false; lit(boost, false); } if (!held.has(brake)) { t.brake = 0; lit(brake, false); } });

  const el = h('section.touch', { 'aria-label': 'Touch controls' }, zone, arrows, level, horn, boost, hand, h('div.pedals', null, brake, gas));
  let mode = ''; function setMode(m) { if (m === 'tilt' && !phone?.tilt?.live) m = 'slide'; mode = m; el.dataset.steer = m; t.digital = m === 'arrows'; t.steer = 0; }
  setMode(ctx.settings.thumb); ctx.bus.on('settings', (e) => { if (e.key === 'thumb') setMode(e.value); });
  // Tilt was chosen on an earlier day: start listening again with the first tap
  if (ctx.settings.thumb === 'tilt' && phone?.tilt) addEventListener('pointerup', () => phone.tilt.start().then((ok) => { if (ok && ctx.settings.thumb === 'tilt') setMode('tilt'); }), { once: true });
  const release = () => { for (const [, p] of [...held]) p.up(); t.steer = 0; t.throttle = 0; t.brake = 0; t.horn = false; t.boost = false; t.hand = 0; };
  addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  let last = -1; return { el, release,
    /** once per frame */ update() { if (mode !== 'tilt' || !t.active) return; const v = phone.tilt.value; t.steer = -Math.sign(v) * Math.abs(v) ** 1.2; level.style.setProperty('--v', v.toFixed(3)); },
    fuel(f) { f = Math.round(f * 50) / 50; if (f !== last) { last = f; boost.style.setProperty('--f', f); } }, setActive(on) { if (!on) release(); t.active = on; } };
}
