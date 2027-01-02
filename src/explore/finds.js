// Draws the bowls that are still hidden near you and notices when you reach one, or stop at a viewpoint.
import * as THREE from 'three';
import { BOWLS, VIEWPOINTS, VIEW_REACH, reaches, goldenFor } from './places.js';
import { dayOf } from '../rewards/calendar.js';
import { rng } from '../core/noise.js';

/** An uruli: a wide brass bowl heaped with red manjadi seeds */
function shapes() {
  const pts = [[0.02, 0], [0.13, 0.005], [0.2, 0.05], [0.235, 0.12], [0.3, 0.135], [0.3, 0.15], [0.225, 0.15], [0.19, 0.07], [0.02, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), bowl = new THREE.LatheGeometry(pts, 28);
  const r = rng(5), P = [], N = [], I = [], ball = new THREE.SphereGeometry(0.024, 7, 5), bp = ball.attributes.position, bn = ball.attributes.normal;
  for (let k = 0; k < 64; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.195, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.125 + 0.075 * (1 - (d / 0.2) ** 2) + r() * 0.01, b = P.length / 3; for (let i = 0; i < bp.count; i++) { P.push(bp.getX(i) + x, bp.getY(i) * 0.8 + y, bp.getZ(i) + z); N.push(bn.getX(i), bn.getY(i), bn.getZ(i)); } for (let i = 0; i < ball.index.count; i++) I.push(ball.index.getX(i) + b); }
  const seeds = new THREE.BufferGeometry(); seeds.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); seeds.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); seeds.setIndex(I); return { bowl, seeds };
}
function glowMap() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,214,130,.9)'); q.addColorStop(0.3, 'rgba(255,170,70,.28)'); q.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

/** Coins for the golden bowl of the day */
export const GOLD = 75;
export function createFinds(ctx, box) {
  const { scene, route, bus, state: st, terrain } = ctx, { bowl, seeds } = shapes(), group = new THREE.Group(); group.name = 'finds'; scene.add(group);
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.9, roughness: 0.28 }), red = new THREE.MeshStandardMaterial({ color: '#c4120f', roughness: 0.22, emissive: '#5a0503', emissiveIntensity: 0.5 }), shine = new THREE.SpriteMaterial({ map: glowMap(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true });
  const POOL = 3, NEAR = 150, pool = Array.from({ length: POOL }, () => { const o = new THREE.Group(), a = new THREE.Mesh(bowl, brass), b = new THREE.Mesh(seeds, red), g = new THREE.Sprite(shine); a.castShadow = b.castShadow = true; g.scale.setScalar(1.5); g.position.y = 0.16; o.seeds = b; o.add(a, b, g); o.visible = false; group.add(o); return o; });
  const gold = new THREE.MeshStandardMaterial({ color: '#ffcf4a', metalness: 1, roughness: 0.18, emissive: '#7a4a00', emissiveIntensity: 0.55 }), put = (b) => { const p = route.pointAt(b.s, b.off, {}); return { ...b, x: p.x, y: Math.max(p.y, terrain.height(p.x, p.z)), z: p.z }; }, spots = BOWLS.map(put);
  let golden = null; const today = () => { const d = dayOf(Date.now()); if (golden?.day !== d) golden = put(goldenFor(d)); return golden; }; today();
  let t = 0, still = 0, told = null, pop = null;
  const found = (id) => (id === 'gold' ? box.data.golden?.day === golden.day : !!box.data.found[id]), count = (o) => Object.keys(o).length;
  function pick(b) { box.data.found[b.id] = Date.now(); box.save(); pop = { b, t: 0 }; bus.emit('collect', { id: b.id, total: BOWLS.length, count: count(box.data.found) }); }
  function pickGold(b) { const n = (box.data.golden?.n || 0) + 1; box.data.golden = { day: b.day, n }; box.save(); pop = { b, t: 0 }; bus.emit('golden', { n, coins: GOLD }); }
  function look(v) { box.data.viewpoints[v.id] = Date.now(); box.save(); bus.emit('viewpoint', { id: v.id, name: v.name, mal: v.mal, total: VIEWPOINTS.length, count: count(box.data.viewpoints) }); }
  return {
    spots, pick, /** today's golden bowl, and whether it is taken */ get golden() { return { ...today(), got: found('gold') }; },
    update(dt) {
      const p = st.player, riding = st.mode === 'ride'; if (!p) return; t += dt;
      // which ones are near: few enough to look at each every frame
      let n = 0; for (const b of [golden, ...spots]) { if (found(b.id) && pop?.b !== b) continue; if (Math.abs(b.s - p.s) > NEAR || n >= POOL) continue; const o = pool[n++], k = pop?.b === b ? pop.t / 0.5 : 0; o.visible = true; o.seeds.material = b.id === 'gold' ? gold : red; const big = b.id === 'gold' ? 1.9 : 1.35; o.position.set(b.x, b.y + 0.34 + 0.06 * Math.sin(t * 2 + b.s) + k * 1.6, b.z); o.rotation.y = t * 1.1 + k * 7; o.scale.setScalar(big * (1 - k * k)); if (riding && !k && reaches(p, b.x, b.z) && Math.abs(b.s - p.s) < 20) (b.id === 'gold' ? pickGold : pick)(b); }
      for (; n < POOL; n++) pool[n].visible = false; if (pop && (pop.t += dt) >= 0.5) pop = null;
      if (!riding) { still = 0; return; }
      const v = VIEWPOINTS.find((q) => Math.abs(q.s - p.s) < 75 && !box.data.viewpoints[q.id]); if (!v) { still = 0; return; }
      if (told !== v.id) { told = v.id; bus.emit('viewpoint:near', v); } still = Math.abs(v.s - p.s) < VIEW_REACH && Math.abs(p.speed) < 1 ? still + dt : 0; if (still > 0.8) { still = 0; look(v); }
    },
    again() { told = null; today(); },
  };
}
