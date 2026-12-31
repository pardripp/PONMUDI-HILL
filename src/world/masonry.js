// Weathered concrete, rubble masonry and galvanised steel for everything built beside the road.
import * as THREE from 'three';

/** Paint styles for the aP.x attribute */
export const PAINT = { bare: 0, white: 1, banded: 2, dark: 3, drain: 4 };

export function createMasonry(tex) {
  const make = (map, normalMap, scale, extra, params = {}) => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.9, -0.9), roughness: 0.9, metalness: 0, shadowSide: THREE.FrontSide, ...params }); // front faces cast, so shadows start right at the foot
    m.onBeforeCompile = (sh) => {
      sh.uniforms.gNoise = { value: tex.noise };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP; varying vec3 vPaint, vPw;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvPaint = aP; vPw = position;`).replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = uv * ${scale}; vNormalMapUv = vMapUv;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nvarying vec3 vPaint, vPw; uniform sampler2D gNoise;')
        .replace('#include <map_fragment>', `#include <map_fragment>\nvec3 k1 = texture2D(gNoise, vPw.xz * 0.21 + vPw.y * 0.13).rgb, k2 = texture2D(gNoise, vPw.zx * 0.83 + vPw.y * 0.61).rgb; float hgt = vPaint.z, wet = uAtm[5].y; ${extra}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness - 0.25 * wet * (0.4 + 0.6 * k1.g), 0.3, 1.0);')
        // our normal maps carry height in blue, so z is rebuilt from x and y
        .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale; normal = normalize(tbn * mapN);');
    };
    m.customProgramCacheKey = () => `w-masonry-${scale}-${extra.length}`; return m;
  };
  const moss = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.058, 0.018) * (0.7 + 0.8 * k2.g), mossy * 0.82);';
  const concrete = make(tex.concrete, tex.concreteN, '0.42', `
    vec3 base = diffuseColor.rgb * 0.80; float chip = smoothstep(0.60, 0.70, k2.r * 0.55 + k1.b * 0.5);
    if (vPaint.x > 0.5 && vPaint.x < 3.5) { // whitewash, or black and off-white bands one metre long, flaking off
      float fw = max(fwidth(vPaint.y > 0.5 ? vMapUv.x / 0.42 : 0.0), 0.0001), ph = fract(vMapUv.x / 0.42 * 0.5), band = vPaint.x > 1.5 && vPaint.x < 2.5 ? smoothstep(-fw, fw, abs(ph - 0.5) - 0.25) : 1.0;
      vec3 pnt = mix(vec3(0.030, 0.030, 0.028), vec3(0.60, 0.58, 0.51), band) * (0.72 + 0.45 * k1.g); if (vPaint.x > 2.5) pnt = vec3(0.035); diffuseColor.rgb = mix(pnt, base, chip * 0.75);
    } else diffuseColor.rgb = base;
    if (vPaint.x > 3.5) diffuseColor.rgb = base * mix(0.16, 0.75, smoothstep(0.02, 0.31, hgt)); // the drain is dark and wet inside
    float splash = vPaint.x > 3.5 ? 0.0 : smoothstep(0.42, 0.0, hgt + (k2.b - 0.5) * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.062, 0.040), splash * 0.62);
    float mossy = smoothstep(0.52, 0.72, k1.r * 0.7 + k2.g * 0.3 + smoothstep(0.3, 0.0, hgt) * 0.16); ${moss} diffuseColor.rgb *= 1.0 - 0.28 * wet * k1.g;`);
  const stone = make(tex.masonry, tex.masonryN, '0.5', `diffuseColor.rgb *= 0.78; float mossy = smoothstep(0.50, 0.74, k1.r * 0.7 + k2.g * 0.3 + smoothstep(0.35, 0.0, hgt) * 0.12); ${moss} diffuseColor.rgb *= 1.0 - 0.30 * wet * k1.g;`, { normalScale: new THREE.Vector2(1.2, -1.2) });
  const steel = make(tex.concrete, tex.concreteN, '0.42', `float rust = smoothstep(0.60, 0.80, k1.r * 0.55 + k2.b * 0.45 + smoothstep(0.35, 0.0, hgt) * 0.2); diffuseColor.rgb = mix(vec3(0.34, 0.345, 0.34) * (0.75 + 0.4 * k1.g), vec3(0.16, 0.075, 0.035), rust * 0.75);`, { metalness: 0.55, roughness: 0.52, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.15, 0.15) });
  concrete.name = 'concrete'; stone.name = 'stone'; steel.name = 'steel'; return { concrete, stone, steel };
}
