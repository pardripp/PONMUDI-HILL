// The marks on the road never overlap, stay inside the ride, and every switch falls on a station so paint is never smeared.
import test from 'node:test'; import assert from 'node:assert'; import { route } from '../core/route.js';
import { MARKS, MARK_REACH, PAVED, markAt, pavedAt } from './road-plan.js'; import { STATIONS } from './stations.js';
test('marks and paving fit the road', () => {
  const st = new Set(STATIONS); MARKS.forEach((m, i) => { assert.ok(m.kind > 0 && Number.isInteger(m.s), `mark ${m.s}`); assert.ok(m.s - MARK_REACH > 0 && m.s + MARK_REACH < route.length); if (i) assert.ok(m.s - MARKS[i - 1].s > MARK_REACH * 2); assert.ok(st.has(m.s - MARK_REACH) && st.has(m.s + MARK_REACH)); assert.equal(markAt(m.s), m); assert.ok(!pavedAt(m.s)); });
  for (const [a, b] of PAVED) { assert.ok(b - a > 8 && st.has(a) && st.has(b)); assert.ok(pavedAt(a) && !pavedAt(b)); }
});
