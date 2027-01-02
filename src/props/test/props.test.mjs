// Every prop builds, is made of a real surface, sits where it should and stays light enough for a phone.
// node --import ./src/nature/test/three-hook.mjs --test src/props/test/props.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const { PROPS, FEEL, propArt, ART_SIZE } = await import('../art.js'), M = await import('../make.js');

test('every surface is painted and none is flat', () => {
  const art = propArt(), N = ART_SIZE * ART_SIZE * 4;
  PROPS.forEach((name) => { const px = art[name]; assert.equal(px.length, N); let lo = 255, hi = 0; for (let i = 0; i < N; i += 4) { const v = px[i + 1]; if (v < lo) lo = v; if (v > hi) hi = v; } assert.ok(hi - lo > 8, `${name} is flat (${lo}..${hi})`); assert.ok(FEEL[name] !== undefined, `${name} has no feel`); });
});

const all = [['bowl', () => M.bowl(false), 6000], ['golden bowl', () => M.bowl(true), 6000], ['stop pole', M.stopPole, 3000], ['pillar lamp', M.pillarLamp, 6000], ['bamboo pole', () => M.bambooPole(3.4), 3000]];
for (const [n, o] of [['token', M.TOKEN], ['hanging', M.HANGING], ['load', M.LOAD], ['carried', M.CARRY]]) for (const k in o) for (let i = 0; i < 4; i++) all.push([`${n} ${k} ${i}`, () => o[k](i), 9000]);
test('every prop builds clean', () => {
  for (const [name, make, most] of all) {
    const g = make(); assert.ok(g?.attributes?.position, `${name} makes no geometry`); const { position: P, normal: N } = g.attributes; assert.ok(N, `${name} has no normals`);
    for (const k in g.attributes) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail(`${name}: bad number in ${k}`); }
    const tris = (g.index ? g.index.count : P.count) / 3; assert.ok(tris > 10 && tris <= most, `${name} has ${tris} triangles, limit ${most}`);
    g.computeBoundingBox(); const s = g.boundingBox, d = Math.max(s.max.x - s.min.x, s.max.y - s.min.y, s.max.z - s.min.z); assert.ok(d > 0.02 && d < 8, `${name} is ${d.toFixed(2)} m`);
    if (M.CARRY[name.split(' ')[1]]) assert.equal(make(), g, `${name} should be made once and shared`);
  }
});
