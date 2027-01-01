// Talks to the online service (Supabase): signing in with Google, calling the functions in online/setup.sql, and the race
// channel. Plain fetch and WebSocket, no library. No DOM, so the node tests use it too.
const SESSION = 'ponmudi_online_session', PROOF = 'ponmudi_online_proof';
/** What the player reads when something is refused. The keys are the reasons raised in setup.sql. */
const SAY = {
  offline: 'No internet right now. The game still works, and your progress is safe on this device.',
  sign_in: 'Please sign in first.', signed_out: 'Your sign-in has ended. Please sign in again.', cancelled: 'Sign-in was not finished.',
  name_length: 'That name is too short or too long.', name_letters: 'Use letters, numbers, spaces, dots and dashes, with at least one letter.', name_rude: 'Please choose another name.',
  club_already: 'You are already in a club. Leave it first.', club_taken: 'A club with that name already exists.', club_unknown: 'No club has that code. Check it and try again.', club_full: 'That club is full. A club has room for 30.', club_owner: 'Only the club owner can do that.',
  race_unknown: 'No open race has that code. Check it, or ask for a new one.', race_full: 'That race is full. Four can race together.',
  ride_time: 'That ride could not be checked, so it is not on the leaderboard.', ride_unknown: 'That ride could not be checked, so it is not on the leaderboard.', report_limit: 'You have sent a lot of reports today. Try again tomorrow.',
};
export class OnlineError extends Error { constructor(code) { super(SAY[code] || 'Something went wrong. Please try again in a moment.'); this.code = code; } }

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const claims = (jwt) => { try { return JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))); } catch { return {}; } };

export function createApi({ url, key, storage = globalThis.localStorage, onChange = () => {} }) {
  const read = (k) => { try { return JSON.parse(storage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { if (v) storage.setItem(k, JSON.stringify(v)); else storage.removeItem(k); } catch { /* storage blocked */ } };
  let session = read(SESSION), next = null, refreshing = null;

  async function send(path, body, token) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000); let r, j = null;
    try { r = await fetch(url + path, { method: 'POST', signal: ctl.signal, headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); const text = await r.text(); if (text) j = JSON.parse(text); } catch { throw new OnlineError('offline'); } finally { clearTimeout(t); }
    if (r.ok) return j; if (r.status >= 500) throw new OnlineError('offline'); const e = new OnlineError(j?.message || j?.error_code || j?.error || 'unknown'); e.status = r.status; throw e;
  }
  function keep(j) {
    const s = j && { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in || 3600) * 1000, id: claims(j.access_token).sub }, was = session?.id;
    session = s || null; write(SESSION, session); if (was !== session?.id) onChange(session?.id || null);
  }

  /** A key that still works for at least a minute. Two open tabs take turns, because each refresh can be used only once. */
  async function token() {
    if (!session) throw new OnlineError('sign_in'); if (session.until - Date.now() > 60000) return session.access;
    const renew = async () => {
      const s = read(SESSION); if (s && s.id === session?.id && s.until - Date.now() > 60000) { session = s; return; } // another tab already did it
      try { keep(await send('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh })); } catch (e) { if (e.code === 'offline' || e.status === 429) throw new OnlineError('offline'); keep(null); throw new OnlineError('signed_out'); }
    };
    refreshing ||= (globalThis.navigator?.locks ? navigator.locks.request('ponmudi-online', renew) : renew()).finally(() => { refreshing = null; });
    await refreshing; if (!session) throw new OnlineError('signed_out'); return session.access;
  }

  const api = {
    get id() { return session?.id || null; }, token,
    /** Call a function in setup.sql. open: signed-out players may call it too */
    async call(fn, args = {}, { open = false } = {}) {
      const t = open && !session ? null : await token();
      try { return await send(`/rest/v1/rpc/${fn}`, args, t); } catch (e) { if (e.status === 401) { keep(null); throw new OnlineError('signed_out'); } throw e; }
    },

    // ---- signing in. The page keeps a secret, Google's answer comes back as a code, and only the two together open the account
    /** Call this early: the browser must still be handling the tap when it is sent to Google */
    async prepare() {
      const proof = b64(crypto.getRandomValues(new Uint8Array(48))), hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)))); next = { proof, hash };
    },
    /** The address to open for signing in, or null if prepare has not finished */
    address(back) { if (!next) return null; write(PROOF, { proof: next.proof, at: Date.now() }); return `${url}/auth/v1/authorize?${new URLSearchParams({ provider: 'google', redirect_to: back, code_challenge: next.hash, code_challenge_method: 's256', prompt: 'select_account' })}`; },
    get waiting() { const p = read(PROOF); return !!p && Date.now() - p.at < 15 * 60000; },
    async finish(code) {
      const p = read(PROOF); write(PROOF, null); api.prepare().catch(() => {}); if (!code || !p) throw new OnlineError('cancelled');
      keep(await send('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: p.proof }));
    },
    async signOut() { const t = session?.access; keep(null); if (t) await send('/auth/v1/logout?scope=local', {}, t).catch(() => {}); },
    /** After the account has been deleted */
    forget() { keep(null); },

    /** A private channel that only people in the room can use. hear(event, payload) gets what the others say. */
    channel(topic, hear, onState = () => {}) {
      let ws = null, ref = 0, beat = null, again = null, tries = 0, open = false, shut = false; const name = `realtime:${topic}`, put = (event, payload, to = name) => { if (ws?.readyState === 1) ws.send(JSON.stringify([to === name ? '1' : null, String(++ref), to, event, payload])); };
      async function connect() {
        let t; try { t = await token(); } catch (e) { if (shut) return; if (e.code === 'offline') return retry(); return onState('refused'); } if (shut) return;
        const me = ws = new WebSocket(`${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=2.0.0`); let last = Date.now();
        me.onopen = () => { put('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: true }, access_token: t }); clearInterval(beat); beat = setInterval(async () => {
          if (Date.now() - last > 50000) return me.close(); put('heartbeat', {}, 'phoenix'); try { const n = await token(); if (n !== t) { t = n; put('access_token', { access_token: n }); } } catch { /* the next beat tries again */ }
        }, 20000); };
        me.onmessage = (m) => {
          last = Date.now(); let d; try { d = JSON.parse(m.data); } catch { return; } const [, r, to, event, body] = d; if (to !== name || me !== ws) return;
          if (event === 'phx_reply' && r === '1') { if (body.status === 'ok') { open = true; tries = 0; onState('open'); } else if (tries < 2) me.close(); else { api_close(); onState('refused'); } }
          else if (event === 'broadcast') hear(body.event, body.payload || {}); else if (event === 'phx_error' || event === 'phx_close') me.close();
        };
        me.onclose = () => { if (me !== ws) return; clearInterval(beat); ws = null; ref = 0; if (shut) return; if (open) { open = false; onState('lost'); } retry(); };
      }
      function retry() { clearTimeout(again); again = setTimeout(connect, Math.min(10000, 600 * 2 ** tries++)); }
      function api_close() { shut = true; open = false; clearTimeout(again); clearInterval(beat); if (ws) { put('phx_leave', {}); ws.close(); } ws = null; }
      connect(); return { say(event, payload) { if (open) put('broadcast', { type: 'broadcast', event, payload }); }, get open() { return open; }, close: api_close };
    },
  };
  return api;
}
