// Festival things to collect: flowers, gold coins, paper stars, lamps, pinwheels, and paper boats in the rain.
// A dozen float over the road on every ride while their season is on. Driving through one pays and counts towards prizes.
import * as THREE from 'three';
import { TOKEN, once } from '../props/make.js';
import { propMaterial } from '../props/kit.js';
import { SEASONS, TOKENS_A_RIDE, layTokens } from './catalog.js';

const RADIUS = 0.75, NEAR = 190, POOL = 6;

export function createTokens({ scene, route, bus, state: st, rewards, sim }) {
  const group = new THREE.Group(); group.name = 'tokens'; group.visible = false; scene.add(group);
  const pool = Array.from({ length: POOL }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), propMaterial()); m.castShadow = true; m.visible = false; group.add(m); return m; }), pos = {}; let id = null, list = [], t = 0, n = 0, pop = null, lap = 0;
  const shape = () => { if (id === rewards.season) return; id = rewards.season; if (!id) return; const g = once('token-' + id, TOKEN[id]); for (const m of pool) m.geometry = g; };
  const lay = () => { const c = st.rules?.cfg, a = c?.start ?? route.startS, b = c?.goal ?? route.finishS; list = id ? layTokens(route, (Math.random() * 1e9) | 0, sim?.core?.way || 1, Math.min(a, b) + 140, Math.max(a, b) - 120) : []; };
  bus.on('mode', ({ mode, prev }) => { if (mode === 'countdown' && prev !== 'paused') { shape(); lay(); n = 0; lap = 0; pop = null; } });
  return {
    get list() { return list; },
    update(dt) {
      const p = st.player, on = !!id && !!p && ['ride', 'countdown', 'paused'].includes(st.mode); group.visible = on; if (!on) return; t += dt;
      if (st.rules?.lap > lap) { lap = st.rules.lap; lay(); } // the endless road: fresh ones each time round
      let k = 0; for (const o of list) {
        if ((o.got && pop?.o !== o) || Math.abs(o.s - p.s) > NEAR || k >= POOL) continue; const m = pool[k++], up = pop?.o === o ? pop.t / 0.45 : 0; route.pointAt(o.s, o.off, pos);
        m.visible = true; m.position.set(pos.x, pos.y + 1.45 + 0.1 * Math.sin(t * 2.2 + o.s) + up * 1.5, pos.z); m.rotation.y = p.heading + 0.75 * Math.sin(t * 1.7 + o.s) + up * 8; m.scale.setScalar(1.9 * (1 - up * up));
        if (st.mode !== 'ride' || o.got) continue; const dx = pos.x - p.x, dz = pos.z - p.z, s = Math.sin(p.heading), c = Math.cos(p.heading);
        const along = dx * s + dz * c; if (along < p.len / 2 + RADIUS && along > -p.len / 2 - RADIUS - Math.abs(p.speed || 0) * dt && Math.abs(dx * c - dz * s) < p.wid / 2 + RADIUS && Math.abs(pos.y - p.y) < 4) { o.got = true; n++; pop = { o, t: 0 }; bus.emit('token', { season: id, n, total: TOKENS_A_RIDE, one: SEASONS[id].one, many: SEASONS[id].many }); }
      }
      for (; k < POOL; k++) pool[k].visible = false; if (pop && (pop.t += dt) >= 0.45) pop = null;
    },
  };
}
