// The speed display: F3, `?debug=1` or "Show speed" in the settings. It names the graphics chip, so one picture of it says a lot.
import { textureUse } from '../core/meter.js';

export function createSpeed(ctx, root) {
  const { renderer, scene, settings, state, meter, work, bus } = ctx, el = document.createElement('pre'); el.className = 'speednote'; el.setAttribute('aria-hidden', 'true');
  let on = false, t = 0, heavy = 0, tex = { mb: 0, count: 0 }, chip = '';
  const name = () => { if (chip) return chip; try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); chip = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1').replace(/ Direct3D.*| \(0x[0-9a-f]+\)/gi, ''); } catch { chip = 'unknown'; } return chip; };
  const show = (v) => { on = v; if (on) { root.append(el); t = heavy = 0; } else el.remove(); };
  const f = (v, d = 0) => v.toFixed(d);
  function paint() {
    const r = meter.read(), d = meter.drawn, pools = Object.entries(meter.pools()).map(([k, [a, b]]) => `${k} ${a}/${b}`), cars = state.traffic.filter((v) => v.active).length, size = renderer.getDrawingBufferSize(new ctx.THREE.Vector2()), rows = [
      name(), `${ctx.quality.name}${settings.graphics === 'auto' ? ' (auto)' : ''}  ${size.x}x${size.y}`,
      `${f(r.fps)} fps   1% low ${f(r.low1)}   worst ${f(r.worst)} ms`, `frame ${f(r.mid, 1)} ms   game ${f(r.busy, 1)} ms   over 50 ms: ${r.slow}`,
      `${d.calls} draws   ${f(d.triangles / 1000)}k triangles   ${cars} vehicles`, `pictures ${tex.mb} MB (${tex.count})   shaders ${renderer.info.programs?.length ?? 0}   shapes ${renderer.info.memory.geometries}`,
      `waiting work ${work.size}   slice ${f(work.stats.slice, 1)} ms   longest ${f(work.stats.longest, 1)} ms ${work.stats.longestLabel}`];
    for (let i = 0; i < pools.length; i += 3) rows.push(pools.slice(i, i + 3).join('   ')); if (meter.phases.length) rows.push(`start ${f(meter.phases.reduce((n, p) => n + p[1], 0) / 1000, 1)} s: ${[...meter.phases].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, ms]) => `${k} ${ms}`).join(', ')}`);
    el.textContent = rows.join('\n');
  }
  const forced = new URLSearchParams(location.search).get('debug') === '1', sync = () => show(forced || settings.speed); sync(); bus.on('settings', (e) => { if (e.key === 'speed') show(settings.speed); });
  return { toggle() { settings.set('speed', !on); }, update(dt) { if (!on) return; heavy -= dt; if (heavy <= 0) { heavy = 3; tex = textureUse(scene, renderer); } t -= dt; if (t <= 0) { t = 0.5; paint(); } } };
}
