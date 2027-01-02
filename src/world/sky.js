// The sky: a full-screen gradient with a soft sun and two cloud layers, plus the sea of cloud seen from the summit.
// There is no dome and no sun sprite, so there is no edge, disc or seam anywhere; the horizon is the same air colour the
// terrain fades into.
import * as THREE from 'three';
import { ATM, ATM_GLSL } from './atmosphere.js';
import { lookOf } from './daylight.js';
import { SOLID, SEE } from '../core/layers.js';

const SKY_GLSL = /* glsl */`
uniform sampler2D tCloud; uniform float uEnv, uStars; uniform vec3 uLook[6]; varying vec3 vDir; // horizon, zenith, glow, lit, shade, ground
// x = opacity, y = thickness. A little mip bias keeps the painted noise soft
vec2 cloud(vec2 p, float cover) { float a = texture2D(tCloud, p, 1.6).r, b = texture2D(tCloud, p * 2.3 + 0.37, 1.4).r, c = texture2D(tCloud, p * 6.1 + 0.11, 1.2).r, d = a * 0.62 + b * 0.27 + c * 0.13; return vec2(smoothstep(0.98 - cover - 0.10, 0.98 - cover + 0.34, d), d); }
float star(vec3 v) { vec3 p = v * 110.0, c = floor(p), f = fract(p) - 0.5; float h = fract(sin(dot(c, vec3(12.99, 78.23, 37.72))) * 43758.5); vec3 o = (vec3(fract(h * 91.7), fract(h * 47.3), fract(h * 23.1)) - 0.5) * 0.6; return step(0.955, h) * smoothstep(0.16, 0.0, length(f - o)) * (0.3 + 0.7 * fract(h * 613.0)) * (0.8 + 0.2 * sin(uAtm[5].x * 2.0 + h * 400.0)); }
// The Milky Way: a broad ragged band of light with a dark lane down the middle
vec3 milky(vec3 v) {
  const vec3 pole = vec3(0.62, 0.38, -0.686); float d = dot(v, pole); vec2 p = vec2(dot(v, vec3(0.742, 0.0, 0.670)), dot(v, vec3(-0.255, 0.925, 0.282)));
  float n = (texture2D(tCloud, p * 0.55 + 0.2, 2.5).r + texture2D(tCloud, p.yx * 0.6 + 0.7, 2.5).r) * 0.5, f = (texture2D(tCloud, p * 1.3 + 0.6, 2.0).r + texture2D(tCloud, p.yx * 1.5 + 0.1, 2.0).r) * 0.5, band = exp(-d * d * 26.0), lane = exp(-pow((d + (n - 0.5) * 0.22) * 15.0, 2.0)) * smoothstep(0.35, 0.65, f);
  return (vec3(0.055, 0.060, 0.085) + vec3(0.05, 0.03, 0.015) * n) * band * (0.35 + 4.0 * n * f) * (1.0 - 0.75 * lane);
}
vec3 nightSky(vec3 v) {
  float up = max(v.y, 0.0), m = max(dot(v, uAtm[4].xyz), 0.0), t = uAtm[5].x; vec3 c = mix(vec3(0.040, 0.062, 0.110), vec3(0.006, 0.013, 0.036), pow(up, 0.45));
  float face = smoothstep(0.99962, 0.99975, m), k = 0.0; vec2 q = v.xz / (v.y + 0.16); if (v.y > 0.0) k = cloud(q * 0.20 + vec2(t * 0.0011, t * 0.0004), uAtm[6].w).x * smoothstep(0.015, 0.16, v.y);
  c += uEnv > 0.5 ? vec3(0.0) : vec3(0.85, 0.9, 1.0) * (star(v) * 3.6 + star(v.zxy * 1.9 + 3.0) * 1.3) * smoothstep(0.02, 0.25, v.y) + milky(v) * smoothstep(0.02, 0.35, v.y); c = mix(c, vec3(0.030, 0.036, 0.050) + vec3(0.10, 0.11, 0.13) * pow(m, 24.0), k * 0.85);
  c += vec3(0.62, 0.72, 0.95) * (pow(m, 900.0) * 0.16 + pow(m, 60.0) * 0.035); if (uEnv < 0.5) c = mix(c, vec3(1.5, 1.45, 1.3) * (0.80 + 0.25 * texture2D(tCloud, v.xy * 22.0, 1.0).r), face * (1.0 - k * 0.8));
  vec4 f = atmFog(vec3(v.x, max(v.y, 0.0), v.z) * 9000.0); return mix(c, f.rgb, f.a * (1.0 - face * 0.5));
}
float heapTop(float az, float cover) { float a = az * 96.0, i = floor(a), f = a - i; f = f * f * (3.0 - 2.0 * f); float h = mix(textureLod(tCloud, vec2((i + 0.5) / 32.0, 0.31), 5.0).r, textureLod(tCloud, vec2((i + 1.5) / 32.0, 0.31), 5.0).r, f); return 0.015 + 0.19 * smoothstep(0.40, 0.74, h) * (0.5 + cover); }
float puffs(vec2 p) { return textureLod(tCloud, p, 3.0).r * 0.55 + textureLod(tCloud, p * 3.0 + 0.23, 2.5).r * 0.30 + textureLod(tCloud, p * 7.0 + 0.61, 2.0).r * 0.15; }
vec3 skyColor(vec3 v) {
  if (uAtm[7].x > 0.5) return nightSky(v);
  float up = max(v.y, 0.0), sun = max(dot(v, uAtm[4].xyz), 0.0), t = uAtm[5].x, cover = uAtm[6].w;
  vec3 c = mix(uLook[0], uLook[1], pow(up, 0.50)); // horizon to zenith
  c = mix(c, uLook[2], pow(sun, 6.0) * 0.50) + uAtm[6].rgb * (pow(sun, 48.0) * 0.55 + pow(sun, 700.0) * 5.0);
  if (uStars > 0.01 && uEnv < 0.5) c += vec3(0.85, 0.9, 1.0) * star(v) * uStars * smoothstep(0.15, 0.5, v.y);
  if (v.y > 0.0) {
    // far cumulus heaped along the horizon: round tops in the light, flat grey bases
    float az = atan(v.x, v.z) * 0.15915494 + t * 0.00002; vec2 hp = vec2(az * 6.0, v.y * 1.0);
    float topY = heapTop(az, cover); if (v.y < topY * 1.45) { float puff = puffs(hp), edge = topY * (0.50 + 0.95 * puff) - v.y, k0 = smoothstep(-0.002, 0.026, edge) * smoothstep(0.03, 0.09, topY) * smoothstep(-0.01, 0.05, v.y);
    float shine = clamp(0.46 + (puff - puffs(hp + vec2(0.010, 0.020))) * 2.6 + 0.35 * smoothstep(0.07, 0.0, edge), 0.0, 1.0); vec3 hc = mix(vec3(0.50, 0.58, 0.70) * uLook[4], vec3(1.14, 1.04, 0.92) * uLook[3], shine) * (1.0 + 0.5 * pow(sun, 8.0));
    c = mix(c, hc, k0 * 0.72); }
    vec2 q = v.xz / (v.y + 0.16); float fade = smoothstep(0.015, 0.16, v.y);
    float ci = texture2D(tCloud, q * 0.11 + vec2(t * 0.0004, 0.2), 2.0).b; c = mix(c, vec3(1.0, 0.95, 0.88) * uLook[3] * (0.85 + 0.6 * pow(sun, 8.0)), smoothstep(0.45, 0.95, ci) * 0.45 * fade);
    vec2 p = q * 0.20 + vec2(t * 0.0011, t * 0.0004); vec2 k = cloud(p, cover); float toSun = cloud(p + uAtm[4].xz * 0.03, cover).y;
    float lit = clamp(0.62 + (k.y - toSun) * 4.2, 0.0, 1.0), body = mix(1.0, 0.62, smoothstep(0.5, 0.95, k.y));
    vec3 cc = mix(vec3(0.44, 0.49, 0.56) * uLook[4], vec3(1.05, 0.96, 0.84) * uLook[3], lit * body) * (1.0 + 0.7 * pow(sun, 10.0) * (1.0 - k.x)); c = mix(c, cc, k.x * 0.88 * fade);
  }
  vec4 f = atmFog(vec3(v.x, max(v.y, 0.0), v.z) * 9000.0); return mix(c, f.rgb, f.a);
}`;

