// The Scenery board: light, weather, traffic and colours. It stands to one side, so a change shows on the hill at once.
// The values and their names are in core/options.js.
import { SCENE, SCENE_RANGE, SEEDS, isEased } from '../core/options.js';
import { ICONS, GABLE } from './icons.js';
import { h } from './dom.js';

const ROWS = [
  ['time', ICONS.moon, 'Light', 'The hour and the sky'], ['weather', ICONS.rain, 'Weather', 'Your tyres grip the same in all of them'], ['fog', ICONS.fog, 'Mist', 'How thick it is on the hill'],
  ['traffic', ICONS.road, 'Traffic', 'How busy the road is'], ['shadows', ICONS.shade, 'Shadow edges', ''], ['particles', ICONS.leaf, 'Dust, leaves and spray', ''], ['texture', ICONS.grid, 'Surface detail', 'Light is easier on a phone'], ['homes', ICONS.home, 'House colours', ''],
];
const TRAFFIC = { light: 'Light', medium: 'Medium', full: 'Full' };

export function createAround({ bus, settings }, close) {
  const click = () => bus.emit('ui:click'), paints = [], scene = () => settings.scene;
  const line = (icon, name, note, id) => { const small = h('small', null, note), el = h(id ? 'label.label' : 'span.label', id && { for: id }, icon, h('span', null, name, small)); return { el, small, note }; };
  const easy = { weather: () => isEased({ traffic: 'full', scene: { ...scene(), fog: 1 } }), fog: () => scene().fog < 1, traffic: () => settings.traffic !== 'full' };
  function choice(key, icon, name, note) {
    const values = key === 'traffic' ? TRAFFIC : SCENE[key], n = Object.keys(values).length, L = line(icon, name, note);
    const radios = Object.keys(values).map((v) => h('input', { type: 'radio', name: `ar-${key}`, id: `ar-${key}-${v}`, value: v, onchange: () => { click(); if (key === 'traffic') settings.set('traffic', v); else settings.setScene(key, v); } }));
    paints.push(() => { const on = key === 'traffic' ? settings.traffic : scene()[key]; for (const r of radios) r.checked = r.value === on; mark(key, L); });
    return h('div.opt', { role: 'radiogroup', 'aria-label': name }, L.el, h('div.seg', { style: `--n:${n > 4 ? 3 : n}` }, radios.map((r) => [r, h('label', { for: r.id }, values[r.value])])));
  }
  function slider(key, icon, name, note) {
    const [min, max] = SCENE_RANGE[key], id = `ar-${key}`, L = line(icon, name, note, id), out = h('output', { for: id }), input = h('input', { id, type: 'range', min, max, step: 0.1, oninput: () => settings.setScene(key, +(+input.value).toFixed(1)) });
    paints.push(() => { const v = scene()[key], t = v === 1 ? 'As it is' : v < 1 ? `${Math.round((1 - v) * 100)}% thinner` : `${Math.round((v - 1) * 100)}% thicker`; input.value = v; input.style.setProperty('--fill', `${(v - min) / (max - min) * 100}%`); input.setAttribute('aria-valuetext', t); out.textContent = t; mark(key, L); });
    return h('div.opt', null, L.el, out, input);
  }
  /** Says it where the choice is made: this one makes the road easier */
  const mark = (key, L) => { const on = !!easy[key]?.(); L.small.textContent = on ? 'Easier, so rides are not ranked' : L.note; L.small.classList.toggle('easier', on); };
  const mixNote = h('small'), back = h('button.btn.line', { type: 'button', onclick: () => { click(); settings.setScene('seed', 0); mix.focus(); } }, 'First mix'), mix = h('button.btn.line', { type: 'button', onclick: () => { click(); let n; do n = 1 + Math.floor(Math.random() * SEEDS); while (n === scene().seed); settings.setScene('seed', n); } }, 'Shuffle');
  paints.push(() => { const n = scene().seed; mixNote.textContent = n ? `Mix ${n}` : 'The first mix'; back.hidden = !n; });
  const sync = () => paints.forEach((f) => f());
  const el = h('section.board.around', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'around-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'around-title' }, 'Scenery')), h('i.kasavu'),
    h('div.body', null, ROWS.map(([key, ...r]) => (key === 'fog' ? slider : choice)(key, ...r)),
      h('div.opt.mix', null, h('span.label', null, ICONS.swap, h('span', null, 'Vehicles and roadside', mixNote)), back, mix),
      h('p.ranked', null, 'Less traffic, thinner mist, and clear, dusty or breezy weather make a ride easier. You still earn coins and stars, but the ride does not count for best times, ghosts, leaderboards or the daily challenge.')),
    h('footer', null, h('button.btn.text', { type: 'button', onclick: () => { click(); settings.resetScene(); settings.set('traffic', 'full'); } }, 'Reset'), h('button.btn.go', { type: 'button', onclick: close }, 'Done')));
  bus.on('settings', () => { if (el.parentNode) sync(); });
  return { el, sync };
}
