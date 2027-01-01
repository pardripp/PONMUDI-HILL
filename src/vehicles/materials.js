// Shared materials. One "uber" material paints almost everything on a vehicle in a single draw call:
// colour comes from vertex colours, and clearcoat / roughness / metalness from a tiny lookup texture
// (one texel per finish) addressed by the uv. Only stock three.js materials are used, so fog, shadows,
// environment light and any shader-chunk changes made by the world keep working.
import * as THREE from 'three';

// finish name -> [clearcoat, roughness, metalness]
const TABLE = {
  plastic: [0, 0.62, 0], paint: [1, 0.5, 0.05], metallic: [1, 0.42, 0.45], enamel: [0.35, 0.48, 0], // enamel = brush/roller painted bus and lorry panels
  matt: [0, 0.88, 0], chrome: [0, 0.13, 1], steel: [0, 0.34, 0.95], alloy: [0, 0.46, 0.85], cast: [0, 0.62, 0.6], blackgloss: [0.8, 0.4, 0.1],
  rubber: [0, 0.9, 0], tread: [0, 0.97, 0], leather: [0.12, 0.52, 0], cloth: [0, 0.96, 0], skin: [0, 0.6, 0], wood: [0, 0.82, 0], darkglass: [1, 0.12, 0.1], lens: [1, 0.2, 0],
};
const NAMES = Object.keys(TABLE);
export const FINISH = Object.fromEntries(NAMES.map((n, k) => [n, k]));
export const FINISH_COUNT = 32;

function finishTexture() {
  const d = new Uint8Array(FINISH_COUNT * 4); NAMES.forEach((n, k) => { const f = TABLE[n]; d.set([f[0] * 255, f[1] * 255, f[2] * 255, 255], k * 4); });
  const t = new THREE.DataTexture(d, FINISH_COUNT, 1); t.needsUpdate = true; return t; // nearest filter, linear data
}

const LEVELS = 10; // lamps fade through this many shared brightness steps
let M = null;
/** The shared material library (built once, lives as long as the page). */
export function materials() {
  if (M) return M;
  const orm = finishTexture();
  const uber = new THREE.MeshPhysicalMaterial({ name: 'veh-uber', vertexColors: true, roughness: 1, metalness: 1, roughnessMap: orm, metalnessMap: orm, clearcoat: 1, clearcoatMap: orm, clearcoatRoughness: 0.07 });
  const uberTwo = uber.clone(); uberTwo.name = 'veh-uber-two-sided'; uberTwo.side = THREE.DoubleSide;
  const glass = new THREE.MeshStandardMaterial({ name: 'veh-glass', color: '#5f7672', roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const tint = glass.clone(); tint.name = 'veh-glass-tinted'; tint.color.set('#18211f'); tint.opacity = 0.66;
  const clear = glass.clone(); clear.name = 'veh-glass-clear'; clear.color.set('#8fa39e'); clear.opacity = 0.13;
  const lampDefs = { head: ['#aeb5b8', '#fff1d2', 5], tail: ['#8e1410', '#ff0a04', 1.25], amber: ['#b4600f', '#ff8a12', 5], rev: ['#d9dcd8', '#f4f6ff', 4] }, lamp = {};
  for (const k in lampDefs) { const [c, e, p] = lampDefs[k]; lamp[k] = Array.from({ length: LEVELS }, (_, n) => new THREE.MeshStandardMaterial({ name: `veh-lamp-${k}-${n}`, color: c, emissive: e, emissiveIntensity: p * (n / (LEVELS - 1)) ** 1.6, roughness: 0.18, metalness: 0 })); }
  const dot = glowTexture(), glow = {};
  for (const [k, c] of [['head', '#ffe9c4'], ['tail', '#ff2a14'], ['amber', '#ff8a1a'], ['rev', '#eef2ff']]) glow[k] = Array.from({ length: LEVELS }, (_, n) => new THREE.MeshBasicMaterial({ name: `veh-glow-${k}-${n}`, map: dot, color: c, transparent: true, opacity: 0.75 * (n / (LEVELS - 1)), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, side: THREE.DoubleSide }));
  M = { uber, uberTwo, glass, clear, tint, lamp, glow, orm, LEVELS, extra: [] };
  return M;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.45, 'rgba(255,255,255,.14)'); r.addColorStop(0.9, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Canvas -> colour texture with mipmaps. */
export function canvasTexture(canvas, { srgb = true, aniso = 8 } = {}) { const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
/** Opaque painted surface with its own artwork (bus sides, tailboards, clothes). */
export function artMaterial({ map, bump = null, bumpScale = 1, rough = null, roughness = 0.55, clearcoat = 0, side = THREE.FrontSide }) {
  const K = clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, m = new K({ map, bumpMap: bump, bumpScale, roughnessMap: rough, roughness: rough ? 1 : roughness, vertexColors: true, side }); if (clearcoat) { m.clearcoat = clearcoat; m.clearcoatRoughness = 0.15; } materials().extra.push(m); return m;
}
/** Transparent sticker sheet: letters, stripes, plates laid just above the paint. */
export function decalMaterial(map, roughness = 0.5) { const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness }); materials().extra.push(m); return m; }

/** Low quality drops the clearcoat layer (a second specular lobe per pixel). */
export function setMaterialQuality(q) { const m = materials(), on = q?.name !== 'low'; for (const u of [m.uber, m.uberTwo]) if ((u.clearcoat > 0) !== on) { u.clearcoat = on ? 1 : 0; u.clearcoatMap = on ? m.orm : null; u.needsUpdate = true; } }
/** Rain makes paint and rubber a little shinier. */
export function setWetness(w) { const m = materials(), r = 1 - 0.3 * w; m.uber.roughness = m.uberTwo.roughness = r; }
