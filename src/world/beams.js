// Light you can see in the air: slanting sunbeams between the trees, dust that glints in them, and the cones in front of
// headlamps at night and in mist. Medium and up; Low never builds any of it.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/noise.js';
import { ATM, ATM_GLSL } from './atmosphere.js';
import { zoneBlend } from './moods.js';
import { lookOf } from './daylight.js';
import { lampColour } from './lamp-colour.js';
import { SEE } from '../core/layers.js';

/** How much light falls through the leaves, by biome */
const WOODS = { highway: 0.12, village: 0.12, river: 0.45, forest: 1, tea: 0.35, mist: 0.9, pine: 1, grassland: 0, summit: 0 };
const SLOT = 7, BACK = 6, AHEAD = 15, CONES = 7, MOTES = 240, LEN = 34;
const hash = (i, k) => { const h = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return h - Math.floor(h); };
const OUT = 'gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export function createBeams(ctx, atmosphere) {
  const { scene, state, route, camera, terrain } = ctx, uSun = { value: new THREE.Color() }, atm = { uAtm: { value: ATM } }; let parts = null, on = false, share = 1, most = CONES; const steps = { value: 9 }, warm = new THREE.Color().setRGB(1, 0.87, 0.66), uMine = { value: warm.clone() }, uFirst = { value: 0 }; const f = new THREE.Vector3();
  const add = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...atm, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

  function build() {
    const group = new THREE.Group(); group.name = 'beams'; scene.add(group); const show = (o, order) => { o.frustumCulled = false; o.renderOrder = order; group.add(o); return o; };
    // --- sunbeams: soft ribbons along the light that always turn their flat side to the eye
    const n = (BACK + AHEAD) * 2, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const foot = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aFoot', foot); g.setAttribute('aLook', look); g.instanceCount = 0;
    const mat = add(`attribute vec4 aFoot; attribute vec3 aLook; varying vec2 vP; varying float vA, vSeed; varying vec3 vRay; uniform vec4 uAtm[8];
      void main() { vec3 L = uAtm[4].xyz, p = aFoot.xyz + L * position.y * aLook.x, side = normalize(cross(L, cameraPosition - p)); p += side * position.x * aFoot.w * (1.0 + 0.5 * position.y);
        vRay = p - cameraPosition; float d = length(vRay); vP = position.xy; vSeed = aLook.z; vA = aLook.y * smoothstep(2.0, 9.0, d) * (1.0 - smoothstep(70.0, 105.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      `${ATM_GLSL}\nvarying vec2 vP; varying float vA, vSeed; varying vec3 vRay; uniform vec3 uSun;
      void main() { float across = max(0.0, 1.0 - vP.x * vP.x), ends = smoothstep(0.0, 0.18, vP.y) * (1.0 - smoothstep(0.45, 1.0, vP.y)), t = uAtm[5].x, x = vP.x * 2.4 + vSeed * 40.0;
        float strands = 0.62 + 0.25 * sin(x * 1.7 + t * 0.22) + 0.18 * sin(x * 4.1 - t * 0.31), smoke = 0.8 + 0.2 * sin(vP.y * 9.0 + x - t * 0.5);
        float s = max(dot(normalize(vRay), uAtm[4].xyz), 0.0), a = across * across * ends * strands * smoke * vA * (0.40 + 1.5 * s * s * s);
        vec3 c = uSun * a * (1.0 - atmFog(vRay).a * 0.8); ${OUT} }`, { uSun });
    const shafts = show(new THREE.Mesh(g, mat), SEE.beam);

    // --- dust: a box of specks that repeats around the eye. By day the sun lights it, at night only the headlamps do
    const seeds = new Float32Array(MOTES * 3); for (let i = 0; i < seeds.length; i++) seeds[i] = hash(i, 5); const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const own = { uSun, uMine, uDay: { value: 0 }, uLamp: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uPx: { value: 500 } };
    const motes = show(new THREE.Points(mg, add(`uniform vec4 uAtm[8]; uniform vec3 uSun, uFrom, uDir; uniform vec3 uMine; uniform float uDay, uLamp, uPx; varying vec3 vC;
      void main() { float t = uAtm[5].x, k = position.x * 40.0 + position.z * 17.0; vec3 box = vec3(22.0, 9.0, 22.0), drift = vec3(0.35, -0.05, 0.14) * t + 0.35 * vec3(sin(t * 0.5 + k), sin(t * 0.37 + k * 2.0), cos(t * 0.43 + k));
        vec3 w = mod(position * box + drift - cameraPosition, box) - box * 0.5 + cameraPosition; vec3 ray = w - cameraPosition; float d = length(ray), z = max(0.1, -(viewMatrix * vec4(w, 1.0)).z);
        float s = max(dot(ray / max(d, 0.1), uAtm[4].xyz), 0.0), glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (1.0 + position.y * 2.0) + k * 3.0), 3.0);
        vec3 q = w - uFrom; float f = dot(q, uDir), r = length(q - uDir * f) / (0.4 + max(f, 0.0) * 0.34), lamp = uLamp * step(0.2, f) * exp(-r * r * 2.0) * 3.0 / (2.0 + f);
        float real = 0.011 * uPx / z, size = clamp(real, 1.5, 7.0); vC = (uSun * uDay * (0.16 + 2.2 * s * s * s) + uMine * lamp) * glint * min(1.0, real / size) * smoothstep(0.8, 2.2, d) * (1.0 - smoothstep(8.0, 11.0, d));
        gl_PointSize = size; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      `varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; vec3 c = vC * max(0.0, 1.0 - dot(p, p)); ${OUT} }`, own)), SEE.particle);

    // --- headlamps: a few steps through the cone, from where the eye enters it, stopping at the road
    const cg = new THREE.InstancedBufferGeometry(), cone = new THREE.CylinderGeometry(0.34 * LEN + 0.35, 0.35, LEN, 20, 1).rotateX(Math.PI / 2).translate(0, 0, LEN / 2); cg.index = cone.index; cg.setAttribute('position', cone.attributes.position);
    const cFrom = new THREE.InstancedBufferAttribute(new Float32Array(CONES * 4), 4), cDir = new THREE.InstancedBufferAttribute(new Float32Array(CONES * 4), 4); cg.setAttribute('aFrom', cFrom); cg.setAttribute('aDir', cDir); cg.instanceCount = 0;
    const cones = show(new THREE.Mesh(cg, add(`attribute vec4 aFrom, aDir; uniform vec3 uMine; uniform int uFirst; varying vec3 vL, vEye, vTint; varying vec2 vK;
      void main() { vTint = gl_InstanceID < uFirst ? uMine : vec3(1.0, 0.87, 0.66); vec3 z = aDir.xyz, x = normalize(cross(vec3(0.0, 1.0, 0.0), z)), y = cross(z, x); mat3 M = mat3(x, y, z); vec3 w = aFrom.xyz + M * position; vL = position; vEye = (cameraPosition - aFrom.xyz) * M; vK = vec2(aFrom.w, aDir.w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      `varying vec3 vL, vEye, vTint; varying vec2 vK; uniform vec4 uAtm[8]; uniform int uSteps;
      void main() { vec3 v = normalize(vL - vEye); float st = 17.0 / float(uSteps), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, t = uAtm[5].x;
        for (int i = 0; i < 9; i++) { if (i >= uSteps) break; vec3 p = vL + v * (float(i) + j) * st; if (p.z < 0.0 || p.z > ${LEN}.0 || p.y < -vK.y) break; float R = 0.35 + p.z * 0.34, r = dot(p.xy, p.xy) / (R * R), far = 1.0 - p.z / ${LEN}.0;
          sum += exp(-r * 5.0) * far * far / (0.7 + p.z * 0.16) * (1.0 + 0.35 * sin(p.x * 0.9 + p.z * 0.6 - t * 0.8) * sin(p.y * 1.3 + p.z * 0.35 + t * 0.5)); }
        vec3 c = vTint * sum * vK.x * 0.058 * st; ${OUT} }`, { uSteps: steps, uMine, uFirst })), SEE.beam);
    return { group, shafts, foot, look, motes, own, cones, cFrom, cDir, slot: null };
  }

  /** Every beam belongs to one place on the road, so it stays put while you drive through */
  function place(P, s0) {
    camera.getWorldDirection(f); const h = route.headingAt(clamp(s0, 0, route.length)), up = f.x * Math.sin(h) + f.z * Math.cos(h) >= 0; // most of them where the eye looks, uphill or down
    const i0 = Math.floor(s0 / SLOT) - (up ? BACK : AHEAD); if (i0 === P.slot) return; P.slot = i0; const p = {}; let n = 0;
    for (let i = i0; i < i0 + BACK + AHEAD; i++) for (const side of [0, 1]) {
      const k = i * 2 + side, s = (i + hash(k, 1)) * SLOT; if (s < 2 || s > route.length - 2) continue; const wood = zoneBlend(s, WOODS); if (hash(k, 2) > wood * 0.85 * share) continue;
      const across = hash(k, 3) < 0.25, off = (side ? 1 : -1) * (across ? hash(k, 4) * 3 : route.halfWidthAt(s) + 1 + hash(k, 4) * 10); route.pointAt(s, off, p); const y = across ? p.y : terrain.height(p.x, p.z); if (Math.abs(y - p.y) > 9) continue;
      P.foot.setXYZW(n, p.x, y - 0.4, p.z, 0.5 + 1.3 * hash(k, 6)); P.look.setXYZ(n, 20 + 12 * hash(k, 7), (0.45 + 0.55 * hash(k, 8)) * (0.5 + 0.5 * wood), hash(k, 9)); n++;
    }
    P.shafts.geometry.instanceCount = n; P.foot.needsUpdate = P.look.needsUpdate = true;
  }
  return {
    get parts() { return parts; },
    setQuality(q) { on = q.name !== 'low' && !!q.post; const k = q.name === 'high' ? 1 : q.reach === 'phone' ? 0.5 : 0.7; most = k === 1 ? CONES : 4; steps.value = k === 1 ? 9 : 6; if (k !== share) { share = k; if (parts) parts.slot = null; } if (!on && parts) parts.group.visible = false; },
    update() {
      if (!on) return; const P = parts ||= build(), env = state.env, me = state.player, s = atmosphere.s, night = !!env.dark, sun = atmosphere.cur.sun; P.group.visible = true;
      const look = lookOf(env), dust = env.dust || 0, thin = 0.45 + 0.9 * smoothstep(0.02, 0.25, env.mist), wood = zoneBlend(s, WOODS); uSun.value.set(look.rays).multiplyScalar(night ? 0 : look.beam * 0.34 * sun * thin * (1 - 0.7 * env.rain) * (1 - smoothstep(0.5, 0.75, env.mist))); // thick mist hides the beams
      P.shafts.visible = !night && uSun.value.r > 0.01; if (P.shafts.visible) { place(P, s); P.shafts.visible = P.shafts.geometry.instanceCount > 0; }
      // headlamps show in the air at night, and by day once the mist is thick enough to switch them on
      const lamps = me && (night ? lerp(0.35, 1, smoothstep(0, 0.35, env.mist)) : Math.max(env.lamps > 0.5 ? 0.3 : 0, 1.7 * smoothstep(0.3, 0.7, env.mist))); uFirst.value = 0; lampColour(me, warm, uMine.value); let n = 0;
      const cone = (x, y, z, h, pitch, height, k) => { const c = Math.cos(pitch); P.cFrom.setXYZW(n, x, y, z, k); P.cDir.setXYZW(n, Math.sin(h) * c, Math.sin(pitch), Math.cos(h) * c, height); n++; };
      if (lamps > 0.02) {
        const at = (v, L, k) => { const big = L > 3; cone(v.x + Math.sin(v.heading) * L, v.y + Math.sin(v.pitch || 0) * L + (big ? 1.0 : 0.8), v.z + Math.cos(v.heading) * L, v.heading, (v.pitch || 0) - 0.035, (big ? 1.0 : 0.8) + 0.1, k); };
        if (me.headlights && !state.freeCam || night) uFirst.value = 1, at(me, (me.len || 2) / 2, lamps * (state.cameraMode === 'cab' ? 0.3 : 1)); const c = camera.position;
        for (const v of state.traffic) { if (n >= most) break; if (!v.active || !v.headlights) continue; const d = Math.hypot(v.x - c.x, v.z - c.z); if (d > 95) continue; at(v, v.hl, lamps * 0.8 * (1 - smoothstep(60, 95, d))); }
        P.cFrom.needsUpdate = P.cDir.needsUpdate = true;
      }
      P.cones.geometry.instanceCount = n; P.cones.visible = n > 0;
      const o = P.own; o.uDay.value = night ? 0 : Math.max(wood, dust * 1.3) * (1 - env.rain) * 2.4; o.uLamp.value = night && me ? 0.9 * (1 - env.rain) : 0; P.motes.visible = o.uDay.value + o.uLamp.value > 0.03; o.uPx.value = ctx.renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
      if (me && night) { f.set(Math.sin(me.heading), Math.sin(me.pitch || 0) - 0.03, Math.cos(me.heading)).normalize(); o.uDir.value.copy(f); o.uFrom.value.set(me.x, me.y + 0.9, me.z).addScaledVector(f, (me.len || 2) / 2); }
      P.motes.geometry.setDrawRange(0, Math.round(MOTES * clamp(ctx.quality.particles ?? 1, 0.3, 1)));
    },
  };
}
