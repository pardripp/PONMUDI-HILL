// The ground: cuts the one big triangle sheet from terrain-geo.js into culling chunks and dresses it with a blended
// eight-layer material (wet grass, golden shola grass, leaf litter, soil, gravel, moss, laterite, granite).
import * as THREE from 'three';
import { buildTerrain } from './terrain-geo.js';
import { GROUND_GLSL, surfaceMaterial } from './ground-shader.js';
import { SOLID } from '../core/layers.js';

const MAX_TRIS = 15000, SURFACE = /* glsl */`
  float dist = length(vViewPosition); gStart(dist); vec3 N = normalize(gN); Ground g = Ground(vec3(0.0), vec3(0.0), 0.0, 0.0001);
  vec3 n1 = texture2D(gNoise, gP.xz * 0.0043).rgb, n2 = gPatch(dist);
  gFlat(g, 0, gW0.x); gFlat(g, 1, gW0.y); gFlat(g, 2, gW0.z); gFlat(g, 3, gW0.w); gFlat(g, 4, gW1.x); gFlat(g, 5, gW1.y); gSteep(g, 6, gW1.z * (1.0 - 0.65 * gFar), N); gSteep(g, 7, gW1.w, N);
  C = gMacro(g.c / g.w, n1, n2); R = g.r / g.w; AO = gX.y;
  float bump = 1.15 / (1.0 + dist * 0.012); Nw = normalize(N + g.n / g.w * bump);
  // Wind running through the hill grass: soft bands of light that travel across the slope
  float blades = gW0.y * smoothstep(8.0, 40.0, dist); if (blades > 0.02) { vec2 q = gP.xz + (n1.rg - 0.5) * 60.0; float t = uAtm[5].x, gust = sin(dot(q, vec2(0.16, 0.07)) - t * 1.5 + 1.3 * sin(dot(q, vec2(-0.05, 0.11)) + t * 0.3)) * (0.5 + 0.5 * sin(dot(q, vec2(0.021, -0.017)) - t * 0.35)); C *= 1.0 + 0.16 * blades * gust / (1.0 + dist * 0.0025); }
  // Seen from afar, forest is a sea of tree crowns, not a floor of leaves
  float crown = gX.x * smoothstep(70.0, 260.0, dist);
  if (crown > 0.01) {
    vec3 t1 = texture2D(gNoise, gP.xz * 0.031).rgb, t2 = texture2D(gNoise, gP.zx * 0.0085 + 0.5).rgb, t3 = texture2D(gNoise, gP.xz * 0.0017 + 0.2).rgb; float lump = clamp(t1.r * 0.75 + t1.b * 0.35 - 0.05, 0.0, 1.0);
    vec3 leaf = mix(vec3(0.020, 0.036, 0.012), vec3(0.082, 0.108, 0.030), lump * (0.55 + 0.6 * t2.r)); leaf = mix(leaf, leaf * vec3(1.35, 1.12, 0.72), smoothstep(0.45, 0.8, t2.g)); leaf = mix(leaf, leaf * vec3(0.72, 0.92, 0.95), smoothstep(0.4, 0.75, t3.r));
    C = mix(C, leaf, crown); Nw = normalize(mix(Nw, normalize(N + vec3(t1.g - 0.5, 0.0, t1.b - 0.5) * 2.6 + vec3(t2.g - 0.5, 0.0, t2.b - 0.5) * 1.2), crown)); AO *= mix(1.0, 0.45 + 0.75 * lump, crown); R = mix(R, 0.9, crown);
  }
  float wet = uAtm[5].y, pool = 0.0;
#ifdef GROUND_FINE
  if (dist < 45.0) { float close = 1.0 - smoothstep(25.0, 45.0, dist), bare = gW0.w + gW1.x + gW0.z * 0.7; vec3 f1 = texture2D(gNoise, gP.xz * 0.31 + 0.2).rgb;
    // grit and hollows, seen only from close by
    C *= mix(1.0, 0.72 + 0.56 * texture2D(gNoise, gP.zx * 1.9).g, 0.8 * (1.0 - smoothstep(4.0, 16.0, dist)));
    // moss spreads over cut banks and boulders where the hill stays wet
    float cushion = smoothstep(0.50, 0.66, f1.r * 0.6 + f1.g * 0.25 + 0.16 * wet + 0.10 * N.y) * (gW1.z + gW1.w) * smoothstep(0.42, 0.75, wet) * close * (1.0 - smoothstep(0.55, 0.9, n1.b) * 0.5);
    if (cushion > 0.01) { C = mix(C, mix(vec3(0.022, 0.040, 0.008), vec3(0.090, 0.125, 0.026), clamp(dot(C, vec3(2.6)) + f1.b * 0.35, 0.0, 1.0)), cushion * 0.85); R = mix(R, 0.95, cushion); }
    // rain collects in the flat, bare places
    pool = smoothstep(0.60, 0.68, n2.r * 0.55 + f1.r * 0.30 + 0.14 * wet + 0.05) * smoothstep(0.955, 0.985, N.y) * smoothstep(0.25, 0.6, bare) * smoothstep(0.5, 0.8, wet) * close;
    if (pool > 0.01) { vec2 c = floor(gP.xz * 3.0), f = fract(gP.xz * 3.0) - 0.5; float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), t = fract(uAtm[5].x * 1.4 + h), d = length(f); vec2 rp = f / max(d, 0.01) * sin((d - t * 0.5) * 60.0) * exp(-abs(d - t * 0.5) * 22.0) * (1.0 - t) * uAtm[5].z * 0.5 * step(dist, 25.0);
      Nw = normalize(mix(Nw, vec3(rp.x, 1.0, rp.y), pool)); C *= mix(1.0, 0.42, pool); }
  }
#endif
  SP = 0.16 + 0.5 * gW1.w + 0.25 * gW1.x; C *= 1.0 - 0.30 * wet * (0.35 + 0.65 * max(gW1.x, gW0.w)); R = clamp(R - 0.22 * wet * (gW1.x + gW1.w * 0.8 + gW0.w * 0.6), 0.35, 1.0);
  R = mix(R, 0.07, pool); SP = mix(SP, 1.0, pool);
`;

