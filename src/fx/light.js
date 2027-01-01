// What every effect needs to sit in the picture: the world's fog, the colour of the air and the sun.
import * as THREE from 'three';

/** Uniforms shared by all effect materials (same objects, so one write per frame serves everyone) */
export function createLight(ctx) {
  const shared = { uAir: { value: new THREE.Color(0.5, 0.6, 0.7) }, uSun: { value: new THREE.Color(1, 0.9, 0.7) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 } };
  // three's own fog uniforms, plus whatever the world module added to its fog function
  const fog = {}; for (const k in THREE.UniformsLib.fog) fog[k] = { value: THREE.UniformsLib.fog[k].value?.isColor ? new THREE.Color() : THREE.UniformsLib.fog[k].value };
  const v = new THREE.Vector3();
  return {
    shared, uniforms: (own = {}) => ({ ...fog, ...shared, ...own }),
    update(dt) {
      shared.uTime.value += dt; const f = ctx.scene.fog, sun = ctx.world?.sun; if (f) shared.uAir.value.copy(f.color);
      if (sun) shared.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * (ctx.state.env.night ? 0.5 : 0.2) * (1 - 0.85 * ctx.state.env.mist)); // diffuse light (1/pi), part of it lost in the shade of trees and hills, nearly all of it in mist
      shared.uSunV.value.copy(v.copy(ctx.state.env.sunDir)).transformDirection(ctx.camera.matrixWorldInverse);
    },
  };
}
export const FOG_V = '\n#include <fog_vertex>\n', FOG_VP = '#include <common>\n#include <fog_pars_vertex>';
export const FOG_FP = '#include <common>\n#include <fog_pars_fragment>\nuniform vec3 uAir, uSun, uSunV;';
/** Same order as three's built-in materials, so tone mapping and fog match the scene around them */
export const FINISH = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n';
