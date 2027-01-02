// Air: distance haze, valley mist and the sea of cloud, as ONE function used by every material in the game and by the sky.
// It is patched into three's own fog chunks, so any module's materials get it with no extra work. World settings change
// smoothly with the player's distance along the road (KEYS below).
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/noise.js';
import { nightMist } from '../modes/rules.js';
import { lookOf } from './daylight.js';

/** Shared uniform, eight vec4s, handed to every material by reference:
 *  0 cool horizon colour | 1 colour toward the sun | 2 mist colour, w = height of the mist layer (m)
 *  3 haze density, 1/haze height, mist layer density, 1/mist layer height | 4 sun direction, w = even mist density
 *  5 time, wetness, rain, sea-of-cloud opacity | 6 sun colour x strength, w = cloud cover
 *  7 x = night (0 day, 1 night), y = depth of the cloud shadows on the land, z = how patchy the mist is */
export const ATM = new Float32Array(32);

export const ATM_GLSL = /* glsl */`
uniform vec4 uAtm[8];
// density that halves with height, integrated along the view ray (as a fraction of its length)
float atmLayer(float y0, float dy, float level, float k) { float a = clamp((level - y0) * k, -30.0, 4.5), t = clamp(dy * k, -30.0, 30.0); return exp(a) * (abs(t) < 0.001 ? 1.0 : (1.0 - exp(-t)) / t); }
// Mist comes in banks that drift with the wind. Measured at most 80 m out, so sky and land at the end of a ray always agree
float atmBanks(vec3 v, float d) {
  vec2 p = cameraPosition.xz + v.xz * min(d, 80.0) * 0.6; float t = uAtm[5].x, h = cameraPosition.y + v.y * min(d, 80.0) * 0.6;
  float n = sin(p.x * 0.046 + t * 0.13 + 1.7 * sin(p.y * 0.031 - t * 0.08)) * sin(p.y * 0.053 - t * 0.10 + h * 0.07 + 1.4 * sin(p.x * 0.027 + 2.0)) + 0.4 * sin(p.x * 0.11 - p.y * 0.09 + h * 0.16 + t * 0.21);
  return 1.0 + uAtm[7].z * n * smoothstep(4.0, 40.0, d);
}
// 1 = open sun, less = under a passing cloud. Seen from the summit, the shadows slide over the hills
float atmShade(vec3 w) {
  vec2 q = (w.xz + vec2(6.5, 2.6) * uAtm[5].x) * 0.0105; float n = sin(q.x + 1.9 * sin(q.y * 0.7 + 1.0)) + sin(q.y * 1.1 + 1.6 * sin(q.x * 0.6)) + 0.45 * sin(q.x * 2.3 - q.y * 1.9);
  return 1.0 - uAtm[7].y * smoothstep(0.25, 1.35, n);
}
// rgb = colour of the air along this ray (world space, from the camera), a = how much of it covers what is behind
vec4 atmFog(vec3 ray) {
  float d = length(ray); vec3 v = ray / max(d, 0.0001);
  float th = uAtm[3].x * atmLayer(0.0, ray.y, 0.0, uAtm[3].y) * d;
  float tm = (uAtm[4].w * atmLayer(0.0, ray.y, 0.0, 0.009) + uAtm[3].z * atmLayer(cameraPosition.y, ray.y, uAtm[2].w, uAtm[3].w)) * d;
  if (uAtm[7].z > 0.01) tm *= atmBanks(v, d);
  float sun = max(dot(v, uAtm[4].xyz), 0.0), s2 = sun * sun;
  vec3 air = mix(uAtm[0].rgb, uAtm[1].rgb, s2 * s2 * s2 * 0.80 + s2 * 0.08), mist = uAtm[2].rgb * (0.92 + 0.3 * s2 * sun);
  return vec4(mix(air, mist, clamp(tm / (th + tm + 0.0001), 0.0, 1.0)), 1.0 - exp(-min(th + tm, 40.0)));
}`;

