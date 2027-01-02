// Turns the planned places into meshes: one per stretch of land, one for all boards, plus blinking lamps and the spring.
import * as THREE from 'three';
import { drawSigns } from './signs.js';
import { uniforms } from './materials.js';
import { SEE } from '../core/layers.js';
import { decalMaterial, setBuildingDetail } from './building-look.js';
import { setTheme } from './palette.js';
import { drawLoose } from './street.js';

export async function drawPlaces({ ctx, group, W, material, pause }) {
  const S = W.sites, parts = [], marks = [], near = [], stain = decalMaterial(material.userData.tex, material.userData.noise); let reach = 900, close = 80, stains = true, props = true;
  const scene = () => { const s = ctx.settings?.scene; setTheme(s?.homes, s?.seed); }; scene(); ctx.bus?.on('settings', (e) => { if (e.key === 'scene') scene(); });
  for (const k of S.cells.values()) { if (!k.count) continue; const g = k.geometry(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.name = 'place'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); parts.push(m);
    const d = k.marks(); if (d) { d.computeBoundingSphere(); const q = new THREE.Mesh(d, stain); q.name = 'marks'; q.receiveShadow = true; q.matrixAutoUpdate = false; q.renderOrder = SEE.groundMark; group.add(q); marks.push(q); }
    if (k.near?.count) { const d = k.near.geometry(); d.computeBoundingSphere(); const q = new THREE.Mesh(d, material); q.name = 'near'; q.receiveShadow = true; q.matrixAutoUpdate = false; group.add(q); near.push(q); } await pause(); }
  // loose street things live in meshes of their own, because another variety number deals them out again
  const loose = []; let seed = ctx.settings?.scene?.seed | 0;
  const deal = () => { for (const m of loose) { group.remove(m); m.geometry.dispose(); } loose.length = 0; for (const k of drawLoose(S, seed)) { const g = k.geometry(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.name = 'street'; m.castShadow = shade; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); loose.push(m); } }; let shade = true; deal();
  ctx.bus?.on('settings', (e) => { const n = ctx.settings?.scene?.seed | 0; if (e.key === 'scene' && n !== seed) { seed = n; deal(); } }); await pause();
  const contact = ctx.world?.contact; if (contact?.fix) for (const c of S.shadows || []) contact.fix(...c);
  const { mesh } = await drawSigns(S.signs, ctx.quality.aniso || 4); group.add(mesh); await pause();
  // blinking lamps: soft round glow, always facing the camera
  const lamps = S.beacons.map((b) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: b.colour, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true })); m.position.copy(b.p); m.scale.setScalar(b.size); m.name = 'lamp'; group.add(m); return { m, b }; });
  const water = spring(S.waters); if (water) group.add(water);
  let t = 0; return {
    update(dt) { t += dt; const eye = uniforms.uEye.value; for (const { m, b } of lamps) { const on = Math.max(0, Math.sin(t / b.period * Math.PI * 2)); m.material.opacity = 0.25 + 0.75 * on; m.visible = eye.distanceToSquared(m.position) < 1.4e6; } for (const p of parts) { const c = p.geometry.boundingSphere; p.visible = eye.distanceTo(c.center) - c.radius < reach; } for (const p of loose) { const c = p.geometry.boundingSphere; p.visible = props && eye.distanceTo(c.center) - c.radius < reach * 0.3; } for (const p of near) { const c = p.geometry.boundingSphere; p.visible = eye.distanceTo(c.center) - c.radius < close; } for (const p of marks) { const c = p.geometry.boundingSphere; p.visible = stains && eye.distanceTo(c.center) - c.radius < 130; } },
    setQuality(q) { reach = q.name === 'high' ? 900 : q.name === 'medium' ? 600 : 380; for (const p of parts) p.castShadow = !!q.shadows; shade = !!q.shadows; for (const p of loose) p.castShadow = shade; const lite = q.name === 'low' || q.detail === 'light'; stains = !lite; props = q.name !== 'low'; close = q.name === 'high' ? 80 : q.name === 'medium' ? 45 : -1e9; for (const p of near) p.castShadow = q.name === 'high' && !!q.shadows; setBuildingDetail([material], lite); },
  };
}
let glow; function glowTexture() { if (glow) return glow; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); glow = new THREE.CanvasTexture(c); return glow; }

/** Falling water at the mossy rock, and its small pool */
function spring(list) {
  if (!list.length) return null; const P = [], N = [], U = [], I = [];
  for (const w of list) { if (w.pool) { const b = P.length / 3; P.push(...w.pool); N.push(0, 1, 0); U.push(9.5, 0.5); for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2; P.push(w.pool[0] + Math.cos(a) * w.r, w.pool[1], w.pool[2] + Math.sin(a) * w.r); N.push(0, 1, 0); U.push(9.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4); if (i) I.push(b, b + i + 1, b + i); } continue; }
    const sx = Math.cos(w.yaw), sz = -Math.sin(w.yaw); let prev = -1, along = 0; w.pts.forEach((p, i) => { if (i) along += Math.hypot(p[0] - w.pts[i - 1][0], p[1] - w.pts[i - 1][1], p[2] - w.pts[i - 1][2]); const b = P.length / 3; for (let j = 0; j <= 4; j++) { const e = j / 4 - 0.5; P.push(p[0] + sx * e * w.w[i], p[1] + 0.06 * Math.cos(e * 9), p[2] + sz * e * w.w[i]); N.push(-sz * 0.4 + 0, 0.6, sx * 0.4); U.push(j / 4, along); } if (prev >= 0) for (let j = 0; j < 4; j++) I.push(prev + j, b + j, prev + j + 1, prev + j + 1, b + j, b + j + 1); prev = b; }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ color: '#cfe0e2', roughness: 0.12, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { USE_UV: '' } });
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = uniforms.uTime; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }')
    .replace('#include <map_fragment>', 'float still = step(5.0, vUv.x); float n = mix(vn(vec2(vUv.x * 9.0, vUv.y * 2.2 - uTime * 2.6)) * 0.6 + vn(vec2(vUv.x * 23.0, vUv.y * 5.0 - uTime * 4.1)) * 0.4, 0.3 + 0.18 * vn(vUv * 14.0 + uTime * 0.4), still); float edge = mix(smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x), 1.0, still); diffuseColor.rgb = mix(vec3(0.16, 0.24, 0.22), vec3(0.9, 0.95, 0.95), smoothstep(0.35, 0.75, n)); diffuseColor.a = edge * mix(0.35 + 0.6 * smoothstep(0.3, 0.6, n), 0.72, still);'); };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'spring'; mesh.receiveShadow = true; return mesh;
}
