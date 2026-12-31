// Dev-only turntable: shows vehicles on plain asphalt with soft sky light and a low sun. Driven by dev/shoot.mjs.
import * as THREE from 'three';
import { createVehicle, preload } from '../index.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9c6cc'); scene.fog = new THREE.Fog('#b9c6cc', 40, 220);
{ // hazy morning sky with a bright horizon and green-brown ground, as the reflection source
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 20), c = new Float32Array(g.attributes.position.count * 3), k = new THREE.Color();
  for (let i = 0; i < c.length / 3; i++) { const y = g.attributes.position.getY(i) / 50, x = g.attributes.position.getX(i) / 50; if (y > 0) k.set('#dfe3dc').lerp(new THREE.Color('#7fa3c4'), Math.min(1, y * 1.6)).multiplyScalar(1.1 + 0.5 * Math.max(0, x)); else k.set('#5b5f4c').lerp(new THREE.Color('#2b2d2a'), Math.min(1, -y * 2)); k.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, 0.02).texture; scene.environmentIntensity = 0.9;
}
const sun = new THREE.DirectionalLight('#ffe2b8', 3.2); sun.position.set(-9, 11, -8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 50 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#4a4c4e', roughness: 0.85 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(40, 40, '#666', '#585a5c'); grid.position.y = 0.002; scene.add(grid);

const base = () => ({ speed: 0, accLon: 0, accLat: 0, steer: 0, throttle: 0, brake: 0, reverse: false, rpm: 0.2, gear: 1, wheelAngle: 0, slip: 0, bump: 0, lean: 0, airborne: false, crashed: false, headlights: false, horn: false, heading: 0 });
let shown = []; const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
const api = window.V = {
  THREE, scene, renderer, sun, cam, get shown() { return shown; },
  clear() { for (const s of shown) { scene.remove(s.v.object); s.v.dispose(); } shown = []; },
  /** list: [{kind, seed, player, x, z, vs}] */
  show(list) { api.clear(); for (const o of list) { const v = createVehicle(o.kind, { player: !!o.player, seed: o.seed ?? 1 }), vs = { ...base(), ...o.vs }; v.object.position.set(o.x || 0, 0, o.z || 0); v.object.rotation.set(0, o.h || 0, 0, 'YXZ'); v.object.traverse((m) => { if (m.isMesh && m.castShadow === undefined) m.castShadow = true; }); scene.add(v.object); shown.push({ v, vs }); } },
  set(vs, i = 0) { Object.assign(shown[i].vs, vs); },
  run(sec) { for (let t = 0; t < sec; t += 1 / 60) for (const s of shown) { s.vs.wheelAngle += s.vs.speed / 60 / 0.33; s.v.update(1 / 60, s.vs); } },
  /** views: [{p:[x,y,z], t:[x,y,z], fov}] drawn in a grid */
  draw(views, cols = Math.ceil(Math.sqrt(views.length))) {
    const rows = Math.ceil(views.length / cols), w = innerWidth / cols, h = innerHeight / rows;
    views.forEach((v, k) => { const x = (k % cols) * w, y = innerHeight - (Math.floor(k / cols) + 1) * h; renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); cam.fov = v.fov || 40; cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.set(...v.p); cam.lookAt(...v.t); if (v.cab !== undefined) { const c = shown[v.cab].v; c.object.updateMatrixWorld(true); const n = c.cabNode || c.object; n.matrixWorld.decompose(cam.position, cam.quaternion, new THREE.Vector3()); if (!c.cabNode) cam.position.copy(c.anchors.cab).applyMatrix4(c.object.matrixWorld); cam.rotateY(Math.PI + (v.yaw || 0)); cam.rotateX(v.pitch || 0); } renderer.render(scene, cam); });
  },
  /** triangles per mesh, largest first */
  parts(i = 0) { const o = []; shown[i].v.object.traverseVisible((m) => { if (m.isMesh) { const g = m.geometry; o.push([(g.index ? g.index.count : g.attributes.position.count) / 3, m.material.name || 'art']); } }); return o.sort((a, b) => b[0] - a[0]).map((x) => x.join(' ')); },
  stats(i = 0) { let calls = 0, tris = 0; shown[i].v.object.traverseVisible((m) => { if (m.isMesh || m.isSprite) { calls++; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); } }); return { calls, tris }; },
};
const t0 = performance.now(); if (preload) await preload({ camera: cam, quality: { name: 'high' }, state: { cameraMode: 'chase', env: { wet: 0 } }, bus: { on() {} }, renderer }); console.log(`[test] preload ${(performance.now() - t0).toFixed(0)}ms`); api.ready = true;
