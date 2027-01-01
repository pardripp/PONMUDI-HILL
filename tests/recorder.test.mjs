// A recorded run must come back where it was, when it was, also after being saved as text.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createRecorder, packTrack, unpackTrack } from '../src/modes/recorder.js';
import { makeGame, crudeHuman, DT } from '../src/sim/tests/harness.mjs';

const g = makeGame({ vehicle: 'bullet', s: 1500 }), rec = createRecorder(), me = crudeHuman(g), truth = []; rec.start({ vehicle: 'bullet', mode: 'climb', dir: 1 });
g.run(60, (t) => { me(); g.core.publish(1); const p = g.state.player; rec.add(t, p); if (Math.round(t / DT) % 37 === 0) truth.push({ t, x: p.x, y: p.y, z: p.z, h: p.heading, s: p.s, u: p.speed }); });
const track = rec.stop();
const off = (tr) => Math.max(...truth.filter((q) => q.t < tr.duration).map((q) => { const p = tr.at(q.t, {}); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); }));
test('a minute of riding is on the track', () => { assert.ok(track.duration > 59.8); assert.equal(rec.last, track); assert.ok(track.n > 1000 && track.n < 1500, `${track.n}`); });
test('poses come back within a few centimetres', () => assert.ok(off(track) < 0.08, `${off(track)}`));
test('also after saving and loading', () => { const text = packTrack(track), b = unpackTrack(text); assert.ok(b); assert.ok(off(b) < 0.15, `${off(b)}`); assert.equal(b.vehicle, 'bullet'); assert.ok(Math.abs(b.duration - track.duration) < 0.001); assert.ok(text.length < 16000, `${text.length}`); });
test('timeAt answers when a place was reached', () => { const q = truth[Math.floor(truth.length * 0.7)]; assert.ok(Math.abs(track.timeAt(q.s) - q.t) < 0.3); assert.ok(Number.isNaN(track.timeAt(6800))); });
test('jumping back in time works', () => { const a = track.at(40, {}).x; track.at(5, {}); assert.equal(track.at(40, {}).x, a); });
test('damaged text gives null', () => { const t = packTrack(track); assert.equal(unpackTrack(t.slice(0, -40)), null); assert.equal(unpackTrack('x'), null); assert.equal(unpackTrack(''), null); });
