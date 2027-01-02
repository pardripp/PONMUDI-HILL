// A second vehicle that follows a recorded run instead of the physics. The ghost draws it see-through; a replay can draw it solid.
//   const d = createDouble(ctx, 'bullet', { ghost: true }); d.pose(track.at(t, p), dt); d.dispose();
import { VEHICLES } from '../core/config.js';

const TINT = '#bfe9ff';
export function createDouble(ctx, kind, { ghost = false } = {}) {
  const model = ctx.vehicles.createVehicle(kind, { player: true, seed: 1 }), c = VEHICLES[kind], made = new Map();
  // the same shared materials, copied once per double, so the real vehicle is never touched
  const pale = (m) => { let g = made.get(m); if (g) return g; g = m.clone(); g.onBeforeCompile = m.onBeforeCompile; g.customProgramCacheKey = m.customProgramCacheKey; g.transparent = true; g.userData.full = m.transparent ? m.opacity : 1; g.depthWrite = !m.transparent; if (g.color) g.color.lerp(new ctx.THREE.Color(TINT), 0.55); if (g.emissive && !m.name?.includes('lamp')) { g.emissive.set(TINT); g.emissiveIntensity = 0.12; } made.set(m, g); return g; };
  const own = new Map(), paint = () => model.object.traverse((o) => { if (!o.isMesh) return; o.castShadow = false; const m = o.material; if (own.get(o) === m) return; const g = Array.isArray(m) ? m.map(pale) : pale(m); own.set(o, g); o.material = g; });
  let wheel = 0, gear = 1, look = 1;
  const vs = { kind, len: c.len, wid: c.wid, hgt: c.hgt, accLon: 0, accLat: 0, slip: 0, bump: 0, rpm: 0.3, gear: 1, wheelAngle: 0, surface: 'road', airborne: false, headlights: false, cab: false };
  ctx.scene.add(model.object);
  return {
    model, object: model.object, state: vs,
    /** p = what track.at() gives. dt moves springs, riders and wheels */
    pose(p, dt) {
      const was = vs.speed ?? p.speed, h0 = vs.heading ?? p.heading; Object.assign(vs, p); wheel += p.speed * dt / c.wheelR; vs.wheelAngle = wheel;
      if (dt > 0) { const k = 1 - Math.exp(-6 * dt); vs.accLon += ((p.speed - was) / dt - vs.accLon) * k; vs.accLat += (p.speed * Math.atan2(Math.sin(p.heading - h0), Math.cos(p.heading - h0)) / dt - vs.accLat) * k; }
      const f = Math.min(0.999, Math.abs(p.speed) / c.vmax) * 5; gear = 1 + Math.floor(f); vs.gear = gear; vs.rpm = 0.25 + 0.6 * (f % 1); vs.headlights = c.bike || (ctx.state.env.mist > 0.3) || !!ctx.state.env.night || ctx.state.env.lamps > 0.5;
      const o = model.object; o.position.set(p.x, p.y, p.z); o.rotation.set(-p.pitch, p.heading, p.roll, 'YXZ'); model.update(dt, vs); if (ghost) paint(); // lamps swap their material as they light up
    },
    /** 0 = gone, 1 = as solid as a ghost gets */
    fade(v) { if (!ghost || Math.abs(v - look) < 0.01 && made.size) return; look = v; model.object.visible = v > 0.02; for (const g of made.values()) g.opacity = g.userData.full * 0.42 * v; },
    dispose() { ctx.scene.remove(model.object); model.dispose?.(); for (const g of made.values()) g.dispose(); made.clear(); },
  };
}
