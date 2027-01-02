// Contact shadows: the soft dark patch where something touches the ground. One method and one draw call for everything.
//   world.contact.put(x, y, z, yaw, halfWidth, halfLength, dark, gx, gz)   for this frame only: things that move
//   world.contact.fix(x, y, z, yaw, halfWidth, halfLength, dark)           for good: props, posts, trunks. Only the near ones are drawn
// y is the ground, gx and gz its slope (rise per metre along x and z); fix() finds the slope itself. dark is 0..1.
// Vehicles, people and animals are already taken care of in here.
import { SEE } from '../core/layers.js';
import * as THREE from 'three';
import { ATM, ATM_GLSL } from './atmosphere.js';
import { SEE, LIFT } from '../core/layers.js';
import { SPECIES } from '../sim/wildlife.js';
import { grazing } from '../nature/figures.js';

const MAX = 320, CELL = 24, PLANTS = 42; // plants: metres from the eye, and from the road, within which trunks and rocks have a patch
const FOOT = { coconutA: 0.32, coconutB: 0.32, areca: 0.2, broadA: 0.6, broadB: 0.6, rainA: 0.95, rainB: 0.85, banana: 0.35, bamboo: 1.1, sapling: 0.2, silveroak: 0.5, shola: 0.7, pine: 0.5 }; // metres, tree at scale 1

