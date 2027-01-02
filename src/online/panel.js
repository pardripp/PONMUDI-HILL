// What the player sees of the online part: the Online board (leaderboards, race, club, account), the challenge card, the
// gap to a rival while driving, and the extra lines on the finish board.
import { VEHICLES } from '../core/config.js';
import { board, btn } from '../ui/panels.js';
import { pic } from '../ui/menu.js';
import { ICONS } from '../ui/icons.js';
import { h, clock } from '../ui/dom.js';
import { APP } from '../core/device.js';

const svg = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`;
const FLAG = svg('<path d="M5.500 20.500v-16M5.500 5c4-2 8 2 13 0v9c-5 2-9-2-13 0"/>');
const FRIENDS = svg('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500c0-4 2.800-6 6.500-6s6.500 2 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 13.900c2.200.8 3.500 2.700 3.500 5.600"/>');
const GOOGLE = '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
const TABS = [['board', 'Leaderboards'], ['race', 'Race'], ['club', 'Club'], ['account', 'Account']], SITE = 'https://pardripp.github.io/PONMUDI-HILL/';
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`, mark = (ms) => clock(ms / 1000, true);

export function attachOnline(ctx, { root, menu, hud, panels, open, closeAll, close }) {
  const { bus, state, online } = ctx; if (!online?.challenge) return; const { challenge } = online, click = () => bus.emit('ui:click'), myName = () => online.profile?.name || '';

  // ---------------------------------------------------------------- a short note at the top
  const toast = h('div.onlinenote', { role: 'status' }); let toastT = 0; root.append(toast);
  const note = (t) => { toast.textContent = t; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 5000); }; bus.on('online:note', note);
  async function share(text, url, b) {
    click(); try { if (navigator.share) return await navigator.share({ title: 'Ponmudi: 22 Hairpins', text, url }); await navigator.clipboard.writeText(`${text} ${url}`); note('Copied. Paste it to your friend.'); } catch (e) { if (e?.name !== 'AbortError') note('Could not share'); } finally { b?.focus?.({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------- a friend's challenge
  const dareText = h('p'), darePic = h('img', { alt: '' }), dareTime = h('b.big');
  panels.dare = { el: board('dare', 'A challenge for you', [h('div.daretop', null, darePic, dareTime), dareText], [btn('.text', null, 'Not now', () => { challenge.drop(); close(); }), btn('.go', ICONS.play, 'Take it on', () => { click(); const c = challenge.target; closeAll(); if (!challenge.take()) { note(`Unlock the ${VEHICLES[c.vehicle].label} first, then open the link again.`); challenge.drop(); } })]), fill() {
    const c = challenge.target; if (!c) return; darePic.src = pic(c.vehicle); dareTime.textContent = clock(c.time, true); dareText.textContent = `${c.name || 'Your friend'} drove the ${VEHICLES[c.vehicle].label} up all 22 hairpins in this time. Can you beat it?`;
  } };
  const showDare = () => { if (challenge.target && !challenge.active && state.mode === 'menu') { closeAll(); open('dare'); } };

  // ---------------------------------------------------------------- while driving: how far ahead or behind
  const chip = h('div.rival', { role: 'status' }), chipA = h('b'), chipB = h('span'); chip.append(chipA, chipB); hud.el.append(chip); let chipT = 0; const dots = new Map(), rail = hud.el.querySelector('.rail');
  const gapText = (s) => `${Math.abs(s).toFixed(1)} s ${s <= 0 ? 'ahead' : 'behind'}`; const show = (a, b, good) => { chipA.textContent = a; chipB.textContent = b; chip.classList.toggle('good', good); chip.classList.add('on'); };
  bus.on('online:gap', (e) => show(gapText(e.gap), `${e.gap <= 0 ? 'of' : ''} ${e.name || 'your friend'}`.trim(), e.gap <= 0));
  bus.on('online:rival', (e) => state.mode !== 'finished' && note(`${e.name} finished ${nth(e.place)}`));
  function raceChip() {
    const { race } = online, t = race?.driving && state.mode === 'ride' ? race.table() : null; for (const [id, d] of dots) if (!t?.some((q) => q.id === id && q.run === 'drive')) { d.remove(); dots.delete(id); } if (!t) return false; const i = t.findIndex((q) => q.me), next = t[i - 1] || t[i + 1], span = ctx.route.finishS - ctx.route.startS;
    for (const q of t) if (!q.me && q.run === 'drive') { let d = dots.get(q.id); if (!d) { d = h('i.other', { title: q.name }); rail.append(d); dots.set(q.id, d); } d.style.setProperty('--at', Math.min(1, Math.max(0, (q.s - ctx.route.startS) / span)).toFixed(3)); }
    const m = next ? Math.round(Math.abs(next.s - t[i].s)) : 0; show(`${nth(i + 1)} of ${t.length}`, !next ? '' : next.run === 'done' ? `${next.name} has finished` : next.run === 'out' ? `${next.name} dropped out` : `${next.name} ${m} m ${next.s > t[i].s ? 'ahead' : 'behind'}`, i === 0); return true;
  }
  bus.on('mode', ({ mode, prev }) => { if (mode === 'menu' || mode === 'finished' || (mode === 'countdown' && prev !== 'paused')) chip.classList.remove('on'); });
  setInterval(raceChip, 500);

  // ---------------------------------------------------------------- finish board
  const line = h('p.onlineline', { role: 'status' }), places = h('ol.places'), fin = panels.finish.el, dareBtn = btn('.line', FLAG, 'Challenge', () => { const r = state.result; if (!r) return; share(`I took the ${VEHICLES[r.vehicle].label} up Ponmudi's 22 hairpins in ${clock(r.time, true)}. Can you beat me?`, online.link('c', challenge.pack(r, myName())), dareBtn); });
  fin.querySelector('.body').append(line, places); fin.querySelector('footer').append(dareBtn); const roomBtn = btn('.line', FLAG, 'Back to the race room', () => { click(); bus.emit('cmd:home'); tab = 'race'; open('online'); }); fin.querySelector('footer').append(roomBtn);
  const seatRow = (q, i) => h(`li${q.me ? '.me' : ''}`, null, h('span.n', null, q.run === 'done' ? nth(i + 1) : ''), h('b', null, q.name), h('span', null, VEHICLES[q.vehicle]?.label || ''), h('span.t', null, q.run === 'done' ? mark(q.ms) : q.run === 'out' ? 'Dropped out' : 'Driving'));
  function paintFinish() {
    const r = state.result; if (!r || state.mode !== 'finished') return; const v = challenge.verdict(r), s = online.ride?.result === r ? online.ride : null, out = [], room = online.race?.room, t = r.race && room ? (room.phase === 'drive' ? online.race.table() : room.last) : null;
    if (v !== null) out.push(v <= 0 ? `You beat ${challenge.target.name || 'your friend'} by ${Math.abs(v).toFixed(1)} s!` : `${challenge.target.name || 'Your friend'} is still ${v.toFixed(1)} s faster.`);
    if (s) out.push({ sending: 'Sending your time…', waiting: 'Waiting for the internet to send your time…', offline: 'You were offline, so this ride is not on the leaderboard.', failed: s.text || '', out: '', done: s.best ? `${nth(s.rank)} on the leaderboard. ${s.points} club points.` : `${s.points} club points. Your best time is ${nth(s.rank)}.` }[s.state]);
    line.textContent = out.filter(Boolean).join(' '); dareBtn.hidden = r.mode !== 'climb' || !!r.eased || !!t; roomBtn.hidden = !t; places.replaceChildren(...(t || []).map(seatRow));
  }
  bus.on('mode', ({ mode }) => { if (mode === 'finished') paintFinish(); });

  // ---------------------------------------------------------------- the Online board
  bus.on('online', ({ what }) => { if (what === 'challenge') showDare(); if (what === 'ride' || what === 'race') paintFinish(); if (what === 'joined' && state.mode === 'menu') menu.sync(); }); bus.on('mode', ({ mode }) => { if (mode === 'menu') setTimeout(showDare, 0); });
  if (!online.enabled) return;
  const { race, sync } = online; let tab = 'board', span = 'all', car = null, seq = 0;
  const body = h('div.online-tab'), radios = TABS.map(([v]) => h('input', { type: 'radio', name: 'online-tab', id: `ot-${v}`, value: v, onchange: () => { click(); tab = v; paint(true); } }));
  const el = board('online', 'Online', [h('div.seg', { style: '--n:4', role: 'radiogroup', 'aria-label': 'Online pages' }, radios.map((r, i) => [r, h('label', { for: r.id }, TABS[i][1])])), body], [btn('.go', null, 'Done', () => close())]);
  panels.online = { el, fill() { car ||= state.vehicle; paint(true); } };
  menu.el.querySelector('.corner').prepend(h('button.btn.small.slim', { type: 'button', onclick: () => open('online') }, FRIENDS, 'Online'));
  const isOpen = () => !!el.parentNode, p = (t, c = '') => h(`p${c}`, null, t), fail = (e) => p(e.message, '.warn');
  /** Runs a button's work once, and says what went wrong next to it */
  const work = (b, f) => async () => { click(); if (b.disabled) return; b.disabled = true; body.querySelector('.warn')?.remove(); try { await f(); paint(true); } catch (e) { b.after(fail(e)); } finally { b.disabled = false; } };
  const act = (cls, icon, label, f) => { const b = btn(cls, icon, label, () => b.run()); b.run = work(b, f); return b; };
  const seg = (name, items, now, pick) => h('div.seg', { style: `--n:${items.length}`, role: 'radiogroup' }, items.map(([v, t]) => { const id = `on-${name}-${v}`, r = h('input', { type: 'radio', name: `on-${name}`, id, value: v, onchange: () => { click(); pick(v); } }); r.checked = v === now; return [r, h('label', { for: id }, t)]; }));
  const field = (label, go, { max = 16, value = '', code = false } = {}) => { const i = h('input.text', { type: 'text', maxlength: max, value, 'aria-label': label, placeholder: label, autocomplete: 'off', autocapitalize: code ? 'characters' : 'words', spellcheck: 'false' }), b = act('.line', null, go[0], () => go[1](i.value.trim())); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') b.run(); }); return h('div.field', null, i, b); };
  const google = (why) => h('div.signin', null, p(why), h('button.google', { type: 'button', onclick: () => { click(); online.signIn(); } }, GOOGLE, 'Sign in with Google'), h('p.fine', null, 'Other players only see a name you choose, never your email or photo. ', h('a', { href: `${SITE}privacy.html`, target: '_blank', rel: 'noopener' }, 'Privacy policy')));
  const report = (kind, id, name) => { const b = btn('.text.flagit', null, 'Report', () => { click(); if (b.dataset.sure) { online.api.call('pm_report', { kind, target: id }).then(() => { b.replaceWith('Reported'); }, (e) => note(e.message)); } else { b.dataset.sure = '1'; b.textContent = 'Rude name?'; } }); b.setAttribute('aria-label', `Report the name ${name}`); return b; };

  const pages = {
    async board() {
      const list = h('ol.ranks'), mine = h('p.minerank'), head = [h('div.cars', { role: 'radiogroup', 'aria-label': 'Vehicle' }, Object.keys(VEHICLES).map((id) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === car), 'aria-label': VEHICLES[id].label, title: VEHICLES[id].label, onclick: () => { click(); car = id; paint(true); } }, h('img', { src: pic(id), alt: '' })))), seg('span', [['all', 'All time'], ['week', 'This week'], ['club', 'My club']], span, (v) => { span = v; paint(true); })];
      const loading = p('Loading…', '.quiet'); yieldTo([...head, loading]); if (span === 'club' && !online.signedIn) return [...head, google('Sign in and join a club to compare times with your friends.')];
      const t = await online.api.call('pm_board', { vehicle: car, span }, { open: true }); list.append(...t.rows.map((r) => h(`li${r.me ? '.me' : ''}`, null, h('span.n', null, r.place), h('b', null, r.name), r.up > 0 && h('span.up', { title: 'Garage upgrades' }, `+${r.up}`), !r.me && online.signedIn && report('player', r.id, r.name), h('span.t', null, mark(r.ms)))));
      mine.textContent = t.mine ? `You are ${nth(t.mine.place)} of ${t.total} with ${mark(t.mine.ms)}` : online.signedIn ? `No time of yours here yet. Finish a ride in the ${VEHICLES[car].label} while online.` : '';
      return [...head, mine, t.rows.length ? list : p(span === 'club' ? 'Nobody in your club has a time here yet.' : 'Nobody has a time here yet. You could be first.', '.quiet'), !online.signedIn && google('Sign in to put your own times on the board.')];
    },
    race() {
      if (!online.signedIn) return [google('Sign in to race up to three friends live. Each of you drives on your own phone or computer.')]; const room = race.room;
      if (!room) return [p('Race up to three friends live. One of you opens a race and sends the code to the others.'), h('div.two', null, act('.go', FLAG, 'Open a race', () => race.create()), field('Race code', ['Join', (v) => race.join(v)], { max: 5, code: true }))];
      if (room.phase === 'drive') return [p('This race is still going. You can join the next one.'), h('ol.places', null, race.table().map(seatRow)), act('.line', null, 'Leave the race', () => race.leave())];
      const me = race.me, url = online.link('race', room.code), seats = [...room.seats.values()], inv = btn('.line', ICONS.share, 'Invite', () => share(`Race me up Ponmudi! The code is ${room.code}.`, url, inv));
      return [room.last && h('div.lastrace', null, h('h3', null, 'Last race'), h('ol.places', null, room.last.map(seatRow))), h('div.code', null, h('span', null, 'Race code'), h('b', null, room.code), inv),
        h('ul.seats', null, seats.map((q) => h(`li${q.ready ? '.ready' : ''}`, null, q.vehicle ? h('img', { src: pic(q.vehicle), alt: VEHICLES[q.vehicle].label }) : h('i'), h('b', null, q.name), h('span', null, q.id === room.host ? 'Host' : ''), h('em', null, q.ready ? 'Ready' : 'Choosing')))),
        h('div.cars', { role: 'radiogroup', 'aria-label': 'Your vehicle' }, Object.keys(VEHICLES).filter(race.may).map((id) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === me.vehicle), 'aria-label': VEHICLES[id].label, onclick: () => { click(); race.vehicle(id); } }, h('img', { src: pic(id), alt: '' })))),
        h('div.two', null, btn(me.ready ? '.line' : '.go', null, me.ready ? 'Not ready' : 'I am ready', () => { click(); race.ready(!me.ready); }), race.isHost && (() => { const b = btn('.go', ICONS.play, 'Start the race', () => { click(); race.go(); }); b.disabled = !race.canGo; return b; })(), act('.text', null, 'Leave', () => race.leave())),
        p(room.link !== 'open' ? 'Connecting…' : seats.length < 2 ? 'Waiting for a friend to join.' : race.isHost ? (race.canGo ? 'Everyone who is ready will start together.' : 'You can start when you and at least one friend are ready.') : 'The host starts the race.', '.quiet')];
    },
    async club() {
      if (!online.signedIn) return [google('Sign in to start a club with your friends. Every ride earns points for the club, and the table starts fresh each Monday.')]; yieldTo([p('Loading…', '.quiet')]);
      const [k, t] = await Promise.all([online.api.call('pm_club'), online.api.call('pm_club_table')]), table = t.length ? [h('h3', null, 'Best clubs this week'), h('ol.ranks', null, t.map((c, i) => h(`li${c.mine ? '.me' : ''}`, null, h('span.n', null, i + 1), h('b', null, c.name), !c.mine && report('club', c.id, c.name), h('span.t', null, `${c.points} points`))))] : [];
      const invited = online.invite?.kind === 'club' ? online.invite.code : ''; if (!k) return [p('A club adds up the points its members earn each week. Ten rides each can count, so everyone matters.'), h('div.two', null, field('Club code', ['Join', async (v) => { await online.api.call('pm_club_join', { code: v }); online.invite = null; }], { max: 8, code: true, value: invited }), field('Name for a new club', ['Start a club', (v) => online.api.call('pm_club_create', { name: v })], { max: 24 })), ...table];
      const inv = btn('.line', ICONS.share, 'Invite', () => share(`Join my Ponmudi club, ${k.name}. The code is ${k.code}.`, online.link('club', k.code), inv)); let sure = false; const out = act('.text', null, 'Leave the club', async () => { if (!sure) { sure = true; out.lastChild.textContent = 'Tap again to leave'; throw Object.assign(new Error('Your points this week leave with you.')); } await online.api.call('pm_club_leave'); });
      return [h('div.code', null, h('span', null, k.name), h('b', null, `${k.points} points`), inv), p(`Club code ${k.code}. New week ${new Date(k.ends).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}.`, '.quiet'),
        h('ol.ranks', null, k.members.map((m, i) => h(`li${m.me ? '.me' : ''}`, null, h('span.n', null, i + 1), h('b', null, m.name), k.owner && !m.me && (() => { const b = btn('.text.flagit', null, 'Remove', () => { click(); if (b.dataset.sure) online.api.call('pm_club_remove', { member: m.id }).then(() => paint(true), (e) => note(e.message)); else { b.dataset.sure = '1'; b.textContent = 'Sure?'; } }); return b; })(), h('span.t', null, `${m.points} points, ${m.rides} ${m.rides === 1 ? 'ride' : 'rides'}`)))), ...table, out];
    },
    account() {
      if (!online.signedIn) return [google('Sign in to keep your coins, vehicles and best times on every device, and to play with friends. You can always play without it.')]; const who = online.profile;
      const say = { off: '', ask: '', busy: 'Saving your progress…', done: 'Your progress is saved to your account.', offline: 'No internet. Your progress is safe on this device and will be saved later.', failed: 'Your progress could not be saved just now. It is safe on this device.' }[sync.state]; let sure = false;
      const del = act('.text.danger', null, 'Delete my account', async () => { if (!sure) { sure = true; del.lastChild.textContent = 'Tap again to delete for good'; throw new Error('This removes your name, times, club place and saved progress from the server. Progress on this device stays.'); } await online.remove(); note('Your account has been deleted.'); });
      return [sync.stranger && h('div.ask', null, p('This device holds progress from another account. Add it to this account too?'), h('div.two', null, act('.go', null, 'Yes, add it', () => sync.accept()), act('.line', null, 'No, sign out', () => online.signOut()))),
        h('h3', null, 'Your name for other players'), who ? field('Your name', ['Save name', async (v) => { await online.rename(v); note('Name saved'); }], { value: who.name }) : p('Loading…', '.quiet'), who?.hidden && p('Players reported this name, so others see "Driver" for now.', '.quiet'), say && p(say, '.quiet'), h('div.two', null, act('.line', null, 'Sign out', () => online.signOut()), del)];
    },
  };
  let yieldTo = () => {};
  async function paint(force) {
    if (!isOpen() && !force) return; if (!force && body.contains(document.activeElement) && document.activeElement.matches('input[type=text]')) return; const n = ++seq, put = (kids) => { if (n !== seq) return; const label = body.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'); body.replaceChildren(...kids.flat().filter(Boolean)); if (label) body.querySelector(`[aria-label="${CSS.escape(label)}"]`)?.focus({ preventScroll: true }); };
    radios.forEach((r) => { r.checked = r.value === tab; }); yieldTo = put; try { put(await pages[tab]()); } catch (e) { put([fail(e), act('.line', ICONS.retry, 'Try again', async () => {})]); }
  }
  bus.on('online', ({ what }) => { if (what === 'account') paint(); if (what === 'sync' && tab === 'account') paint(); if (what === 'race' && tab === 'race') paint(); if (what === 'invite') invite(); });
  bus.on('online:back', () => { if (state.mode === 'menu') { if (!online.invite) tab = 'account'; if (!isOpen()) open('online'); else paint(true); invite(); } });
  async function invite() {
    const i = online.invite; if (!i || state.mode !== 'menu') return; tab = i.kind; if (!isOpen()) { closeAll(); open('online'); } else paint(true); if (i.kind !== 'race' || !online.signedIn) return;
    online.invite = null; try { await race.join(i.code); } catch (e) { note(e.message); } paint(true);
  }
  bus.on('ready', () => { if (sync.stranger) { tab = 'account'; open('online'); } else invite(); });
}
