// Stand-in: glides the vehicle along its lane.
import { damp } from '../core/noise.js';
export async function create(ctx) {
  const { route, scene, camera, state: st } = ctx; let model = null, kind = null;
  const p = st.player = { kind: '', s: 0, off: 0, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: 0, accLon: 0, accLat: 0, steer: 0, throttle: 0, brake: 0, reverse: false, rpm: 0.3, gear: 1, wheelAngle: 0, slip: 0, airborne: false, crashed: false, surface: 'road', headlights: false, horn: false, model: null, len: 0, wid: 0 };
  const setVehicle = (k) => { if (k === kind) return; if (model) { scene.remove(model.object); model.dispose(); } kind = k; model = ctx.vehicles.createVehicle(k, { player: true }); scene.add(model.object); p.kind = k; p.model = model; };
  const place = () => { const q = route.pointAt(p.s, p.off); Object.assign(p, { x: q.x, y: q.y, z: q.z, heading: q.h, pitch: Math.atan(route.gradeAt(p.s)), roll: Math.atan(route.bankAt(p.s)) }); };
  return {
    setVehicle, reset(o) { setVehicle(o.vehicle || st.vehicle); p.s = o.s; p.off = o.off ?? -route.laneOff; place(); },
    step(dt) { p.speed = damp(p.speed, st.mode === 'countdown' ? 0 : 12, 0.8, dt); p.s = Math.min(route.length - 1, p.s + p.speed * dt); p.wheelAngle += p.speed * dt / 0.4; p.steer = route.curvatureAt(p.s) * 12; place(); if (p.s >= route.finishS) ctx.bus.emit('finish'); },
    update(dt) { const o = model.object; o.position.set(p.x, p.y, p.z); o.rotation.set(-p.pitch, p.heading, p.roll, 'YXZ'); model.update(dt, p); if (!st.freeCam) { const L = kind === 'ksrtc' ? 13 : 6; const b = route.pointAt(Math.max(0, p.s - L), p.off * 0.6); camera.position.set(b.x, p.y + (kind === 'ksrtc' ? 5 : 2.4), b.z); camera.lookAt(p.x, p.y + 1.6, p.z); } },
  };
}
