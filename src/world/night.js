// Lights of the night drive: the player's headlamps, a pool of light in front of every other vehicle, street lamps at the bus
// stops and fireflies. Nothing here exists by day. The dark itself is in atmosphere.js, sky.js and lighting.js (state.env.dark).
import * as THREE from 'three';
import { rng, clamp } from '../core/noise.js';
import { lampColour } from './lamp-colour.js';
import { SEE, LIFT } from '../core/layers.js';

const CARS = 16, FLIES = 70, LAMPS = [60, 190, 330, 470, 610, 740, 880, 1010, 1100, 6560, 6640, 6720, 6800];

function gradient(draw, w = 64, h = 64) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function createNight(ctx) {
  const { scene, state, route, camera } = ctx; let parts = null; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), p = {}, white = new THREE.Color(), warm = new THREE.Color(0xffedcf);

  /** Built the first time the night is chosen */
  function build() {
    const group = new THREE.Group(); group.name = 'night'; scene.add(group);
    const beam = new THREE.SpotLight(0xffedcf, 150, 170, 0.78, 1, 1.0); beam.castShadow = false; group.add(beam, beam.target);
    // two soft ovals that spread away from the lamps
    const poolTex = gradient((g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // v = 0 at the bumper, 1 far ahead: narrow, then wide, and gone before any edge
      const v = 1 - (y + 0.5) / h, u = (x + 0.5) / w * 2 - 1, half = 0.34 + 0.5 * v, side = Math.max(0, 1 - (u / half) ** 2), k = side * side * Math.min(1, v / 0.10) * Math.max(0, 1 - v) ** 1.6, i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * k; } g.putImageData(im, 0, 0); }, 64, 128);
    const flat = (tex, color, opacity) => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: LIFT.lightPool, polygonOffsetUnits: LIFT.lightPool, fog: false });
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 0.5); // starts at the bumper, runs forward along +z
    const pools = new THREE.InstancedMesh(pg, flat(poolTex, 0xffe2b0, 0.34), CARS); pools.frustumCulled = false; pools.renderOrder = SEE.lightPool; group.add(pools);
    const round = gradient((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.06, 'rgba(255,255,255,.95)'); r.addColorStop(0.14, 'rgba(255,255,255,.42)'); r.addColorStop(0.45, 'rgba(255,255,255,.10)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
    // street lamps: post, glow and the light on the ground
    const posts = [], glowPos = [], ground = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flat(round, 0xffc46a, 0.5), LAMPS.length); ground.frustumCulled = false; ground.renderOrder = SEE.lightPool;
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.075, 5.4, 8).translate(0, 2.7, 0), new THREE.MeshStandardMaterial({ color: 0x3a403d, roughness: 0.7, metalness: 0.3 }), LAMPS.length), arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.07, 0.07).translate(-0.7, 5.35, 0), post.material, LAMPS.length);
    LAMPS.forEach((s0, i) => { const s = Math.min(s0, route.length - 6), side = i % 2 ? 1 : -1, w = route.halfWidthAt(s), a = route.pointAt(s, side * (w + 0.9), {}), y = Math.max(a.y - 0.3, ctx.terrain.height(a.x, a.z) - 0.1); q.setFromEuler(e.set(0, a.h + (side > 0 ? Math.PI : 0), 0)); m.compose(at.set(a.x, y, a.z), q, one); post.setMatrixAt(i, m); arm.setMatrixAt(i, m);
      const b = route.pointAt(s, side * (w - 0.6), {}); glowPos.push(b.x, y + 5.2, b.z); posts.push([b.x, b.z]); const c = route.pointAt(s, side * (w - 1.6), {}); q.setFromEuler(e.set(-Math.atan((route.surfaceY(s + 2) - route.surfaceY(s - 2)) / 4), c.h, 0)); m.compose(at.set(c.x, c.y + 0.05, c.z), q, new THREE.Vector3(8.5, 1, 9.5)); ground.setMatrixAt(i, m); });
    for (const k of [post, arm]) k.frustumCulled = false; group.add(post, arm, ground);
    const dots = (pos, color, size, opacity) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const k = new THREE.Points(g, new THREE.PointsMaterial({ map: round, color, size, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false })); k.frustumCulled = false; k.renderOrder = SEE.lampGlow; group.add(k); return k; };
    const lamps = dots(glowPos, 0xffc070, 4.6, 1); lamps.name = 'lamp-glow';
    // fireflies drift in the verge near the camera, and each one blinks in its own time
    const r = rng(41), fl = Array.from({ length: FLIES }, () => ({ s: 0, off: 0, h: 0, ph: r() * 6.28, sp: 0.6 + r() * 0.9, live: false })), flies = dots(new Float32Array(FLIES * 3), 0xffffff, 0.34, 1); flies.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(FLIES * 3), 3)); flies.material.vertexColors = true; flies.material.needsUpdate = true;
    return { group, beam, pools, fl, flies, lamps, r };
  }
  const zone = (s) => (s > 1000 && s < route.pinStart[12] ? 1 : 0.25);

  return {
    get parts() { return parts; },
    update() {
      const on = state.env.lamps > 0.5; if (!on) { if (parts) { parts.group.visible = false; parts.beam.visible = false; } return; } parts ||= build(); parts.group.visible = parts.beam.visible = true;
      const me = state.player, { beam, pools, fl, flies, r } = parts, t = state.time; if (!me) return; const sh = Math.sin(me.heading), ch = Math.cos(me.heading), L = (me.len || 2) / 2, cab = me.len > 6;
      lampColour(me, warm, beam.color); beam.position.set(me.x + sh * (L + 0.1), me.y + (cab ? 1.35 : 1.0), me.z + ch * (L + 0.1)); beam.target.position.set(me.x + sh * (L + 22) - ch * Math.sin(me.steer || 0) * 3, me.y + 22 * Math.sin(me.pitch) + 0.55, me.z + ch * (L + 22) + sh * Math.sin(me.steer || 0) * 3); beam.target.updateMatrixWorld();
      let n = 0; const c = camera.position; for (const v of state.traffic) { if (n >= CARS || !v.active || Math.abs(v.x - c.x) + Math.abs(v.z - c.z) > 260) continue; const h = v.heading ?? v.h, wide = v.wid < 1.2 ? 2.6 : 4.4; e.set(-(v.pitch || 0), h, 0); q.setFromEuler(e); m.compose(at.set(v.x + Math.sin(h) * v.hl, v.y + 0.06, v.z + Math.cos(h) * v.hl), q, p.s ||= new THREE.Vector3()); p.s.set(wide, 1, 13); m.compose(at, q, p.s); pools.setMatrixAt(n++, m); }
      pools.count = n; pools.instanceMatrix.needsUpdate = true;
      const P = flies.geometry.attributes.position, K = flies.geometry.attributes.color; fl.forEach((f, i) => {
        if (!f.live || Math.abs(f.s - me.s) > 75) { f.s = clamp(me.s + (r() * 2 - 1) * 70, 5, route.length - 5); f.off = (r() < 0.5 ? -1 : 1) * (route.halfWidthAt(f.s) + 0.8 + r() * 9); f.h = 0.5 + r() * 2.2; f.live = true; route.pointAt(f.s, f.off, p); f.x = p.x; f.z = p.z; f.y = Math.max(ctx.terrain.height(p.x, p.z), p.y - 3); f.k = r() < zone(f.s) ? 1 : 0; }
        P.setXYZ(i, f.x + Math.sin(t * 0.5 * f.sp + f.ph) * 0.9, f.y + f.h + Math.sin(t * 0.8 * f.sp + f.ph * 2) * 0.3, f.z + Math.cos(t * 0.43 * f.sp + f.ph) * 0.9); const b = f.k * Math.max(0, Math.sin(t * 1.9 * f.sp + f.ph)) ** 3; white.setRGB(0.75 * b, 1.0 * b, 0.25 * b); K.setXYZ(i, white.r, white.g, white.b); });
      P.needsUpdate = K.needsUpdate = true;
    },
  };
}