export function createContact(ctx) {
  const { scene, state, route, terrain, camera } = ctx, geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); geo.setIndex([0, 2, 1, 0, 3, 2]);
  const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }, aPos = at('aPos'), aSize = at('aSize'), aSlope = at('aSlope'), P = aPos.array, S = aSize.array, G = aSlope.array;
  const mat = new THREE.ShaderMaterial({ uniforms: { uAtm: { value: ATM } }, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: LIFT.shadow, polygonOffsetUnits: LIFT.shadow,
    vertexShader: `attribute vec4 aPos, aSize, aSlope; varying vec2 vP, vH; varying float vA, vSoft; varying vec3 vRay;
      void main() { vSoft = aSlope.z; vH = aSize.xy; vP = position.xz * (aSize.xy + vSoft); float c = cos(aPos.w), s = sin(aPos.w); vec2 d = vec2(vP.x * c + vP.y * s, vP.y * c - vP.x * s);
        vec3 w = aPos.xyz + vec3(d.x, dot(d, aSlope.xy) + 0.025, d.y); vRay = w - cameraPosition; vA = aSize.z; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `${ATM_GLSL}\nvarying vec2 vP, vH; varying float vA, vSoft; varying vec3 vRay;
      void main() { float r = min(min(vH.x, vH.y), 0.45); vec2 q = max(abs(vP) - vH + r, 0.0); float e = 1.0 - clamp(length(q) / (r + vSoft), 0.0, 1.0), a = vA * e * e * (3.0 - 2.0 * e) * (1.0 - atmFog(vRay).a); if (a < 0.004) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = SEE.shadow; mesh.name = 'contact'; scene.add(mesh);
  const cells = new Map(), near = [], eye = new THREE.Vector3(1e9, 0, 0), p = {}, a = {}, b = {}; let n = 0, reach = 60, dirty = true;

  function put(x, y, z, yaw, halfWidth, halfLength, dark = 0.6, gx = 0, gz = 0) {
    if (n >= MAX) return; const c = camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d > reach) return; const i = n++ * 4, fade = Math.min(1, (reach - d) / (reach * 0.3));
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = yaw; S[i] = halfWidth; S[i + 1] = halfLength; S[i + 2] = dark * fade; G[i] = gx; G[i + 1] = gz; G[i + 2] = Math.min(0.55, 0.12 + 0.35 * Math.min(halfWidth, halfLength));
  }
  const slope = (x, z, r, out) => { const H = terrain.height; out.gx = THREE.MathUtils.clamp((H(x + r, z) - H(x - r, z)) / (2 * r), -1.2, 1.2); out.gz = THREE.MathUtils.clamp((H(x, z + r) - H(x, z - r)) / (2 * r), -1.2, 1.2); return out; };
  let planted = false, plants = true;
  function fix(x, y, z, yaw, halfWidth, halfLength, dark = 0.55, plant = false) { slope(x, z, Math.max(0.3, Math.min(halfWidth, 1)), a); const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, y, z, yaw, halfWidth, halfLength, dark, a.gx, a.gz, plant]); dirty = true; }
  /** Every trunk and rock near the road, from the same plan that plants them. Only where all of them are drawn, so no patch lies alone */
  function root(W) {
    planted = true; const each = (items, r, dark) => { for (let i = 0; i < items.n; i++) { const q = i * 16, m = items.m, x = m[q + 12], z = m[q + 14]; if (terrain.roadDistance(x, z) > PLANTS) continue; const w = r * Math.hypot(m[q], m[q + 2]); fix(x, terrain.height(x, z), z, 0, w, w, dark, true); } };
    for (const k in W.trees) each(W.trees[k], FOOT[k] || 0.4, 0.62); if (W.low?.rock) each(W.low.rock, 0.62, 0.5);
  }

  /** A vehicle lies on the road, so its patch follows the road's own tilt */
  function vehicle(v) {
    const c = camera.position; if (Math.abs(v.x - c.x) + Math.abs(v.z - c.z) > reach * 1.5) return; const h = v.heading ?? v.h, hl = v.hl ?? (v.len || 2) / 2, hw = v.hw ?? (v.wid || 1) / 2, s = v.s, off = v.off; let y = v.y, gx = 0, gz = 0;
    if (s !== undefined) { route.pointAt(s, off, p); const fx = Math.sin(p.h), fz = Math.cos(p.h); route.pointAt(s, off + 1, a); route.pointAt(s, off - 1, b); const side = (a.y - b.y) / 2, nx = (a.x - b.x) / 2, nz = (a.z - b.z) / 2, along = (route.surfaceY(s + 1) - route.surfaceY(s - 1)) / 2; gx = fx * along + nx * side; gz = fz * along + nz * side; y = Math.abs(p.y - v.y) < 2.5 ? Math.max(p.y, terrain.height(v.x, v.z) - 0.1) : v.y; }
    const up = Math.max(0, v.y - y), bike = hw < 0.55; put(v.x, y, v.z, h, bike ? 0.16 : hw * 0.94, hl * (bike ? 0.86 : 0.95), (bike ? 0.55 : 0.78) / (1 + up * 4), gx, gz);
  }
  const person = (q, hw, hl, dark) => { const c = camera.position; if (Math.abs(q.x - c.x) + Math.abs(q.z - c.z) > reach) return; slope(q.x, q.z, 0.4, a); put(q.x, q.y, q.z, q.yaw ?? q.h ?? 0, hw, hl, dark, a.gx, a.gz); };

  return {
    put, fix,
    setQuality(q) { reach = q.name === 'high' ? 75 : q.name === 'medium' ? 55 : 40; plants = (q.reach || q.name) === 'high'; dirty = true; },
    /** Called right before the picture is drawn */
    update() {
      if (!planted && plants && ctx.nature?.plan) root(ctx.nature.plan);
      const sim = ctx.sim, crowd = ctx.nature?.crowd; if (state.player && state.mode !== 'loading') vehicle(state.player); for (const v of state.traffic) if (v.active) vehicle(v);
      for (const w of sim?.core?.wild?.list || []) if (w.active) person(w, w.hw * 0.75, w.hl * 0.8, 0.5); for (const g of grazing) if (g.m?.object.visible) { const k = SPECIES[g.species], m = g.scale || 1; person(g, (k?.wid ?? 0.5) * 0.37 * m, (k?.len ?? 1.4) * 0.4 * m, 0.5); }
      for (const q of crowd?.all || []) if (q.b) person(q, 0.19, q.sit ? 0.30 : 0.17, 0.6);
      const c = camera.position; if (dirty || eye.distanceToSquared(c) > 16) { dirty = false; eye.copy(c); near.length = 0; const r = Math.ceil(reach / CELL), i0 = Math.floor(c.x / CELL), j0 = Math.floor(c.z / CELL); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const f of cells.get(`${i0 + i},${j0 + j}`) || []) { const d = Math.hypot(f[0] - c.x, f[2] - c.z); if (d < (f[9] ? Math.min(reach, PLANTS) : reach) + 4 && (plants || !f[9])) near.push([d, f]); } near.sort((x, y) => x[0] - y[0]); }
      for (const [, f] of near) { if (n >= MAX) break; put(...f); }
      geo.instanceCount = n; mesh.visible = n > 0; if (n) for (const k of [aPos, aSize, aSlope]) { k.clearUpdateRanges(); k.addUpdateRange(0, n * 4); k.needsUpdate = true; } n = 0;
    },
  };
}
