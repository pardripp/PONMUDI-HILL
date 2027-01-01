// Final picture on medium and high: HDR render with multisampling, a restrained bloom, filmic tone mapping, a light grade.
// Low draws straight to the screen.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export function createPost(ctx) {
  const { renderer, scene, camera } = ctx; let main = null, chain = [], on = false, samples = 4, w = 1, h = 1;
  const quad = new THREE.Mesh(new THREE.BufferGeometry()), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  // Dual-filter blur: cheap, wide and free of blocky shimmer. The first step tames single hot pixels.
  const down = mat(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
    vec3 g(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.0, 2.6, l); c /= 1.0 + l * 0.12; } return c; }
    void main() { gl_FragColor = vec4((g(vec2(0.0)) * 4.0 + g(vec2(1.0)) + g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0))) / 8.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mat(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; vec3 g(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
    void main() { gl_FragColor = vec4((g(-2.0, 0.0) + g(2.0, 0.0) + g(0.0, 2.0) + g(0.0, -2.0) + 2.0 * (g(-1.0, 1.0) + g(1.0, 1.0) + g(1.0, -1.0) + g(-1.0, -1.0))) / 12.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  const out = mat(`uniform sampler2D t, b; uniform float aspect; varying vec2 vUv;
    void main() { vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * 0.050; gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      vec3 q = gl_FragColor.rgb; float l = dot(q, vec3(0.2126, 0.7152, 0.0722)); // grade: a touch of contrast and colour, warm lights, neutral shadows
      q = mix(vec3(l), q, 1.04); q = clamp(q, 0.0, 1.0); q = mix(q, q * q * (3.0 - 2.0 * q), 0.08); q *= mix(vec3(0.995, 1.0, 1.005), vec3(1.02, 1.0, 0.97), l);
      vec2 v = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.4), 1.0); q *= 1.0 - 0.26 * smoothstep(0.30, 0.95, length(v)); gl_FragColor.rgb = max(q, 0.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`, { t: { value: null }, b: { value: null }, aspect: { value: 1.6 } }, { toneMapped: true });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); };
  const free = () => { main?.dispose(); chain.forEach((c) => c.dispose()); main = null; chain = []; };
  // Some phone chips cannot draw into half-float pictures, or not with multisampling. Then the game draws straight to the screen.
  const ext = (n) => { try { return renderer.extensions.has(n); } catch { return false; } }, full = () => ext('EXT_color_buffer_float'), canHDR = () => full() || ext('EXT_color_buffer_half_float');
  const complete = (t) => { const gl = renderer.getContext(); renderer.setRenderTarget(t); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); return ok; };
  const build = () => {
    free(); if (!on) return; const o = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false };
    main = new THREE.WebGLRenderTarget(w, h, { ...o, samples: full() ? samples : 0, depthBuffer: true }); for (let i = 1; i <= LEVELS; i++) chain.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { ...o, depthBuffer: false }));
    if (!complete(main) || !complete(chain[0])) { console.warn('[post] this device cannot draw the HDR picture; drawing straight to the screen'); free(); on = false; }
  };
  return {
    setQuality(q) { const n = q.msaa ?? (q.name === 'high' ? 4 : 2), p = !!q.post && canHDR(); if (p !== on || n !== samples) { on = p; samples = n; build(); } },
    resize(W, H, pr) { const a = Math.max(2, Math.floor(W * pr)), b = Math.max(2, Math.floor(H * pr)); if (a === w && b === h && (main || !on)) return; w = a; h = b; build(); },
    render() {
      if (!on || !main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera); const ac = renderer.autoClear; renderer.autoClear = false;
      const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; let src = main;
      for (let i = 0; i < LEVELS; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i === 0 ? 1 : 0; pass(down, chain[i]); src = chain[i]; }
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(0.5 / chain[i].width, 0.5 / chain[i].height); pass(up, chain[i - 1]); }
      out.uniforms.t.value = main.texture; out.uniforms.b.value = chain[0].texture; out.uniforms.aspect.value = w / h; pass(out, null); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm;
    },
  };
}