// Height of the cloud sheet. Sampling is eased between texels, so the billows are round and never show creases.
const BILLOW = /* glsl */`uniform sampler2D tCloud;
  float soft(vec2 p, float size, float lod) { p = p * size + 0.5; vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return textureLod(tCloud, (i + f - 0.5) / size, lod).r; }
  float billow(vec2 p) { vec2 w = vec2(uAtm[5].x * 0.6, uAtm[5].x * 0.25); return soft((p + w) * 0.00034, 64.0, 4.0) * 62.0 + soft((p - w) * 0.0013 + 0.3, 64.0, 4.0) * 34.0; }`;

export function createSky(ctx, tCloud) {
  const { scene, renderer } = ctx, uniforms = { uAtm: { value: ATM }, tCloud: { value: tCloud }, uEnv: { value: 0 }, uStars: { value: 0 }, uLook: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.ShaderMaterial({ uniforms, depthWrite: false, depthFunc: THREE.LessEqualDepth, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vDir; void main() { gl_Position = vec4(position.xy, 1.0, 1.0); vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vDir = (v.xyz / v.w) * mat3(viewMatrix); }',
    fragmentShader: `${ATM_GLSL}\n${SKY_GLSL}\nvoid main() { vec3 v = normalize(vDir); vec3 c = skyColor(v);
      if (uEnv > 0.5) c = mix(min(c, vec3(3.0)), mix(uLook[5], vec3(0.0033, 0.0042, 0.0021), uAtm[7].x), smoothstep(0.02, -0.12, v.y)); // the environment map sees dark ground below
      gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }` });
  const sky = new THREE.Mesh(tri, mat); sky.frustumCulled = false; sky.renderOrder = SOLID.sky; sky.name = 'sky'; scene.add(sky);

  // Sea of cloud: a wide billowing sheet at the top of the mist layer. The mist below it swallows the hillside softly,
  // so there is no hard line where cloud meets ground.
  const pos = [0, 0, 0], idx = [], rings = 60, seg = 96; for (let r = 1; r <= rings; r++) { const d = 14 * r + 6200 * (r / rings) ** 4; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(a) * d, 0, Math.sin(a) * d); const p = 1 + (r - 1) * seg + i, q = 1 + (r - 1) * seg + (i + 1) % seg; if (r === 1) idx.push(0, q, p); else idx.push(p - seg, q - seg, p, q - seg, q, p); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const seaMat = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; uniform vec4 uAtm[8]; ${BILLOW}
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y += billow(w.xz) - 41.0; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${ATM_GLSL}\nuniform vec3 uLook[6]; varying vec3 vP; ${BILLOW}
      float den(vec2 p) { return billow(p) + soft((p + uAtm[5].x * 0.4) * 0.0036, 128.0, 3.0) * 20.0 * exp(-distance(p, cameraPosition.xz) * 0.0009); }
      void main() { float e = 26.0, h = den(vP.xz); vec3 n = normalize(vec3(h - den(vP.xz + vec2(e, 0.0)), e * 1.7, h - den(vP.xz + vec2(0.0, e)))); vec3 ray = vP - cameraPosition; float d = length(ray); vec3 v = ray / d;
        float l = clamp(dot(n, uAtm[4].xyz) * 0.75 + 0.32, 0.0, 1.0), hollow = smoothstep(28.0, 66.0, h), sun = max(dot(v, uAtm[4].xyz), 0.0);
        vec3 c = mix(vec3(0.58, 0.65, 0.75) * uLook[4], vec3(1.12, 1.00, 0.87) * uLook[3], l * (0.55 + 0.45 * hollow)) + vec3(0.65, 0.67, 0.68) * uLook[2] * pow(sun, 8.0) * 0.35;
        float far = smoothstep(0.10, 0.92, 1.0 - exp(-d * 0.00058)); vec4 air = atmFog(vec3(v.x, 0.0, v.z) * 9000.0); c = mix(c, vec3(0.075, 0.095, 0.145) * (0.45 + 0.9 * l) + vec3(0.10, 0.12, 0.17) * pow(sun, 8.0), uAtm[7].x); c = mix(c, air.rgb, far);
        float a = uAtm[5].w * smoothstep(40.0, 150.0, d) * smoothstep(-2.0, 26.0, cameraPosition.y - vP.y);
        gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
  const sea = new THREE.Mesh(g, seaMat); sea.frustumCulled = false; sea.renderOrder = SEE.cloudSea; sea.visible = false; sea.name = 'cloud-sea'; scene.add(sea);

  /** Light from the sky for every PBR material, made from this very sky so reflections always match */
  function makeEnvironment() {
    const L = lookOf(ctx.state.env); [L.horizon, L.zenith, L.glow, L.lit, L.shade, L.ground].forEach((v, i) => uniforms.uLook.value[i].fromArray(v)); uniforms.uStars.value = L.stars * 3;
    const s = new THREE.Scene(), m = sky.clone(); s.add(m); uniforms.uEnv.value = 1; const pm = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    const rt = pm.fromScene(s, 0, 0.1, 100, { size: 128 }); renderer.toneMapping = tm; uniforms.uEnv.value = 0; pm.dispose(); scene.environment?.dispose?.(); scene.environment = rt.texture;
  }
  return { sky, sea, makeEnvironment, update() { const c = ctx.camera.position; sea.visible = ATM[23] > 0.01 && c.y > ATM[11]; sea.position.set(c.x, ATM[11], c.z); } };
}
