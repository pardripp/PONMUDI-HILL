// Motion helpers: critically tuned springs, lamps that fade, and an inexpensive wobble. No allocations per frame.
import * as THREE from 'three';
import { materials } from './materials.js';
import { SEE } from '../core/layers.js';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
/** Frame-rate independent approach; k = speed in 1/s. */
export const follow = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** Damped spring: f = frequency in Hz, z = damping ratio. Substeps keep it stable on slow frames. */
export class Spring {
  constructor(f = 2, z = 0.5, x = 0) { this.w = f * Math.PI * 2; this.z = z; this.x = x; this.v = 0; }
  step(target, dt, kick = 0) { const n = Math.min(8, Math.ceil(dt * 90)), h = dt / (n || 1); for (let k = 0; k < n; k++) { this.v += ((target - this.x) * this.w * this.w - 2 * this.z * this.w * this.v + kick) * h; this.x += this.v * h; } return this.x; }
}

/** One lamp colour of a vehicle: lens mesh plus additive halo. Brightness picks a shared material step. */
export class Lamp {
  constructor(kind, lens, halo, parent, haloParent = parent) {
    const M = materials(); this.k = kind; this.v = 0; this.n = -1; this.mats = M.lamp[kind]; this.glows = M.glow[kind];
    this.mesh = lens ? new THREE.Mesh(lens, this.mats[0]) : null; if (this.mesh) { this.mesh.castShadow = false; this.mesh.receiveShadow = false; parent.add(this.mesh); }
<<<<<<< HEAD
    this.halo = halo ? new THREE.Mesh(halo, this.glows[0]) : null; if (this.halo) { this.halo.castShadow = false; this.halo.receiveShadow = false; this.halo.renderOrder = 5; this.halo.visible = false; haloParent.add(this.halo); }
    (this.mesh || this.halo || {}).userData && ((this.mesh || this.halo).userData.lamp = this);
=======
    this.halo = halo ? new THREE.Mesh(halo, this.glows[0]) : null; if (this.halo) { this.halo.castShadow = false; this.halo.receiveShadow = false; this.halo.renderOrder = SEE.halo; this.halo.visible = false; haloParent.add(this.halo); }
>>>>>>> origin/all-features
  }
  /** Other materials for the same steps: coloured headlamps */
  dye({ lamp, glow }) { this.mats = lamp; this.glows = glow; const n = Math.max(0, this.n); if (this.mesh) this.mesh.material = lamp[n]; if (this.halo) this.halo.material = glow[n]; }
  set(target, dt) {
    this.v = follow(this.v, target, target > this.v ? 28 : 11, dt); const n = Math.round(clamp(this.v) * (this.mats.length - 1)); if (n === this.n) return; this.n = n;
    if (this.mesh) this.mesh.material = this.mats[n]; if (this.halo) { this.halo.visible = n > 0; this.halo.material = this.glows[n]; }
  }
}

/** Smooth pseudo-random wobble in -1..1 (sum of sines). */
export const wobble = (t, s = 0) => Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 2.9 + s * 2.3) * 0.3 + Math.sin(t * 5.3 + s * 4.1) * 0.2;