export async function createTerrain(ctx, tex) {
  const g = await buildTerrain(ctx.terrain), { pos, index } = g;
  const uniforms = { gCol: { value: tex.ground }, gNrm: { value: tex.groundN }, gNoise: { value: tex.noise } };
  const material = surfaceMaterial({ key: 'w-terrain', uniforms, surface: SURFACE,
    vertexPars: 'attribute vec4 aW0, aW1, aX; varying vec4 gW0, gW1, gX; varying vec3 gP, gN;', vertexMain: 'gP = position; gN = normal; gW0 = aW0; gW1 = aW1; gX = aX;',
    pars: `varying vec4 gW0, gW1, gX; varying vec3 gN;\n${GROUND_GLSL}` });
  material.name = 'terrain';

  // Quadtree split by triangle centre until each piece is small enough to cull usefully
  const tris = new Uint32Array(index.length / 3); for (let i = 0; i < tris.length; i++) tris[i] = i;
  const cx = (t) => pos[index[t * 3] * 3], cz = (t) => pos[index[t * 3] * 3 + 2], pieces = [];
  const split = (list, x0, z0, x1, z1) => {
    if (list.length < 40) { if (list.length) pieces.push(list); return; } if (list.length <= MAX_TRIS || x1 - x0 < 200) { pieces.push(list); return; }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = [[], [], [], []]; for (const t of list) q[(cx(t) > mx ? 1 : 0) + (cz(t) > mz ? 2 : 0)].push(t);
    split(q[0], x0, z0, mx, mz); split(q[1], mx, z0, x1, mz); split(q[2], x0, mz, mx, z1); split(q[3], mx, mz, x1, z1);
  };
  split(tris, -6000, -7200, 8400, 6200); await new Promise((r) => setTimeout(r));
  const group = new THREE.Group(); group.name = 'terrain'; const remap = new Int32Array(g.count).fill(-1);
  for (const list of pieces) {
    const used = [], ix = new Uint32Array(list.length * 3); let n = 0;
    for (const t of list) for (let k = 0; k < 3; k++) { const v = index[t * 3 + k]; if (remap[v] < 0) { remap[v] = used.length; used.push(v); } ix[n++] = remap[v]; }
    const m = used.length, P = new Float32Array(m * 3), N = new Float32Array(m * 3), W0 = new Uint8Array(m * 4), W1 = new Uint8Array(m * 4), E = new Uint8Array(m * 4);
    for (let i = 0; i < m; i++) { const v = used[i]; remap[v] = -1; for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos[v * 3 + k]; N[i * 3 + k] = g.nor[v * 3 + k]; } for (let k = 0; k < 4; k++) { W0[i * 4 + k] = g.W[v * 8 + k]; W1[i * 4 + k] = g.W[v * 8 + 4 + k]; E[i * 4 + k] = g.EX[v * 4 + k]; } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('aW0', new THREE.BufferAttribute(W0, 4, true)); geo.setAttribute('aW1', new THREE.BufferAttribute(W1, 4, true)); geo.setAttribute('aX', new THREE.BufferAttribute(E, 4, true));
    geo.setIndex(m < 65536 ? new THREE.BufferAttribute(Uint16Array.from(ix), 1) : new THREE.BufferAttribute(ix, 1)); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = SOLID.ground; mesh.name = 'ground'; group.add(mesh); // after the road: most of it is then hidden and cheap
  }
  /** Full: grit, moss on the banks and puddles near the eye. Light leaves them out */
  const setDetail = (on) => { if (!!material.defines.GROUND_FINE === on) return; if (on) material.defines.GROUND_FINE = 1; else delete material.defines.GROUND_FINE; material.needsUpdate = true; };
  ctx.scene.add(group); return { group, material, setDetail };
}
