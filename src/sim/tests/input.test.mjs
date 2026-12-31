// Keys must always answer and never stick.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createInput } from '../input.js'; import { createBus } from '../../core/bus.js';

function rig(mode = 'ride') {
  const win = new EventTarget(), doc = new EventTarget(); doc.hidden = false; const bus = createBus(), state = { mode }, input = { touch: { active: false, steer: 0, throttle: 0, brake: 0, horn: false } }, cmds = []; let pads = [];
  for (const c of ['start', 'camera', 'reverse', 'respawn', 'pause', 'resume']) bus.on('cmd:' + c, () => cmds.push(c));
  const I = createInput({ bus, state, input, win, doc, nav: { getGamepads: () => pads } });
  const key = (type, code, more = {}) => { const e = new Event(type, { cancelable: true }); Object.assign(e, { code, repeat: false }, more); win.dispatchEvent(e); return e; };
  const setMode = (m) => { const prev = state.mode; state.mode = m; bus.emit('mode', { mode: m, prev }); };
  return { win, doc, bus, state, input, cmds, I, down: (c, m) => key('keydown', c, m), up: (c) => key('keyup', c), get: () => I.sample(), setMode, pads: (p) => { pads = p; } };
}

test('WASD and arrows', () => {
  const r = rig(); for (const [c, f, v] of [['KeyW', 'throttle', 1], ['ArrowUp', 'throttle', 1], ['KeyS', 'brake', 1], ['ArrowDown', 'brake', 1], ['KeyA', 'steer', 1], ['ArrowLeft', 'steer', 1], ['KeyD', 'steer', -1], ['ArrowRight', 'steer', -1], ['Space', 'handbrake', 1], ['KeyH', 'horn', true]]) { const e = r.down(c); assert.equal(r.get()[f], v, c); assert.ok(e.defaultPrevented); r.up(c); assert.ok(!r.get()[f], c + ' released'); }
  r.down('KeyA'); r.down('KeyD'); assert.equal(r.get().steer, -1, 'last key wins'); r.up('KeyD'); assert.equal(r.get().steer, 1);
});
test('no stuck keys: blur, hidden tab, pause, mode change', () => {
  const zero = (r) => { const i = r.get(); assert.deepEqual([i.steer, i.throttle, i.brake, i.handbrake, i.horn], [0, 0, 0, 0, false]); };
  const press = (r) => { for (const c of ['KeyW', 'KeyA', 'Space', 'KeyH']) r.down(c); };
  let r = rig(); press(r); r.win.dispatchEvent(new Event('blur')); zero(r); press(r); r.doc.hidden = true; r.doc.dispatchEvent(new Event('visibilitychange')); zero(r);
  press(r); r.setMode('paused'); zero(r); r.setMode('ride'); zero(r); r.down('KeyW', { repeat: true }); assert.equal(r.get().throttle, 1, 'a key still held after resuming works again');
  for (const m of ['finished', 'menu', 'demo']) { r = rig(); press(r); r.setMode(m); zero(r); }
  r = rig('countdown'); r.down('KeyW'); r.setMode('ride'); assert.equal(r.get().throttle, 1, 'W held through 3-2-1 counts');
});
test('random mashing always ends clean', () => {
  const r = rig(), codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyH']; let x = 1; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, held = new Set();
  for (let i = 0; i < 5000; i++) { const c = codes[(rnd() * codes.length) | 0]; if (rnd() < 0.5) { r.down(c, { repeat: held.has(c) }); held.add(c); } else { r.up(c); held.delete(c); } const g = r.get(); assert.equal(g.throttle, held.has('KeyW') || held.has('ArrowUp') ? 1 : 0); } for (const c of codes) r.up(c); const g = r.get(); assert.deepEqual([g.steer, g.throttle, g.brake, g.handbrake, g.horn], [0, 0, 0, 0, false]);
});
test('commands and what they leave alone', () => {
  const r = rig(); for (const c of ['KeyC', 'KeyR', 'Backspace', 'KeyT', 'Escape']) r.down(c); assert.deepEqual(r.cmds, ['camera', 'reverse', 'respawn', 'respawn', 'pause']); r.state.mode = 'paused'; r.down('KeyP'); assert.equal(r.cmds.at(-1), 'resume');
  assert.ok(!r.down('KeyW').defaultPrevented, 'menus keep their keys'); r.state.mode = 'ride'; assert.ok(!r.down('KeyR', { ctrlKey: true }).defaultPrevented, 'Ctrl+R still reloads'); assert.ok(!r.down('Tab').defaultPrevented); const n = r.cmds.length; r.down('KeyC', { repeat: true }); assert.equal(r.cmds.length, n);
});
test('any drive key takes the wheel in the demo', () => { for (const c of ['KeyW', 'ArrowLeft', 'Space', 'KeyS']) { const r = rig('demo'); r.down(c); assert.deepEqual(r.cmds, ['start']); } });
test('gamepad and touch', () => {
  const r = rig(), b = Array.from({ length: 17 }, () => ({ value: 0, pressed: false })), pad = { connected: true, axes: [-1, 0], buttons: b }; r.pads([null, pad]); r.I.poll(); r.I.poll(); assert.equal(r.get().steer, 1); b[7].value = 0.6; r.I.poll(); assert.equal(r.get().throttle, 0.6); b[3].pressed = true; r.I.poll(); r.I.poll(); assert.deepEqual(r.cmds, ['camera']);
  pad.axes[0] = 0.05; b[7].value = 0; r.I.poll(); assert.equal(r.get().steer, 0); r.pads([]); r.I.poll(); r.input.touch.active = true; r.input.touch.steer = -0.4; r.input.touch.brake = 1; assert.equal(r.get().steer, -0.4); assert.equal(r.get().brake, 1); r.down('KeyA'); assert.equal(r.get().steer, 1);
});
