// Two tiny helpers. The whole interface is plain DOM; nothing is touched unless its value changed.

/** h('button.plate.wide', { onclick, 'aria-label': '..' }, child, ...). Strings that start with '<svg' are inserted as markup. */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    if (typeof c === 'string' && c.startsWith('<svg')) e.insertAdjacentHTML('beforeend', c);
    else e.append(c);
  }
  return e;
}

/** A text node that only writes to the page when the text is different. */
export function liveText(el) { let last = null; return (t) => { if (t !== last) { last = t; el.textContent = t; } }; }
/** Same idea for one CSS custom property. */
export function liveVar(el, name) { let last = null; return (v) => { if (v !== last) { last = v; el.style.setProperty(name, v); } }; }
/** Same idea for a class. */
export function liveClass(el, name) { let last = null; return (on) => { on = !!on; if (on !== last) { last = on; el.classList.toggle(name, on); } }; }

/** 154.23 -> "2:34" or "2:34.2"; over an hour "1:02:34" */
export function clock(sec, tenths = false) {
  const t = Math.max(0, tenths ? Math.floor(sec * 10 + 1e-6) / 10 : Math.floor(sec));
  const hr = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), p = (n) => String(n).padStart(2, '0');
  return (hr ? `${hr}:${p(m)}` : `${m}`) + `:${p(s)}` + (tenths ? `.${Math.floor((t * 10 + 1e-6) % 10)}` : '');
}
export const kmh = (ms) => Math.round(Math.abs(ms) * 3.6);
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
