// One picture, large, with what you can do with it. Opens after a shot and from the album.
import { h } from '../ui/dom.js';
import { ICONS } from '../ui/icons.js';
import { share, save } from './share.js';
import { drop } from './photos.js';

const TRASH = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.300 10.500v5.500M13.700 10.500v5.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TELL = ['', 'In the picture', 'A good one', 'Perfect shot'];
export function createViewer({ bus }, nameOf) {
  let shot = null, url = null, after = null, sure = false, from = null;
  const img = h('img', { alt: '' }), film = h('video', { controls: true, loop: true, playsinline: true, hidden: true }), title = h('b'), line = h('span'), stars = h('span.vstars', { role: 'img' }, ICONS.star, ICONS.star, ICONS.star), note = h('p', { role: 'status' });
  const btn = (cls, icon, label, run) => h(`button.btn${cls}`, { type: 'button', onclick: () => { bus.emit('ui:click'); run(); } }, icon, h('span', null, label));
  const file = () => `ponmudi-${new Date(shot.at).toISOString().slice(0, 10)}-${shot.id.slice(-4)}.${shot.clip ? shot.blob.type.split('/')[1] : 'jpg'}`, tell = (t) => { note.textContent = t; };
  const sBtn = btn('.go', ICONS.share, 'Share', async () => { const s = shot; tell(''); const t = await share(s.blob, file(), `${s.place}, Ponmudi. Taken in Ponmudi: 22 Hairpins.`); if (shot === s) tell(t); });
  const dBtn = btn('.line', ICONS.get, 'Save', async () => { const s = shot, t = await save(s.blob, file()); if (shot === s) tell(t); });
  const xBtn = btn('.line.bin', TRASH, 'Delete', async () => { if (!sure) { sure = true; xBtn.lastChild.textContent = 'Really delete?'; return; } await drop(shot.id); const a = after; hide(); a?.(); }), back = btn('.line', ICONS.back, 'Back', () => hide());
  const el = h('section.viewer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo', hidden: true }, h('div.vpic', null, img, film), h('div.vside', null, h('div.vwords', null, title, line, stars), note, h('div.vbtns', null, sBtn, dBtn, xBtn, back)));
  function show(s, { kept = true, fresh = false, gone = null, won = [] } = {}) {
    shot = s; after = gone; sure = false; from = document.activeElement; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(s.blob); img.hidden = !!s.clip; film.hidden = !s.clip; if (s.clip) { film.src = url; film.play().catch(() => {}); } else { img.src = url; img.alt = `Photo at ${s.place}`; } el.setAttribute('aria-label', s.clip ? 'Clip' : 'Photo'); xBtn.hidden = !kept; xBtn.lastChild.textContent = 'Delete'; back.lastChild.textContent = s.clip && fresh ? 'Back to the replay' : fresh ? 'Another' : 'Back';
    const names = (s.rare ? [nameOf(s.best || s.kinds[0], s.rare)] : s.kinds.map((k) => nameOf(k))).filter(Boolean); title.textContent = names.length ? names.join(' and ') : s.place; line.textContent = names.length ? `${s.place} · ${s.line}` : s.line; stars.hidden = !s.stars; stars.setAttribute('aria-label', `${s.stars} of 3 stars. ${TELL[s.stars] || ''}`); [...stars.children].forEach((c, i) => c.classList.toggle('won', i < s.stars));
    tell(won.length ? `${won.length > 1 ? 'Photo tasks' : 'Photo task'} done: ${won.map((t) => t.name).join(', ')}. +${won.reduce((n, t) => n + t.coins, 0)} coins` : s.clip ? (!kept ? 'Your album holds no more clips, so this one is not kept. Save or share it now.' : fresh ? 'Kept in your album.' : '') : !kept ? 'Your album is full, so this one is not kept. Save or share it now, or delete some photos.' : fresh ? 'Kept in your album.' : ''); el.hidden = false; sBtn.focus({ preventScroll: true });
  }
  function hide() { if (el.hidden) return; el.hidden = true; shot = null; if (url) { URL.revokeObjectURL(url); url = null; img.removeAttribute('src'); film.pause(); film.removeAttribute('src'); film.load(); } if (from?.isConnected) from.focus({ preventScroll: true }); }
  return { el, show, hide, get open() { return !el.hidden; },
    /** Returns true when the key was for the viewer */
    key(e) { if (el.hidden) return false; if (e.code === 'Escape') { e.preventDefault(); hide(); return true; } if (e.code === 'Tab') { const f = [...el.querySelectorAll('button')].filter((x) => !x.hidden), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } return true; } };
}
