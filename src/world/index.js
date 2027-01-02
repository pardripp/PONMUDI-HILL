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
import { createHalos } from './halos.js';
import { createContact } from './contact.js';
import { applyDaytime } from '../core/daytime.js';
import { lookOf } from './daylight.js';
import { PHONE, RICH } from '../core/device.js';

export async function create(ctx) {
  const { renderer } = ctx, q = ctx.quality;
  applyDaytime(ctx.state.env, ctx.settings, new URLSearchParams(location.search).get('time')); ctx.state.env.sunDir.fromArray(lookOf(ctx.state.env).dir).normalize(); patchFog(); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
  const N = LAYERS.map((l) => `${l}_n`), srgb = { srgb: true, aniso: q.aniso }, raw = { aniso: q.aniso };
  const [ground, groundN, noise, asphalt, asphaltN, roadmask, concrete, concreteN, masonry, masonryN, clouds] = await Promise.all([
    loadArray(LAYERS, q.name === 'low' || (PHONE && !RICH.hd) ? 512 : 1024, srgb), loadArray(N, 512, raw), loadTexture('noise'), loadTexture('asphalt', srgb), loadTexture('asphalt_n', raw), loadTexture('roadmask', raw),
    loadTexture('concrete', srgb), loadTexture('concrete_n', raw), loadTexture('masonry', srgb), loadTexture('masonry_n', raw), loadTexture('clouds')]);
  const tex = { ground, groundN, noise, asphalt, asphaltN, roadmask, concrete, concreteN, masonry, masonryN };
  const atmosphere = createAtmosphere(ctx), sky = createSky(ctx, clouds), light = createLighting(ctx, atmosphere), post = createPost(ctx, atmosphere);
  atmosphere.update(0, 60); sky.makeEnvironment(); atmosphere.update(0);
  const terrain = await createTerrain(ctx, tex), road = createRoad(ctx, tex), mats = createMasonry(tex); await new Promise((r) => setTimeout(r));
  const barriers = createBarriers(ctx, mats), bridge = createBridge(ctx, mats), water = createWater(ctx, tex), night = createNight(ctx), beams = createBeams(ctx, atmosphere), contact = createContact(ctx), halos = createHalos(ctx);
  // Time of day: the settings or a night ride decide, see core/daytime.js
  const env = ctx.state.env, only = new URLSearchParams(location.search).get('time'), retime = () => { applyDaytime(env, ctx.settings, only); env.sunDir.fromArray(lookOf(env).dir).normalize(); atmosphere.update(0, 60); sky.makeEnvironment(); atmosphere.update(0); ctx.bus.emit('daytime', { time: env.time, lamps: env.lamps, dark: env.dark }); };
  ctx.bus.on('night', retime); ctx.bus.on('settings', (e) => { if (e.key === 'scene' && (!e.name || e.name === 'time' || e.name === 'shadows')) retime(); });

  // Rails and walls shrink below a pixel long before the hill they stand on: skip the distant ones
  let reach = 700; const rails = barriers.group.children, cullFar = () => { const c = ctx.camera.position; for (const m of rails) { const b = m.geometry.boundingSphere; m.visible = c.distanceTo(b.center) - b.radius < reach; } };

  const world = {
    sun: light.sun, parts: { atmosphere, terrain, road, barriers, bridge, water, sky, beams }, contact,
    /** Weather for the eye, never for the tyres (env.wet stays the road's own). Every number is optional and kept until changed; {} resets.
     *  fog 0.5..1.5 multiplies haze and mist | mist 0..1 adds mist | clear 0..1 takes it away | rain 0..1 | cover 0..1 adds cloud | dust 0..1 warm haze and motes */
    setAir(o) { atmosphere.setAir(o); },
    /** Height of the ground as drawn; equals terrain.height near the road, use it for anything planted more than 60 m away */
    groundHeight: (x, z) => drawnHeight(ctx.terrain, x, z),
    update(dt) { atmosphere.update(dt); },
    /** The picture the scene is drawn into before the final touches; null when it goes straight to the screen */ target: () => post.target,
    /** Camera-dependent parts are placed here, after the sim and everyone else have moved */
    /** The lamps of the night come and go here: shaders are made for the lights there are */ lights() { light.update(); night.update(); },
    place() { world.lights(); beams.update(); contact.update(); halos.update(); sky.update(); cullFar(); },
    render() { world.place(); post.render(); }, warm: (drawn) => post.warm(drawn),
    resize(w, h, pr) { post.resize(w, h, pr); },
    setQuality(k) {
      light.setQuality(k); post.setQuality(k); beams.setQuality(k); contact.setQuality(k); reach = k.drawDist * 0.6;
      for (const m of [terrain.material, road.material]) { const lite = k.detail === 'light'; if (!!m.defines.GROUND_LITE !== lite) { if (lite) m.defines.GROUND_LITE = 1; else delete m.defines.GROUND_LITE; m.needsUpdate = true; } }
      for (const t of [ground, groundN, asphalt, asphaltN, roadmask, concrete, masonry]) if (t.anisotropy !== k.aniso) { t.anisotropy = k.aniso; t.needsUpdate = true; }
    },
  };
  world.setQuality(q); post.resize(innerWidth, innerHeight, renderer.getPixelRatio()); return world;
}
