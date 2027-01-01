// The server rules, tried on a real Postgres: node --test online/dev/server.test.mjs
import test, { after } from 'node:test'; import assert from 'node:assert/strict';
import { openDb, HAVE_PG } from './db.mjs'; import { VEHICLES } from '../../src/core/config.js';
if (!HAVE_PG) { test('server rules', { skip: 'Postgres is not installed here' }, () => {}); } else {
  const db = await openDb(); after(() => db.close());
  const A = await db.user('a@x'), B = await db.user('b@x'), C = await db.user('c@x'), D = await db.user('d@x'), E = await db.user('e@x');
  const no = (p, why) => assert.rejects(p, (e) => { assert.match(e.message, why); return true; });
  const ride = async (u, v, sec, hits = 0) => { const id = await db.call(u, 'pm_ride_start', { vehicle: v }); await db.sql(`update ponmudi.open_rides set started_at = now() - interval '${sec + 3} seconds' where id = '${id}'`); return db.call(u, 'pm_ride_finish', { ride: id, ms: Math.round(sec * 1000), hits }); };

  test('every vehicle in the game has a board, with the same par', async () => { const t = JSON.parse(await db.sql('select json_object_agg(id, par) from ponmudi.vehicles')); assert.deepEqual(t, Object.fromEntries(Object.entries(VEHICLES).map(([k, v]) => [k, v.par]))); });
  test('nothing is readable directly, signed in or not', async () => { for (const u of [A, null]) for (const t of ['players', 'saves', 'rides', 'clubs', 'reports']) await no(db.as(u, `select * from ponmudi.${t}`), /permission denied/); await no(db.as(A, 'select ponmudi.leave_club(auth.uid())'), /permission denied/); for (const f of ['pm_me', 'pm_save_get', 'pm_club', 'pm_race_create', 'pm_delete_me', 'pm_club_leave']) await no(db.call(null, f), /permission denied/); });
  test('a new player gets a made-up name, and can change it', async () => {
    const me = await db.call(A, 'pm_me'); assert.match(me.name, /^\w+ \w+ \d{3}$/); assert.equal((await db.call(A, 'pm_me')).name, me.name);
    assert.equal(await db.call(A, 'pm_rename', { new_name: '  Anu   K ' }), 'Anu K'); for (const ok of ['Akshit', 'അനു', 'Nandi 7', 'Kunnamkulam']) assert.equal(await db.call(A, 'pm_rename', { new_name: ok }), ok);
    await no(db.call(A, 'pm_rename', { new_name: 'ab' }), /name_length/); await no(db.call(A, 'pm_rename', { new_name: 'x'.repeat(17) }), /name_length/); await no(db.call(A, 'pm_rename', { new_name: '<b>hey</b>' }), /name_letters/); await no(db.call(A, 'pm_rename', { new_name: '12345' }), /name_letters/); await no(db.call(A, 'pm_rename', { new_name: 'F.u_c-k off' }), /name_rude/); await no(db.call(A, 'pm_rename', { new_name: 'sh1t 5hit shit' }), /name_rude/); await db.call(A, 'pm_rename', { new_name: 'Anu' });
  });
  test('progress: an old copy never overwrites a newer one', async () => {
    assert.deepEqual(await db.call(A, 'pm_save_get'), { rev: 0, data: null }); assert.deepEqual(await db.call(A, 'pm_save_put', { base: 0, data: { n: 1 } }), { ok: true, rev: 1 });
    assert.deepEqual(await db.call(A, 'pm_save_put', { base: 0, data: { n: 9 } }), { ok: false, rev: 1, data: { n: 1 } }); assert.deepEqual(await db.call(A, 'pm_save_put', { base: 1, data: { n: 2 } }), { ok: true, rev: 2 }); assert.equal((await db.call(A, 'pm_save_put', { base: 1, data: { n: 3 } })).ok, false);
    assert.deepEqual(await db.call(B, 'pm_save_get'), { rev: 0, data: null }); await no(db.call(A, 'pm_save_put', { base: 2, data: { x: 'y'.repeat(310000) } }), /save_size/); await no(db.call(A, 'pm_save_put', { base: 2, data: [1] }), /save_size/);
  });
  test('rides: only real ones count', async () => {
    const id = await db.call(A, 'pm_ride_start', { vehicle: 'bullet' }); await no(db.call(B, 'pm_ride_finish', { ride: id, ms: 500000, hits: 0 }), /ride_unknown/); await no(db.call(A, 'pm_ride_finish', { ride: id, ms: 500000, hits: 0 }), /ride_time/);
    await no(ride(A, 'bullet', 200), /ride_time/); await no(db.call(A, 'pm_ride_start', { vehicle: 'rocket' }), /vehicle/);
    const r = await ride(A, 'bullet', 500); assert.deepEqual(r, { points: 220, rank: 1, best: true }); const again = await ride(A, 'bullet', 600, 2); assert.equal(again.best, false); assert.equal(again.rank, 1);
    const b = await ride(B, 'bullet', 480); assert.equal(b.rank, 1); const c = await ride(C, 'bullet', 2000, 5); assert.deepEqual(c, { points: 100, rank: 3, best: true });
    const one = await db.call(A, 'pm_ride_start', { vehicle: 'bullet' }); await db.sql(`update ponmudi.open_rides set started_at = now() - interval '900 seconds' where id = '${one}'`); await db.call(A, 'pm_ride_finish', { ride: one, ms: 800000, hits: 0 }); await no(db.call(A, 'pm_ride_finish', { ride: one, ms: 800000, hits: 0 }), /ride_unknown/);
  });
  test('boards: order, own place, this week, and no account details', async () => {
    const t = await db.call(A, 'pm_board', { vehicle: 'bullet' }); assert.deepEqual(t.rows.map((r) => r.ms), [480000, 500000, 2000000]); assert.deepEqual(t.mine, { place: 2, ms: 500000 }); assert.equal(t.rows[1].me, true); assert.deepEqual(Object.keys(t.rows[0]).sort(), ['id', 'me', 'ms', 'name', 'place', 'up']);
    await db.sql(`update ponmudi.rides set at = now() - interval '8 days' where player = '${B}'`); assert.deepEqual((await db.call(A, 'pm_board', { vehicle: 'bullet', span: 'week' })).rows.map((r) => r.ms), [500000, 2000000]); const out = await db.call(null, 'pm_board', { vehicle: 'bullet' }); assert.equal(out.mine, null); assert.equal(out.rows.length, 3); assert.ok(out.rows.every((r) => r.me === false));
    assert.deepEqual(await db.call(A, 'pm_board', { vehicle: 'kaadan' }), { total: 0, rows: [], mine: null }); assert.equal((await db.call(A, 'pm_board', { vehicle: 'bullet', span: 'club' })).total, 0);
  });
  test('clubs: join, score, remove, hand over, close', async () => {
    assert.equal(await db.call(A, 'pm_club'), null); const k = await db.call(A, 'pm_club_create', { name: 'Ponmudi Riders' }); assert.equal(k.owner, true); assert.match(k.code, /^[A-Z2-9]{8}$/); await no(db.call(A, 'pm_club_create', { name: 'Another' }), /club_already/); await no(db.call(B, 'pm_club_create', { name: 'PONMUDI riders' }), /club_taken/); await no(db.call(B, 'pm_club_join', { code: 'NOPE2345' }), /club_unknown/);
    await db.call(B, 'pm_club_join', { code: ` ${k.code.toLowerCase()} ` }); await db.call(C, 'pm_club_join', { code: k.code }); let m = await db.call(B, 'pm_club'); assert.equal(m.points, 0, 'rides before joining do not count'); for (let i = 0; i < 12; i++) await ride(B, 'ksrtc', 690); m = await db.call(B, 'pm_club'); assert.equal(m.points, 2200, 'best ten only'); assert.equal(m.members[0].rides, 12); const t = await db.call(C, 'pm_club_table'); assert.equal(t[0].points, 2200); assert.equal(t[0].members, 3); assert.equal(t[0].mine, true); assert.equal((await db.call(A, 'pm_board', { vehicle: 'ksrtc', span: 'club' })).total, 1);
    await no(db.call(B, 'pm_club_remove', { member: C }), /club_owner/); const after = await db.call(A, 'pm_club_remove', { member: C }); assert.equal(after.members.length, 2); assert.notEqual(after.code, k.code); await no(db.call(C, 'pm_club_join', { code: k.code }), /club_unknown/);
    await db.call(A, 'pm_club_leave'); assert.equal((await db.call(B, 'pm_club')).owner, true); await db.call(B, 'pm_club_leave'); assert.equal(await db.sql('select count(*) from ponmudi.clubs'), '0');
  });
  test('race rooms: four seats, members only', async () => {
    const r = await db.call(A, 'pm_race_create'); assert.match(r.code, /^[A-Z2-9]{5}$/); for (const u of [B, C, D]) await db.call(u, 'pm_race_join', { code: r.code.toLowerCase() }); await no(db.call(E, 'pm_race_join', { code: r.code }), /race_full/); assert.equal((await db.call(D, 'pm_race_join', { code: r.code })).players.length, 4); await no(db.call(E, 'pm_race', { code: r.code }), /race_unknown/);
    const say = (u, topic) => db.as(u, `set realtime.topic = '${topic}'; insert into realtime.messages (topic, extension) values ('${topic}', 'broadcast');`), hear = (u) => db.as(u, `set realtime.topic = 'race:${r.code}'; select count(*) from realtime.messages`);
    await say(B, `race:${r.code}`); await no(say(E, `race:${r.code}`), /row-level security/); await no(say(B, 'race:OTHER'), /row-level security/); assert.equal(await hear(C), '1'); assert.equal(await hear(E), '0'); assert.equal(await hear(null), "0");
    await db.call(B, 'pm_race_leave'); assert.equal(await hear(B), '0'); await db.call(A, 'pm_race_leave'); await no(db.call(C, 'pm_race', { code: r.code }), /race_unknown/);
  });
  test('three reports hide a name', async () => { for (const u of [B, B, C]) await db.call(u, 'pm_report', { kind: 'player', target: A }); assert.equal((await db.call(A, 'pm_me')).hidden, false); await db.call(A, 'pm_report', { kind: 'player', target: A }); await db.call(D, 'pm_report', { kind: 'player', target: A }); assert.equal((await db.call(A, 'pm_me')).hidden, true); const n = (await db.call(B, 'pm_board', { vehicle: 'bullet' })).rows.find((r) => r.id === A).name; assert.equal(n, 'Driver'); });
  test('deleting an account leaves nothing behind', async () => { const k = await db.call(B, 'pm_club_create', { name: 'Two of us' }); await db.call(C, 'pm_club_join', { code: k.code }); await db.call(B, 'pm_delete_me'); assert.equal((await db.call(C, 'pm_club')).owner, true); for (const t of ['rides', 'bests', 'saves', 'club_members', 'racers', 'open_rides']) assert.equal(await db.sql(`select count(*) from ponmudi.${t} where player = '${B}'`), '0', t); assert.equal(await db.sql(`select count(*) from auth.users where id = '${B}'`), '0'); });
}
