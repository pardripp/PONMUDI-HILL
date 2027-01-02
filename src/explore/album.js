// The album: animals with their best photos and rare sightings, viewpoints and bowls found, and every photo taken.
import { h } from '../ui/dom.js';
import { ICONS, GABLE } from '../ui/icons.js';
import { pic } from '../ui/menu.js';
import { WILD, WHERE, loadWild } from '../ui/wildlog.js';
import { RARE } from './rare.js';
import { TASKS } from './tasks.js';
import { VIEWPOINTS, BOWLS } from './places.js';
import { all, ROOM, CLIPS } from './photos.js';

export const nameOf = (kind, rare) => (rare && RARE[kind]?.id === rare ? RARE[kind].name : WILD[kind]?.name) || '';
/** What the whole album holds, for the menu: [found, total] */
export function tally(box) { const w = loadWild(), d = box.data, n = (o) => Object.keys(o || {}).length; return [Object.keys(WILD).filter((k) => w[k] > 0).length + n(d.rare) + n(d.viewpoints) + n(d.found), Object.keys(WILD).length * 2 + VIEWPOINTS.length + BOWLS.length]; }
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function createAlbum(ctx, close) {
  const { bus, explore } = ctx, box = explore.box, viewer = explore.viewer; let tab = 'animals', urls = [], photos = [], turn = 0, one = null;
  const tabs = [['animals', 'Animals'], ['places', 'Places'], ['tasks', 'Tasks'], ['photos', 'Photos']], radios = tabs.map(([id]) => h('input', { type: 'radio', name: 'al-tab', id: `al-${id}`, value: id, onchange: () => { bus.emit('ui:click'); tab = id; one = null; draw(); } })), view = h('div.alview'), pips = tabs.map(() => h('span.pip'));
  const body = h('div.body', null, view), el = h('section.board.wild.album', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'album-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'album-title' }, 'Album')), h('i.kasavu'), h('div.altabs.seg', { role: 'radiogroup', 'aria-label': 'Album pages', style: '--n:4' }, radios.map((r, i) => [r, h('label', { for: r.id }, tabs[i][1], pips[i])])), body,
    h('footer', null, h('button.btn.line.alback', { type: 'button', hidden: true, onclick: () => { bus.emit('ui:click'); const k = one; one = null; draw(); view.querySelector(`[data-k=${k}]`)?.focus(); } }, ICONS.back, 'All animals'), h('button.btn.go', { type: 'button', onclick: close }, 'Done')));
  const thumb = (p) => { const u = URL.createObjectURL(p.thumb); urls.push(u); return u; }, free = () => { for (const u of urls) URL.revokeObjectURL(u); urls = []; };
  /** The best picture of a kind: most stars, then the newest */
  const bestOf = (kind, rare) => photos.filter((p) => p.best === kind && (!rare || p.rare === rare)).sort((a, b) => b.stars - a.stars || b.at - a.at)[0];
  const starRow = (n) => h('span.vstars', { role: 'img', 'aria-label': `${n} of 3 stars` }, [0, 1, 2].map((i) => { const s = h('i', null, ICONS.star); s.firstChild.classList.toggle('won', i < n); return s; }));
  const open = (p) => { bus.emit('ui:click'); viewer.show(p, { gone: refresh }); };

  function animals() {
    const w = loadWild(), d = box.data;
    return h('div.wildgrid', null, Object.keys(WILD).map((k) => {
      const n = w[k] || 0, best = bestOf(k), R = RARE[k], got = d.rare[R.id];
      return h(`button.beast${n ? '.met' : ''}${best ? '.shotof' : ''}`, { type: 'button', 'data-k': k, 'aria-label': `${n ? WILD[k].name : 'Not met yet'}${n ? `, met ${n} times` : ''}${got ? `, rare: ${R.name}` : ''}`, onclick: () => { bus.emit('ui:click'); one = k; draw(); el.querySelector('.alback').focus({ preventScroll: true }); } },
        h('span.shot', null, h('img', { src: best ? thumb(best) : pic(k), alt: '' })), h('b', null, n ? WILD[k].name : 'Not met yet'), h('span.ml', { lang: 'ml' }, n ? WILD[k].mal : ''), h('span.where', null, WHERE[k]), h('span.count2', null, n ? `${n}×` : ''), h(`span.rare${got ? '.got' : ''}`, { 'aria-hidden': 'true' }, ICONS.star));
    }));
  }
  function animal(k) {
    const n = loadWild()[k] || 0, R = RARE[k], got = box.data.rare[R.id], best = bestOf(k), rareBest = got && bestOf(k, R.id), S = WILD[k];
    return h('div.beastpage', null,
      h('div.bigshot', null, best ? h('button.pick', { type: 'button', 'aria-label': 'Open the photo', onclick: () => open(best) }, h('img', { src: thumb(best), alt: `Your best photo of ${S.name}` })) : h(`span.ghost${n ? '.met' : ''}`, null, h('img', { src: pic(k), alt: '' })), best ? starRow(best.stars) : h('small', null, n ? 'No photo yet. Stop, then open photo mode while it is on the road' : 'Keep driving. It is out there')),
      h('div.about', null, h('h3', null, n ? S.name : 'Not met yet', n ? h('span.ml', { lang: 'ml' }, S.mal) : null), h('p', null, n ? `${S.line.replace(/[^.!?]$/, '$&.')} Met ${n === 1 ? 'once' : `${n} times`}.` : 'Nobody has told you its name yet.'), h('p.where', null, `Lives in: ${WHERE[k].toLowerCase()}`),
        h(`div.rarecard${got ? '.got' : ''}`, null, ICONS.star, h('div', null, h('b', null, got ? R.name : 'A rare sighting'), got ? h('span.ml', { lang: 'ml' }, R.mal) : null, h('p', null, got ? `${R.line}. Seen ${got === 1 ? 'once' : `${got} times`}.` : 'Something special walks here now and then. About one group in fourteen.')), rareBest && rareBest !== best ? h('button.pick', { type: 'button', 'aria-label': 'Open the photo', onclick: () => open(rareBest) }, h('img', { src: thumb(rareBest), alt: R.name })) : null)));
  }
  function places() {
    const d = box.data, n = Object.keys(d.found).length, m = Object.keys(d.viewpoints).length;
    const G = explore.finds.golden;
    return [h(`div.golden${G.got ? '.got' : ''}`, null, h('i.bowl'), h('div', null, h('b', null, 'Golden bowl of the day'), h('span', null, G.got ? 'You found it. A new one is hidden tomorrow.' : `Somewhere ${G.hint}. Worth 75 coins, today only.`))), h('h3', null, 'Manjadi bowls', h('small', null, `${n} of ${BOWLS.length}`)), h('p.lead', null, 'Brass bowls of red lucky seeds, left at the edge of the road. Drive up close to one to take it.'),
      h('ol.bowls', null, BOWLS.map((b) => h(`li${d.found[b.id] ? '.got' : ''}`, { title: b.hint, 'aria-label': `${b.hint}: ${d.found[b.id] ? 'found' : 'not found yet'}` }, h('i'), h('span', null, b.id === 1 ? 'Start to 1' : `${b.id - 1} to ${b.id}`)))),
      h('h3', null, 'Viewpoints', h('small', null, `${m} of ${VIEWPOINTS.length}`)), h('p.lead', null, 'Look for the brown boards, then stop for a moment.'),
      h('ul.views', null, VIEWPOINTS.map((v) => { const got = d.viewpoints[v.id], p = got && photos.find((q) => q.view === v.id && !q.clip); return h(`li${got ? '.got' : ''}`, null, p ? h('button.pick.vshot', { type: 'button', 'aria-label': `Your photo of ${v.name}`, onclick: () => open(p) }, h('img', { src: thumb(p), alt: '' })) : h('i.stamp', { 'aria-hidden': 'true' }, got ? ICONS.picture : '?'), h('div', null, h('b', null, got ? v.name : 'Not found yet'), h('span', null, got ? v.line : `${(v.s / 1000).toFixed(1)} km from the start`))); }))];
  }
  function tasksPage() {
    const done = box.data.tasks || {}, n = TASKS.filter((t) => done[t.id]).length;
    return [h('h3', null, 'Photo tasks', h('small', null, `${n} of ${TASKS.length}`)), h('p.lead', null, 'Get these into a picture. Each one pays once.'),
      h('ul.views.tasklist', null, TASKS.map((t) => h(`li${done[t.id] ? '.got' : ''}`, null, h('i.stamp', { 'aria-hidden': 'true' }, done[t.id] ? '✓' : ICONS.picture), h('div', null, h('b', null, t.name), h('span', null, t.line)), h('em', null, done[t.id] ? 'Done' : `+${t.coins}`))))];
  }
  function gallery() {
    if (!photos.length) return h('div.noshots', null, ICONS.picture, h('p', null, 'No photos yet. While driving, pause and choose Photo mode, or press F.'));
    return [h('p.lead', null, `${photos.filter((p) => !p.clip).length} of ${ROOM} photos and ${photos.filter((p) => p.clip).length} of ${CLIPS} clips, kept only on this device.`), h('div.gallery', null, photos.map((p) => h(`button.pick${p.clip ? '.clip' : ''}`, { type: 'button', 'aria-label': `${p.clip ? 'Clip, ' : ''}${p.place}, ${day(p.at)}`, onclick: () => open(p) }, h('img', { src: thumb(p), alt: '', loading: 'lazy' }), h('span', null, p.clip ? [ICONS.play, p.place] : p.rare || p.best ? nameOf(p.best, p.rare) : p.place))))];
  }
  const count = () => { const w = loadWild(), n = (o) => Object.keys(o || {}).length, k = Object.keys(WILD); pips[0].textContent = `${k.filter((x) => w[x] > 0).length}/${k.length}`; pips[1].textContent = `${n(box.data.found) + n(box.data.viewpoints)}/${BOWLS.length + VIEWPOINTS.length}`; pips[2].textContent = `${TASKS.filter((t) => box.data.tasks?.[t.id]).length}/${TASKS.length}`; pips[3].textContent = photos.length || ''; };
  function draw() { free(); count(); radios.forEach((r) => { r.checked = r.value === tab; }); el.querySelector('.alback').hidden = !one; view.replaceChildren(...[tab === 'animals' ? (one ? animal(one) : animals()) : tab === 'places' ? places() : tab === 'tasks' ? tasksPage() : gallery()].flat()); body.scrollTop = 0; }
  async function refresh() { const id = ++turn; try { photos = await all(); } catch { photos = []; } if (id === turn && el.isConnected) draw(); }
  return { el, sync() { tab = 'animals'; one = null; photos = []; draw(); refresh(); }, left: free };
}
