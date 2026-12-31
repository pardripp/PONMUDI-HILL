// Loads the painted textures (see bake/bake-textures.py). "_n" files hold normal x, normal y and HEIGHT in blue.
import * as THREE from 'three';

const url = (name) => new URL(`../../assets/tex/w_${name}.webp`, import.meta.url).href;
const bitmap = async (name) => { const r = await fetch(url(name)); if (!r.ok) throw new Error(`texture ${name}: ${r.status}`); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };

export async function loadTexture(name, { srgb = false, aniso = 4 } = {}) {
  const t = new THREE.Texture(await bitmap(name)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}

/** Several same-size images as one texture array, so the ground shader can mix any of them with a single sampler */
export async function loadArray(names, size, { srgb = false, aniso = 4 } = {}) {
  const data = new Uint8Array(size * size * 4 * names.length), cv = new OffscreenCanvas(size, size), g = cv.getContext('2d', { willReadFrequently: true });
  const maps = await Promise.all(names.map(bitmap));
  for (let i = 0; i < maps.length; i++) { g.drawImage(maps[i], 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); maps[i].close(); await new Promise((r) => setTimeout(r)); }
  const t = new THREE.DataArrayTexture(data, size, size, names.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
