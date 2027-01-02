// Getting things ready to be drawn before they are seen. The first time something is drawn the graphics driver has to build its
// shaders and receive its pictures and shapes, and the game stands still meanwhile. Here that happens early, in small steps:
//   1. ask for the shaders, for the right target and lights, shadows included; the driver builds them on its own threads
//   2. when they are finished, send the pictures, one at a time
//   3. draw each thing once into a corner nobody sees, which sends its shape and settles whatever the driver left for later
//   await ctx.warm(object)              something that was just built and is not shown yet; done in the spare time of each frame
//   await ctx.warm.all(onProgress)      the whole scene, behind the loading page
// An object need not be in the scene, and it is left exactly as it was. Nothing is done twice.
import * as THREE from 'three';

const NONE = [], FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), list = (m) => (Array.isArray(m) ? m : [m]);

export function createWarm(ctx) {
  const { renderer, scene, camera, work } = ctx, bare = new THREE.Scene(), box = new THREE.BoxGeometry(0.01, 0.01, 0.01), depths = new Map(), sent = new WeakSet(); bare.matrixWorldAutoUpdate = false;
  let asked = new WeakMap(), drawn = new WeakMap(), probe = null, probeFor = null, tiny = null; const stats = { programs: 0, pictures: 0, shapes: 0 };

  const lights = () => { const l = []; scene.traverseVisible((o) => { if (o.isLight) l.push(o); }); return l; };
  const shadowed = (l) => renderer.shadowMap.enabled && l.some((o) => o.castShadow);
  /** Shaders depend on the lights, the target and the shadows. When this text changes, they all have to be made again */
  const key = () => { const t = ctx.world?.target?.(); return `${lights().map((l) => l.type + (l.castShadow ? '+' : '')).join()}|${renderer.shadowMap.enabled}|${t ? `${t.samples}` : 'screen'}|${ctx.quality.name}|${ctx.quality.detail || ''}`; };
  /** A 4 x 4 picture with the same make-up as the one the game draws into; null when it draws straight to the screen */
  const target = () => { const t = ctx.world?.target?.() || null; const k = t ? `${t.samples},${t.texture.type}` : null; if (k !== probeFor) { probe?.dispose(); probeFor = k; probe = t && new THREE.WebGLRenderTarget(4, 4, { type: t.texture.type, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, samples: t.samples, depthBuffer: true }); } return probe; };

  /** What decides which shader version of a material is used for this thing */
  const kindOf = (o, m) => `${m.version}${o.isInstancedMesh ? (o.instanceColor ? 'I' : 'i') : ''}${o.isSkinnedMesh ? 's' : ''}${m.vertexColors && o.geometry.attributes.color?.itemSize === 4 ? 'a' : ''}${o.geometry.attributes.tangent ? 't' : ''}${o.castShadow ? 'c' : ''}`;
  const mark = (store, thing, k) => { let s = store.get(thing); if (!s) store.set(thing, s = new Set()); if (s.has(k)) return false; s.add(k); return true; };
  const things = (root) => { const l = []; root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry?.attributes.position) l.push(o); }); return l; };

  /** Run fn while the scene holds only these things, each without its children and certain to be drawn. Everything is put back */
  function alone(group, fn) {
    const was = scene.children, auto = scene.matrixWorldAutoUpdate, old = group.map((o) => [o, o.children, o.visible, o.frustumCulled, o.count, o.geometry.instanceCount]), rt = renderer.getRenderTarget();
    for (const o of group) { o.children = NONE; o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; if (o.geometry.isInstancedBufferGeometry && !o.geometry.instanceCount) o.geometry.instanceCount = 1; }
    const l = lights(); scene.children = [...l, ...group]; scene.matrixWorldAutoUpdate = false;
    try { renderer.setRenderTarget(target()); fn(l); } finally {
      scene.children = was; scene.matrixWorldAutoUpdate = auto; renderer.setRenderTarget(rt);
      for (const [o, kids, vis, cull, n, k] of old.reverse()) { o.children = kids; o.visible = vis; o.frustumCulled = cull; if (o.isInstancedMesh) o.count = n; if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = k; }
    }
  }
  /** three.js makes its shadow materials by itself when a shadow is first drawn. These have the same settings, so they end up sharing one shader */
  function shadowStandIn(o, m) {
    const cut = m.alphaToCoverage ? 0.5 : m.alphaTest, side = m.shadowSide ?? FLIP[m.side]; let d = o.customDepthMaterial;
    if (!d) { const k = `${m.map?.uuid}|${m.alphaMap?.uuid}|${cut}|${side}`; d = depths.get(k); if (!d) depths.set(k, d = new THREE.MeshDepthMaterial()); }
    d.side = side; d.alphaMap = m.alphaMap || null; d.alphaTest = cut; d.map = m.map || null; return d;
  }
  /** 1. ask for the shaders */
  function* ask(l) {
    for (const o of l) {
      const fresh = list(o.material).filter((m) => m?.visible && mark(asked, m, kindOf(o, m))); if (!fresh.length) continue;
      alone([o], (sun) => {
        renderer.compile(scene, camera); if (!o.castShadow || !shadowed(sun)) return;
        const own = o.material; bare.children = [...sun, o]; renderer.setRenderTarget(tiny ||= new THREE.WebGLRenderTarget(4, 4)); try { for (const m of fresh) { o.material = shadowStandIn(o, m); renderer.compile(bare, camera); } } finally { o.material = own; bare.children = []; }
      }); yield;
    }
  }
  /** The driver works on them meanwhile; asking whether one is finished does not hold anything up */
  async function built() { for (let i = 0; i < 1500; i++) { if (renderer.info.programs.every((p) => p.isReady())) break; await wait(8); } }
  /** First use reads a list of names back from the driver: one shader at a time */
  function* settle() { for (const p of [...renderer.info.programs]) { if (sent.has(p)) continue; sent.add(p); p.getUniforms(); p.getAttributes(); stats.programs++; yield; } }
  /** 2. pictures */
  function* pictures(l) {
    for (const o of l) for (const m of list(o.material)) { if (!m) continue; const own = renderer.properties.get(m).uniforms || m.uniforms || {}, all = []; for (const k in m) if (m[k]?.isTexture) all.push(m[k]); for (const k in own) { const v = own[k]?.value; if (v?.isTexture) all.push(v); else if (Array.isArray(v)) for (const t of v) if (t?.isTexture) all.push(t); }
      for (const t of all) { if (sent.has(t) || t.isRenderTargetTexture || t.isDepthTexture || !t.version || !(t.image?.width || t.image?.data)) continue; sent.add(t); renderer.initTexture(t); stats.pictures++; yield; } }
  }
  /** 3. draw once. The shadow goes into a small map of its own, so the real one stays as it is */
  function touch(group) {
    alone(group, (l) => {
      const sun = l.find((o) => o.castShadow), sh = shadowed(l) && sun?.shadow, sm = renderer.shadowMap, was = sh && { map: sh.map, w: sh.mapSize.x, h: sh.mapSize.y, need: sh.needsUpdate, auto: sm.autoUpdate, all: sm.needsUpdate, m: sh.matrix.clone() }, clear = renderer.autoClear, screen = !renderer.getRenderTarget();
      if (sh) { sh.map = touch.map || null; sh.mapSize.set(16, 16); sh.needsUpdate = sm.needsUpdate = true; } renderer.autoClear = false; if (screen) { renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); }
      try { renderer.render(scene, camera); } finally {
        if (screen) renderer.setScissorTest(false); renderer.autoClear = clear; if (sh) { touch.map = sh.map; sh.map = was.map; sh.mapSize.set(was.w, was.h); sh.needsUpdate = was.need; sh.matrix.copy(was.m); sm.autoUpdate = was.auto; sm.needsUpdate = was.all; }
      }
    });
  }
  function* shapes(l, size) {
    let group = []; for (const o of l) {
      let fresh = mark(drawn, o.geometry, o.castShadow ? 'c' : ''); for (const m of list(o.material)) if (m && mark(drawn, m, kindOf(o, m))) fresh = true; if (!fresh) continue;
      stats.shapes++; group.push(o); if (group.length >= size) { touch(group); group = []; yield; }
    } if (group.length) touch(group);
  }

  const ready = async (root, run, size, step = () => {}) => { const l = things(root); await run(ask(l)); step(0.35); await built(); await run(settle()); step(0.6); await run(pictures(l)); step(0.8); await run(shapes(l, size)); step(1); };
  const warm = (root, { first = 3, label = 'warm-up' } = {}) => ready(root, (steps) => work.add(() => steps, { first, label }), 1).catch((e) => console.error('[warm]', e));
  /** Without a moving picture to look after: long slices, with a breath for the loading page in between */
  const quick = async (steps) => { let t = performance.now(); while (!steps.next().done) if (performance.now() - t > 24) { await wait(0); t = performance.now(); } };
  warm.all = async (step) => { const k = key(); if (k !== warm.key) { asked = new WeakMap(); drawn = new WeakMap(); } warm.key = k; await ready(scene, quick, 12, step); };
  /** true when the lights, shadows or graphics level are no longer the ones the shaders were made for */
  warm.stale = () => key() !== warm.key; warm.stats = stats; return warm;
}