export function patchFog() {
  const C = THREE.ShaderChunk; if (C.atmPatched) return; C.atmPatched = '// done';
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRay = mvPosition.xyz * mat3( viewMatrix );\n#endif';
  C.fog_pars_fragment = `${C.fog_pars_fragment}\n#ifdef USE_FOG\n varying vec3 vFogRay;\n${ATM_GLSL}\n void atmApply( inout vec4 c ) { vec4 f = atmFog( vFogRay ); c.rgb = mix( c.rgb, f.rgb, f.a ); }\n#endif`;
  // Fog belongs before tone mapping (light, not paint). Materials without that chunk still get it at the usual place.
  C.tonemapping_fragment = `#ifdef USE_FOG\n #define ATM_DONE\n atmApply( gl_FragColor );\n#endif\n${C.tonemapping_fragment}`;
  C.fog_fragment = '#if defined( USE_FOG ) && ! defined( ATM_DONE )\n atmApply( gl_FragColor );\n#endif';
  THREE.UniformsLib.fog.uAtm = { value: ATM };
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) u.uAtm = { value: ATM }; }
  const info = 'getDirectionalLightInfo( directionalLight, directLight );';
  C.lights_fragment_begin = C.lights_fragment_begin.replace(info, `${info}\n#ifdef USE_FOG\n if ( uAtm[ 7 ].y > 0.01 ) directLight.color *= atmShade( cameraPosition + vFogRay );\n#endif`);
  C.lights_fragment_end += `\n#if defined( RIM ) && defined( USE_FOG )\n { vec3 rs = ( viewMatrix * vec4( uAtm[ 4 ].xyz, 0.0 ) ).xyz; float re = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
   reflectedLight.directDiffuse += uAtm[ 6 ].rgb * ( 0.25 + 0.75 * diffuseColor.rgb ) * re * smoothstep( -0.3, 0.9, dot( geometryNormal, rs ) ) * ( 0.25 + 0.75 * saturate( - dot( geometryViewDir, rs ) ) ) * 0.5; }\n#endif`;
  // Shadows fade out toward the edge of the shadow map instead of ending in a line
  const a = 'return mix( 1.0, shadow, shadowIntensity );', b = 'vec2 atmE = abs( shadowCoord.xy * 2.0 - 1.0 ); return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.78, 0.98, max( atmE.x, atmE.y ) ) ) );';
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.split(a).join(b);
}

/** A soft bright edge toward the sun (or moon) that lifts a figure off what is behind it. Any standard material can have it */
export const rim = (material) => { material.defines = { ...material.defines, RIM: 1 }; material.needsUpdate = true; return material; };

const col = (hex) => new THREE.Color(hex);
// Everything that changes along the road. `level` = top of the mist layer: metres relative to the road, or absolute with `abs`.
const keys = (route) => { const P = route.pinStart, E = route.pinEnd; return [
  { s: 0, haze: 5e-4, mist: 0.8e-4, layer: 0.0022, level: -3, k: 0.25, rain: 0, wet: 0.45, sun: 1, cover: 0.42 },
  { s: 900, haze: 5e-4, mist: 1e-4, layer: 0.003, level: -4, k: 0.25, rain: 0, wet: 0.5, sun: 1, cover: 0.42 },
  { s: 1130, haze: 5.5e-4, mist: 2.5e-4, layer: 0.010, level: -4.2, k: 0.5, rain: 0, wet: 0.6, sun: 0.95, cover: 0.45 },
  { s: 1400, haze: 5.5e-4, mist: 3e-4, layer: 0.004, level: -12, k: 0.12, rain: 0, wet: 0.6, sun: 0.95, cover: 0.45 },
  { s: 2700, haze: 5e-4, mist: 2e-4, layer: 0.007, level: -34, k: 0.07, rain: 0, wet: 0.5, sun: 1, cover: 0.4 },
  { s: P[9], haze: 5.5e-4, mist: 8e-4, layer: 0.009, level: -30, k: 0.06, rain: 0, wet: 0.5, sun: 0.95, cover: 0.5 },
  { s: P[10] + 60, haze: 8e-4, mist: 6e-3, layer: 0.010, level: -24, k: 0.05, rain: 0, wet: 0.7, sun: 0.7, cover: 0.65 },
  { s: P[12], haze: 8e-4, mist: 1.15e-2, layer: 0.010, level: -20, k: 0.05, rain: 0, wet: 0.85, sun: 0.45, cover: 0.8 },
  { s: E[12] + 60, haze: 8e-4, mist: 1.7e-2, layer: 0.008, level: -20, k: 0.05, rain: 0.55, wet: 1, sun: 0.38, cover: 0.9 },
  { s: P[14], haze: 8e-4, mist: 1.75e-2, layer: 0.008, level: -20, k: 0.05, rain: 0.7, wet: 1, sun: 0.36, cover: 0.9 },
  { s: E[14] + 90, haze: 8e-4, mist: 1.5e-2, layer: 0.009, level: -20, k: 0.05, rain: 0.15, wet: 0.95, sun: 0.4, cover: 0.8 },
  { s: P[16], haze: 7e-4, mist: 1.1e-2, layer: 0.012, level: -18, k: 0.05, rain: 0, wet: 0.8, sun: 0.55, cover: 0.7 },
  { s: P[17] - 40, haze: 5e-4, mist: 5.5e-3, layer: 0.016, level: -14, k: 0.06, rain: 0, wet: 0.65, sun: 0.8, cover: 0.55 },
  { s: E[17] + 60, haze: 3.4e-4, mist: 1.2e-3, layer: 0.022, level: -16, k: 0.08, rain: 0, wet: 0.5, sun: 1, cover: 0.4 },
  { s: P[19], haze: 2.2e-4, mist: 0.6e-4, layer: 0.024, abs: 267, k: 0.09, rain: 0, wet: 0.4, sun: 1.08, cover: 0.34 },
  { s: route.length, haze: 1.8e-4, mist: 0.2e-4, layer: 0.024, abs: 272, k: 0.09, rain: 0, wet: 0.3, sun: 1.12, cover: 0.3 },
]; };

