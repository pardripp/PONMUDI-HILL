// One low warm sun with a shadow map that follows the action, and sky light from the environment map.
import * as THREE from 'three';

const HALF = 62, DEPTH = 260; // metres covered each way, and along the light

export function createLighting(ctx, atmosphere) {
  const { scene, renderer, state } = ctx, dir = state.env.sunDir;
  const sun = new THREE.DirectionalLight(0xffdcab, 3.6); sun.name = 'sun'; scene.add(sun, sun.target);
  const sh = sun.shadow; sh.camera.left = sh.camera.bottom = -HALF; sh.camera.right = sh.camera.top = HALF; sh.camera.near = 1; sh.camera.far = DEPTH * 2; sh.bias = -0.0001; sh.normalBias = 0.035; sh.radius = 1.6; sh.intensity = 1;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), f = new THREE.Vector3(), look = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  right.crossVectors(Y, dir).normalize(); up.crossVectors(dir, right).normalize();
  return {
    sun,
    setQuality(q) { sun.castShadow = q.shadows; renderer.shadowMap.enabled = q.shadows; const n = q.shadowSize || 1024; if (sh.mapSize.x !== n) { sh.mapSize.set(n, n); sh.map?.dispose(); sh.map = null; } },
    update() {
      // Centre the map a little ahead of the camera, then snap it to whole shadow texels: edges never crawl while driving
      ctx.camera.getWorldDirection(look); look.y = 0; look.normalize(); f.copy(ctx.camera.position).addScaledVector(look, HALF * 0.62);
      const t = 2 * HALF / sh.mapSize.x, a = Math.round(f.dot(right) / t) * t, b = Math.round(f.dot(up) / t) * t, c = Math.round(f.dot(dir) / 4) * 4;
      f.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, c);
      sun.target.position.copy(f); sun.position.copy(f).addScaledVector(dir, DEPTH); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      const n = state.env.night; sun.color.set(n ? 0x9db8ff : 0xffdcab); sun.intensity = n ? 0.34 : 5.2 * atmosphere.cur.sun; scene.environmentIntensity = n ? 1.5 : 1.0 + 0.2 * state.env.mist;
    },
  };
}
