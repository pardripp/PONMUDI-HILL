// The garage vehicles that share a body with the traffic: same model at full detail, with a real driver in the seat.
import { assemble, jeepBody, autoBody, SEAT } from './cars.js';
import { lorryBody } from './lorry.js';
import { van, pickup, tractor } from './more.js';
import { createBike, inHead } from './bikes.js';
import { Rider } from './rider.js';
import { POSE } from './people.js';
import { clamp, follow, wobble } from './anim.js';

const BODY = {
  auto: { make: () => autoBody(3), soft: 1.1 }, jeep: { make: () => jeepBody('#4d5a3c', 2), soft: 1.15 }, lorry: { make: () => lorryBody(0), soft: 1.5 }, tractor: { make: () => tractor(0), soft: 1.3 },
  van: { make: () => van(0), soft: 1.25 }, pickup: { make: () => pickup(0), soft: 1.15 },
};
export const OWNED = new Set(['scooty', ...Object.keys(BODY)]);
const seats = {}; // where each body's driver sits, noted when it is first built

export function createOwned(kind, o) {
  if (kind === 'scooty') return createBike(kind, o);
  const B = BODY[kind], v = assemble(`own-${kind}`, () => { SEAT.keep = true; SEAT.at = null; try { const k = B.make(); seats[kind] = SEAT.at; return k; } finally { SEAT.keep = false; } }, { seed: o.seed, soft: B.soft, lod: 1 });
  const S = seats[kind], body = v.object.children[0], driver = new Rider({ person: 'driver', cab: true, shirt: '#a88f62', pants: '#5b4d38', skin: '#7d4d33', split: 2, moustache: true }, true), t = driver.t; body.add(driver.root);
  let steer = 0, look = 0, time = 0, gear = 1, shift = 0; const lever = kind !== 'auto'; const base = v.update;
  const pose = (al, ao) => { POSE.drive(t, S.x, S.y, S.z, S.wheel, S.reach); const k = steer * 0.07; t.gripL.y -= k; t.gripR.y += k; t.roll = al; t.pitch = 0.05 + ao; t.yaw = -steer * 0.08; t.headYaw = look; t.headRoll = -al * 0.5; t.headPitch = 0.03 + 0.01 * wobble(time); if (shift > 0) { const q = Math.sin(shift * Math.PI), e = q * q * (3 - 2 * q); t.gripL.x += (S.x + 0.36 - t.gripL.x) * e; t.gripL.y += (S.y + 0.14 - t.gripL.y) * e; t.gripL.z += (S.z + 0.27 - t.gripL.z) * e; t.pitch += 0.03 * e; } if (driver.face) { const b = (time * 0.23) % 1; driver.face[0] = b < 0.04 ? Math.sin(b / 0.04 * Math.PI) : 0; } driver.solve(); };
  v.update = (dt, vs) => {
    base(dt, vs); dt = Math.min(Math.max(dt || 0, 0), 0.1); time += dt; steer = follow(steer, clamp(vs.steer || 0, -1, 1), 12, dt); if (lever && (vs.gear ?? gear) !== gear) { if (shift <= 0) shift = 1; gear = vs.gear; } shift = Math.max(0, shift - dt / 0.7); // hand to the gear lever and back
    const mirror = Math.sin(time * 0.41) > 0.93 ? -0.55 : Math.sin(time * 0.29 + 2) > 0.95 ? 0.4 : 0; look = follow(look, clamp(steer * 0.5 + mirror * (1 - Math.abs(steer)), -0.8, 0.8), 5, dt);
    pose(clamp((vs.accLat || 0) * 0.012, -0.12, 0.12), clamp(-(vs.accLon || 0) * 0.008, -0.08, 0.1)); driver.firstPerson(inHead(o.ctx, v.object, driver, vs));
  };
  pose(0, 0); v.anchors.cab.copy(driver.eye); v.update(1 / 60, { speed: 0 }); const off = v.dispose; v.dispose = () => { driver.dispose(); off(); }; v.rider = driver; return v;
}