export function createAtmosphere(ctx) {
  const { scene, route, state } = ctx, env = state.env, K = keys(route), fields = ['haze', 'mist', 'layer', 'level', 'k', 'rain', 'wet', 'slick', 'sun', 'cover'];
  scene.fog = new THREE.Fog(0xb4c4cc, 1, 6000); // only switches USE_FOG on; all numbers come from ATM
  const cur = {}, base = {}, want = {}, AIR = { fog: 1, mist: 0, clear: 0, rain: 0, cover: 0, dust: 0 }, air = { ...AIR }, api = { cur, s: 0, clear: false, air, setAir(o = {}) { Object.assign(air, Object.keys(o).length ? o : AIR); } }; let s = -1e9, time = 0, first = true;
  const tones = {}, tone = (hex) => tones[hex] ||= col(hex), dusty = col('#d8b98c'), mistClear = col('#dbe4e8'), mistDense = col('#b9c4c8'), greyCool = col('#aebabf'), greyWarm = col('#d9d6c8'), a = new THREE.Color(), moonCol = col('#b8ccff');
  /** slick is how slippery the road really is. Weather picked in the settings changes wet and the rest after it, never slick. */
  const sample = (q) => {
    let i = 0; while (i < K.length - 2 && K[i + 1].s <= q) i++; const A = K[i], B = K[i + 1], t = smoothstep(A.s, B.s, q), y = route.surfaceY(clamp(q, 0, route.length));
    for (const f of fields) if (f !== 'slick') want[f] = f === 'level' ? lerp(A.abs ?? y + A.level, B.abs ?? y + B.level, t) : lerp(A[f], B[f], t);
    if (state.monsoon) { // June to September: showers all the way up that come and go along the road, and a washed clear summit
      const shower = 0.5 + 0.5 * Math.sin(q / 210) * Math.sin(q / 87 + 1), k = 1 - smoothstep(route.pinEnd[20], route.length, q) * 0.7; want.rain = Math.max(want.rain, (0.2 + 0.6 * shower) * k); want.wet = Math.max(want.wet, 0.95); want.mist = Math.max(want.mist, 1.6e-3 + 2.6e-3 * shower); want.sun = Math.min(want.sun, 0.62 - 0.14 * shower); want.cover = Math.max(want.cover, 0.72 + 0.16 * shower);
    }
    want.slick = want.wet;
  };
  const put = (o, c, k = 1) => { ATM[o] = c.r * k; ATM[o + 1] = c.g * k; ATM[o + 2] = c.b * k; };
  /** api.clear = true switches mist off: only for inspecting the scenery from far away */
  return Object.assign(api, {
    /** at: a place on the road to show instead of the player's own */
    update(dt, at) {
      time += dt; let q = state.player ? state.player.s : 0;
      if (state.freeCam) { const c = ctx.camera.position, n = route.nearest(c.x, c.z); if (n) q = n.s; } if (at !== undefined) q = at;
      sample(q); const jump = first || Math.abs(q - s) > 60 || dt === 0, k = jump ? 1 : 1 - Math.exp(-dt * 0.9); s = api.s = q; first = false;
      for (const f of fields) base[f] = jump ? want[f] : base[f] + (want[f] - base[f]) * k;
      if (env.night) { const fog = nightMist(q) * smoothstep(40, 400, q); base.mist = Math.max(base.mist * 0.55, base.mist + (fog - base.mist) * k); } // night rides: fog that comes and goes in patches
      // The player's own weather lies on top of the hill's. A night ride keeps at least the fog it was designed with
      const L = lookOf(env), thick = env.night ? Math.max(1, air.fog) : air.fog, less = env.night ? 0 : air.clear; Object.assign(cur, base);
      cur.haze = base.haze * thick * (1 - 0.35 * less) + 9e-4 * air.dust; cur.mist = (base.mist * (1 - 0.95 * less) + 0.011 * air.mist) * thick; cur.layer = base.layer * thick * (1 - 0.6 * less); cur.rain = Math.max(base.rain * (1 - less), air.rain);
      cur.wet = Math.max(base.wet * (1 - 0.6 * less), air.rain > 0.05 ? 0.9 : 0); cur.sun = lerp(base.sun, 1, less) * (1 - 0.55 * Math.max(air.rain, air.mist * 0.8)); cur.cover = clamp(Math.max(lerp(base.cover, 0.34, less) + L.cover, air.cover, air.rain * 0.9), 0, 0.95);
      if (api.clear) { cur.mist = 1e-5; cur.layer = 0; cur.rain = 0; cur.sun = 1; cur.cover = 0.4; }
      const m = clamp(cur.mist / 0.018, 0, 1), veil = Math.sqrt(m), T = L.mist, dust = air.dust * 0.5;
      env.mist = m; env.rain = cur.rain * (env.dark ? 0.5 : 1); env.wet = cur.wet; env.slick = base.slick; env.dust = air.dust; // the tyres only ever feel slick, the hill's own water
      put(0, a.copy(tone(L.cool)).lerp(greyCool, veil * (L.warmth < 1 ? 0.5 : 1)).lerp(dusty, dust), lerp(0.80, 1.15, m)); ATM[3] = 1; put(4, a.copy(tone(L.warm)).lerp(greyWarm, veil).lerp(dusty, dust), lerp(2.7 * L.warmth, 1.45 * Math.min(1, L.warmth + 0.3), m));
      put(8, a.copy(mistClear).lerp(mistDense, veil), lerp(1.02, 1.28, m)); ATM[8] *= T[0]; ATM[9] *= T[1]; ATM[10] *= T[2]; if (L.warmth < 1) { const d = lerp(1, (T[0] + T[1] + T[2]) / 3, veil); ATM[0] *= d; ATM[1] *= d; ATM[2] *= d; ATM[4] *= d; ATM[5] *= d; ATM[6] *= d; } ATM[11] = cur.level;
      ATM[12] = cur.haze; ATM[13] = 1 / 230; ATM[14] = cur.layer; ATM[15] = cur.k;
      ATM[16] = env.sunDir.x; ATM[17] = env.sunDir.y; ATM[18] = env.sunDir.z; ATM[19] = cur.mist;
      ATM[20] = time % 3600; ATM[21] = cur.wet; ATM[22] = cur.rain; ATM[23] = smoothstep(route.pinEnd[17] + 20, route.pinStart[19], q);
      put(24, tone(L.sun), cur.sun * Math.min(1, L.power / 5)); ATM[27] = cur.cover;
      const lite = ctx.quality.name === 'low'; ATM[29] = lite ? 0 : 0.62 * L.clouds * smoothstep(0.5, 0.9, cur.sun) * (1 - m); ATM[30] = lite ? 0 : 0.5 * smoothstep(0.02, 0.35, m); ATM[28] = 0;
      if (env.dark) { // moonlight: the same air, a small part of the light
        ATM[28] = 1; ATM[0] = 0.019; ATM[1] = 0.030; ATM[2] = 0.056; ATM[4] = 0.064; ATM[5] = 0.082; ATM[6] = 0.120; ATM[8] = 0.044; ATM[9] = 0.058; ATM[10] = 0.082; put(24, moonCol, 0.14); ATM[27] = Math.min(cur.cover, 0.5); }
      scene.fog.color.setRGB(ATM[8], ATM[9], ATM[10]);
    },
  });
}
