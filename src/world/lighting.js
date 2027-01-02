// One low warm sun with a shadow map that follows the action, and sky light from the environment map.
import * as THREE from 'three';
import { lookOf } from './daylight.js';
import { rim } from './atmosphere.js';
import { PEOPLE } from '../vehicles/people.js';

const HALF = 62, DEPTH = 260; // metres covered each way, and along the light

export function createLighting(ctx, atmosphere) {
  const { scene, renderer, state } = ctx, dir = state.env.sunDir;
  const sun = new THREE.DirectionalLight(0xffdcab, 3.6); sun.name = 'sun'; const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); hemi.name = 'bounce'; scene.add(sun, sun.target, hemi); // hemi: shade is never black, and sunny ground lights what stands on it from below
  const sh = sun.shadow; sh.camera.left = sh.camera.bottom = -HALF; sh.camera.right = sh.camera.top = HALF; sh.camera.near = 1; sh.camera.far = DEPTH * 2; sh.bias = -0.0001; sh.normalBias = 0.035; sh.radius = 1.6; sh.intensity = 1;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), f = new THREE.Vector3(), look = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let rimmed = false; const old = new THREE.Vector3(), BLUR = { crisp: 0.7, normal: 1.6, soft: 3.4 };
  return {
    sun,
    setQuality(q) { sun.castShadow = q.shadows; renderer.shadowMap.enabled = q.shadows; const n = q.shadowSize || 1024; if (sh.mapSize.x !== n) { sh.mapSize.set(n, n); sh.map?.dispose(); sh.map = null; } },
    update() {
      if (old.distanceToSquared(dir) > 1e-8) { old.copy(dir); right.crossVectors(Y, dir).normalize(); up.crossVectors(dir, right).normalize(); }
      // Centre the map a little ahead of the camera, then snap it to whole shadow texels: edges never crawl while driving
      ctx.camera.getWorldDirection(look); look.y = 0; look.normalize(); f.copy(ctx.camera.position).addScaledVector(look, HALF * 0.62);
      const t = 2 * HALF / sh.mapSize.x, a = Math.round(f.dot(right) / t) * t, b = Math.round(f.dot(up) / t) * t, c = Math.round(f.dot(dir) / 4) * 4;
      f.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, c);
      sun.target.position.copy(f); sun.position.copy(f).addScaledVector(dir, DEPTH); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      const env = state.env, L = lookOf(env); sun.color.set(L.sun); sun.intensity = L.power * (env.dark ? 1 : atmosphere.cur.sun); scene.environmentIntensity = L.fill + (env.dark ? 0 : 0.2 * env.mist);
      const lit = atmosphere.cur.sun * (1 - 0.7 * env.mist); hemi.color.set(L.bounce[0]).multiplyScalar(L.bounce[1]); hemi.groundColor.set(L.bounce[2]).multiplyScalar(L.bounce[3] * lit);
      if (!rimmed && PEOPLE.ready) { rimmed = true; for (const k in PEOPLE) { const m = PEOPLE[k]?.mat || PEOPLE[k]; if (m?.isMaterial) rim(m); } }
      sh.radius = (BLUR[env.shadows] || 1.6) * L.soft; sh.intensity = L.depth;
    },
  };
}
