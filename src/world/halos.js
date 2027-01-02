// The glow around every vehicle's lamps, drawn together. Each lamp keeps its own halo mesh (vehicles/anim.js), which says
// where it is, how bright and which colour; here they are gathered into one shape, so a busy road at night costs one draw
// call instead of two or more for each vehicle.
import * as THREE from 'three';
import { SEE } from '../core/layers.js';

const VERTS = 1600, LOOK = 15; // room for 400 glows; new vehicles are searched for every 15 frames

export function createHalos(ctx) {
  const { scene } = ctx, geo = new THREE.BufferGeometry(), at = (n) => { const a = new THREE.BufferAttribute(new Float32Array(VERTS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const pos = at(3), uv = at(2), tint = at(4), index = new THREE.BufferAttribute(new Uint16Array(VERTS * 1.5), 1); index.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', pos); geo.setAttribute('uv', uv); geo.setAttribute('color', tint); geo.setIndex(index);
  const known = new Set(), v = new THREE.Vector3(); let mesh = null, wait = 0;
  const isHalo = (o) => o.isMesh && o.material.name?.startsWith?.('veh-glow-') && o !== mesh;
  /** Shown right now, along with everything it hangs on? null = no longer in the game */
  const shown = (o) => { for (let n = o; n; n = n.parent) { if (n === scene) return true; if (!n.parent) return null; if (!n.visible) return false; } return null; };
  const find = (o) => { if (isHalo(o) && !known.has(o)) { known.add(o); o.layers.disable(0); if (!mesh) { const m = o.material.clone(); m.name = 'halos'; m.color.set(0xffffff); m.opacity = 1; m.vertexColors = true; mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = SEE.halo; mesh.name = 'halos'; scene.add(mesh); } } };

  return {
    /** Called right before the picture is drawn, when everything stands where it will be seen */
    update() {
      if (--wait <= 0) { wait = LOOK; scene.traverse(find); } if (!mesh) return; let n = 0, k = 0;
      for (const o of known) {
        const on = shown(o); if (on === null) { known.delete(o); o.layers.enable(0); continue; } if (!on) continue;
        const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index, count = I ? I.count : P.count; if (n + P.count > VERTS || k + count > index.array.length) break;
        const { color: c, opacity } = o.material; if (opacity <= 0) continue; o.updateWorldMatrix(true, false);
        for (let i = 0; i < count; i++) index.array[k++] = n + (I ? I.getX(i) : i);
        for (let i = 0; i < P.count; i++, n++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.setXYZ(n, v.x, v.y, v.z); uv.setXY(n, U.getX(i), U.getY(i)); tint.setXYZW(n, c.r, c.g, c.b, opacity); }
      }
      mesh.visible = k > 0; geo.setDrawRange(0, k); if (!k) return;
      for (const [a, m] of [[pos, n * 3], [uv, n * 2], [tint, n * 4], [index, k]]) { a.clearUpdateRanges(); a.addUpdateRange(0, m); a.needsUpdate = true; }
    },
  };
}
