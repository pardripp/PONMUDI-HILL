// World: road, ground, barriers, bridge, river, sky, light, air and the final picture. Each part has its own file.
import * as THREE from 'three';
import { patchFog, createAtmosphere } from './atmosphere.js';
import { loadTexture, loadArray } from './textures.js';
import { createSky } from './sky.js';
import { createLighting } from './lighting.js';
import { createTerrain } from './terrain-mesh.js';
import { LAYERS, drawnHeight } from './terrain-geo.js';
import { createRoad } from './road.js';
import { createMasonry } from './masonry.js';
import { createBarriers } from './barrier-mesh.js';
import { createBridge } from './bridge.js';
import { createWater } from './water.js';
import { createPost } from './post.js';
import { createNight } from './night.js';
import { createBeams } from './beams.js';
import { PHONE, RICH } from '../core/device.js';

export async function create(ctx) {
  const { renderer } = ctx, q = ctx.quality;
  ctx.state.env.sunDir.set(0.60, 0.44, 0.67).normalize(); // early morning, 26 degrees up, from the south-east: the climb faces it
  patchFog(); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
  const N = LAYERS.map((l) => `${l}_n`), srgb = { srgb: true, aniso: q.aniso }, raw = { aniso: q.aniso };
  const [ground, groundN, noise, asphalt, asphaltN, roadmask, concrete, concreteN, masonry, masonryN, clouds] = await Promise.all([
    loadArray(LAYERS, q.name === 'low' || (PHONE && !RICH.hd) ? 512 : 1024, srgb), loadArray(N, 512, raw), loadTexture('noise'), loadTexture('asphalt', srgb), loadTexture('asphalt_n', raw), loadTexture('roadmask', raw),
    loadTexture('concrete', srgb), loadTexture('concrete_n', raw), loadTexture('masonry', srgb), loadTexture('masonry_n', raw), loadTexture('clouds')]);
  const tex = { ground, groundN, noise, asphalt, asphaltN, roadmask, concrete, concreteN, masonry, masonryN };
  const atmosphere = createAtmosphere(ctx), sky = createSky(ctx, clouds), light = createLighting(ctx, atmosphere), post = createPost(ctx, atmosphere);
  atmosphere.update(0); sky.makeEnvironment();
  const terrain = await createTerrain(ctx, tex), road = createRoad(ctx, tex), mats = createMasonry(tex); await new Promise((r) => setTimeout(r));
  const barriers = createBarriers(ctx, mats), bridge = createBridge(ctx, mats), water = createWater(ctx, tex), night = createNight(ctx), beams = createBeams(ctx, atmosphere);
  ctx.bus.on('night', () => { atmosphere.update(0); sky.makeEnvironment(); });

  // Rails and walls shrink below a pixel long before the hill they stand on: skip the distant ones
  let reach = 700; const rails = barriers.group.children, cullFar = () => { const c = ctx.camera.position; for (const m of rails) { const b = m.geometry.boundingSphere; m.visible = c.distanceTo(b.center) - b.radius < reach; } };

  const world = {
    sun: light.sun, parts: { atmosphere, terrain, road, barriers, bridge, water, sky, beams },
    /** Height of the ground as drawn; equals terrain.height near the road, use it for anything planted more than 60 m away */
    groundHeight: (x, z) => drawnHeight(ctx.terrain, x, z),
    update(dt) { atmosphere.update(dt); },
    /** Camera-dependent parts are placed here, after the sim and everyone else have moved */
    render() { light.update(); night.update(); beams.update(); sky.update(); cullFar(); post.render(); },
    resize(w, h, pr) { post.resize(w, h, pr); },
    setQuality(k) {
      light.setQuality(k); post.setQuality(k); beams.setQuality(k); reach = k.drawDist * 0.6;
      for (const m of [terrain.material, road.material]) { const lite = k.detail === 'light'; if (!!m.defines.GROUND_LITE !== lite) { if (lite) m.defines.GROUND_LITE = 1; else delete m.defines.GROUND_LITE; m.needsUpdate = true; } }
      for (const t of [ground, groundN, asphalt, asphaltN, roadmask, concrete, masonry]) if (t.anisotropy !== k.aniso) { t.anisotropy = k.aniso; t.needsUpdate = true; }
    },
  };
  world.setQuality(q); post.resize(innerWidth, innerHeight, renderer.getPixelRatio()); return world;
}
