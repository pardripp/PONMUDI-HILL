// Keeps a signed-in player's progress the same on every device. Everything is joined, never replaced, so nothing earned is
// lost: coins and unlocks through ctx.progress, best times by the lower one, animals met by the higher count.
const OWNER = 'ponmudi_online_owner', BEST = /^ponmudi_v2_best_(\w+)$/, WILD = 'ponmudi_v2_wild', ROOM = 250000;

/** The same text for the same content, whatever order it was written in */
export const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const size = (v) => new TextEncoder().encode(JSON.stringify(v)).length, obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function createSync({ api, progress, bus, storage = globalThis.localStorage, busy = () => false }) {
  const get = (k) => { try { return storage.getItem(k); } catch { return null; } }, set = (k, v) => { try { storage.setItem(k, v); } catch { /* storage blocked */ } };
  let rev = null, sent = null, timer = null, running = null, joining = false, state = 'off'; const tell = (s) => { state = s; bus.emit('online', { what: 'sync' }); };

  function collect() {
    const p = progress.export(), bests = {}, out = { v: 1, progress: p, bests, wild: {} }; delete p.device;
    for (let i = 0; i < (storage.length || 0); i++) { const m = BEST.exec(storage.key(i)), v = m && +get(m[0]); if (v > 0) bests[m[1]] = v; }
    try { out.wild = obj(JSON.parse(get(WILD) || '{}')); } catch { /* damaged */ }
    // Recorded runs can be large. The largest drawers stay on this device if all of it would not fit.
    for (const k of Object.keys(obj(p.box)).sort((a, b) => size(p.box[b]) - size(p.box[a]))) { if (size(out) <= ROOM) break; delete p.box[k]; delete p.boxAt[k]; }
    return out;
  }
  function join(d) {
    d = obj(d); joining = true;
    try {
      progress.import(obj(d.progress));
      for (const [k, v] of Object.entries(obj(d.bests))) { const key = `ponmudi_v2_best_${k}`, b = +get(key); if (/^\w+$/.test(k) && v > 0 && Number.isFinite(v) && (!b || v < b)) set(key, v); }
      let w = {}; try { w = obj(JSON.parse(get(WILD) || '{}')); } catch { /* damaged */ } for (const [k, n] of Object.entries(obj(d.wild))) if (/^\w+$/.test(k) && n > 0 && Number.isFinite(n)) w[k] = Math.max(w[k] || 0, n); set(WILD, JSON.stringify(w));
    } finally { joining = false; }
    bus.emit('online', { what: 'joined' });
  }
  const empty = () => { const c = collect(); return !Object.keys(c.bests).length && !Object.keys(c.wild).length && !Object.keys(obj(c.progress.led)).length; };

  async function round() {
    const id = api.id; if (rev === null) { const s = await api.call('pm_save_get'); if (api.id !== id) return; rev = s.rev; if (s.data) { sent = canon(s.data); join(s.data); } }
    for (let i = 0; i < 4; i++) {
      const d = collect(), text = canon(d); if (text === sent) return; const r = await api.call('pm_save_put', { base: rev, data: d }); if (api.id !== id) return; rev = r.rev;
      if (r.ok) { sent = text; return; } sent = canon(r.data); join(r.data); // another device saved first: join the two and try again
    }
  }
  const me = {
    get state() { return state; },
    /** Another person's progress may be on this device. Then ask before mixing the two. */
    get stranger() { const o = get(OWNER); return !!api.id && !!o && o !== api.id && !empty(); },
    async now() {
      clearTimeout(timer); timer = null; if (!api.id || me.stranger) return tell(api.id ? 'ask' : 'off'); if (running) return running; if (busy()) return me.soon();
      set(OWNER, api.id); tell('busy'); running = round().then(() => tell('done'), (e) => tell(e.code === 'offline' ? 'offline' : 'failed')).finally(() => { running = null; }); return running;
    },
    accept() { set(OWNER, api.id); return me.now(); },
    soon(ms = 20000) { if (!timer && api.id) { timer = setTimeout(() => { timer = null; me.now(); }, ms); timer.unref?.(); } },
    /** Forget what the server had, for a new sign-in or to look for news from another device */
    fresh() { rev = null; sent = null; },
    forgetOwner() { try { storage.removeItem(OWNER); } catch { /* storage blocked */ } },
  };
  bus.on('progress', () => { if (!joining) me.soon(); }); bus.on('result', () => me.soon(4000));
  return me;
}
