// Final picture on medium and high: HDR render with multisampling, a restrained bloom, filmic tone mapping, a light grade.
// Low draws straight to the screen.
import * as THREE from 'three';
import { moodAt } from './moods.js';
import { lookOf } from './daylight.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export function createPost(ctx, atmosphere) {
  const { renderer, scene, camera } = ctx; let main = null, rays = null, chain = [], on = false, samples = 4, w = 1, h = 1;
  const quad = new THREE.Mesh(new THREE.BufferGeometry()), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  // Dual-filter blur: cheap, wide and free of blocky shimmer. The first step tames single hot pixels.
  const down = mat(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
    vec3 g(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.0, 2.6, l); c /= 1.0 + l * 0.12; } return c; }
    void main() { gl_FragColor = vec4((g(vec2(0.0)) * 4.0 + g(vec2(1.0)) + g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0))) / 8.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mat(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; vec3 g(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
    void main() { gl_FragColor = vec4((g(-2.0, 0.0) + g(2.0, 0.0) + g(0.0, 2.0) + g(0.0, -2.0) + 2.0 * (g(-1.0, 1.0) + g(1.0, 1.0) + g(1.0, -1.0) + g(-1.0, -1.0))) / 12.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  // Sun rays: the bright sky around the sun, smeared away from it. Trees and hills in front of it cut the dark gaps. Quarter size, one pass
  const ray = mat(`uniform sampler2D t; uniform vec2 sun; uniform float aspect; varying vec2 vUv;
    void main() { vec2 d = (sun - vUv) * 0.9; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0, k = 1.0, w = 0.0;
      for (int i = 0; i < 14; i++) { vec2 p = vUv + d * (float(i) + j) / 14.0; vec3 c = texture2D(t, p).rgb; vec2 e = (p - sun) * vec2(aspect, 1.0); s += min(max(c.r, c.g), 1.6) * k * exp(-dot(e, e) * 3.0); w += k; k *= 0.95; }
      gl_FragColor = vec4(vec3(s / w), 1.0); }`, { t: { value: null }, sun: { value: new THREE.Vector2() }, aspect: { value: 1.6 } });
  const sunAt = new THREE.Vector3(), fwd = new THREE.Vector3(), mood = new Array(9).fill(0), sunCol = new THREE.Color();
  const out = mat(`uniform sampler2D t, b, r; uniform vec3 rays; uniform vec3 shade, light, tune; uniform float aspect; varying vec2 vUv;
    void main() { vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * tune.z + rays * texture2D(r, vUv).r; gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      vec3 q = gl_FragColor.rgb; float l = dot(q, vec3(0.2126, 0.7152, 0.0722)); // grade: the mood of this part of the road, see moods.js
      q = mix(vec3(l), q, tune.x); q = clamp(q, 0.0, 1.0); q = mix(q, q * q * (3.0 - 2.0 * q), tune.y); q *= mix(shade, light, smoothstep(0.0, 0.85, l));
      vec2 v = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.4), 1.0); q *= 1.0 - 0.26 * smoothstep(0.30, 0.95, length(v)); gl_FragColor.rgb = max(q, 0.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`, { t: { value: null }, b: { value: null }, r: { value: null }, rays: { value: new THREE.Vector3() }, shade: { value: new THREE.Vector3(1, 1, 1) }, light: { value: new THREE.Vector3(1, 1, 1) }, tune: { value: new THREE.Vector3(1, 0, 0.05) }, aspect: { value: 1.6 } }, { toneMapped: true });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); };
  const free = () => { main?.dispose(); rays?.dispose(); rays = null; chain.forEach((c) => c.dispose()); main = null; chain = []; };
  // Some phone chips cannot draw into half-float pictures, or not with multisampling. Then the game draws straight to the screen.
  const ext = (n) => { try { return renderer.extensions.has(n); } catch { return false; } }, full = () => ext('EXT_color_buffer_float'), canHDR = () => full() || ext('EXT_color_buffer_half_float');
  const complete = (t) => { const gl = renderer.getContext(); renderer.setRenderTarget(t); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); return ok; };
  const build = () => {
    free(); if (!on) return; const o = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false };
    main = new THREE.WebGLRenderTarget(w, h, { ...o, samples: full() ? samples : 0, depthBuffer: true }); for (let i = 1; i <= LEVELS; i++) chain.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { ...o, depthBuffer: false }));
    rays = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), { ...o, depthBuffer: false });
    if (!complete(main) || !complete(chain[0])) { console.warn('[post] this device cannot draw the HDR picture; drawing straight to the screen'); free(); on = false; }
  };
  return {
    /** The picture the scene goes into, or null when it goes straight to the screen */ get target() { return on ? main : null; },
    /** Ask for the shaders of the final touches, and use the sun ray one once: it may not be needed until the sun is in view */
    warm(drawn = false) { if (!on || !main) return; if (drawn) { ray.uniforms.t.value = chain[1].texture; pass(ray, rays); renderer.setRenderTarget(null); return; } for (const [m, t] of [[down, chain[0]], [up, chain[0]], [ray, rays], [out, null]]) { quad.material = m; renderer.setRenderTarget(t); renderer.compile(sc, cam); } renderer.setRenderTarget(null); },
    setQuality(q) { const n = q.msaa ?? (q.name === 'high' ? 4 : 2), p = !!q.post && canHDR(); if (p !== on || n !== samples) { on = p; samples = n; build(); } },
    resize(W, H, pr) { const a = Math.max(2, Math.floor(W * pr)), b = Math.max(2, Math.floor(H * pr)); if (a === w && b === h && (main || !on)) return; w = a; h = b; build(); },
    render() {
      if (!on || !main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera); const ac = renderer.autoClear; renderer.autoClear = false;
      const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; let src = main;
      for (let i = 0; i < LEVELS; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i === 0 ? 1 : 0; pass(down, chain[i]); src = chain[i]; }
      // rays fade as the sun leaves the picture, and are strongest in thin mist
      const e = ctx.state.env, face = camera.getWorldDirection(fwd).dot(e.sunDir), power = e.dark ? 0 : THREE.MathUtils.smoothstep(face, 0.25, 0.75) * (0.20 + 0.5 * Math.min(e.mist * 4, 1) * (1 - e.mist)) * (1 - 0.75 * e.mist);
      sunCol.set(lookOf(e).rays); out.uniforms.rays.value.set(sunCol.r, sunCol.g, sunCol.b).multiplyScalar(power * Math.min(1, 0.4 + lookOf(e).beam)); if (power > 0.01) { sunAt.copy(camera.position).addScaledVector(e.sunDir, 1000).project(camera); ray.uniforms.sun.value.set(sunAt.x * 0.5 + 0.5, sunAt.y * 0.5 + 0.5); ray.uniforms.aspect.value = w / h; ray.uniforms.t.value = chain[1].texture; pass(ray, rays); } out.uniforms.r.value = rays.texture;
      moodAt(atmosphere.s, e, mood); out.uniforms.shade.value.fromArray(mood, 0); out.uniforms.light.value.fromArray(mood, 3); out.uniforms.tune.value.fromArray(mood, 6);
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(0.5 / chain[i].width, 0.5 / chain[i].height); pass(up, chain[i - 1]); }
      out.uniforms.t.value = main.texture; out.uniforms.b.value = chain[0].texture; out.uniforms.aspect.value = w / h; pass(out, null); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm;
    },
  };
}
