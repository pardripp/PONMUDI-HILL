// Work that can wait: building far vehicles, sending pictures to the graphics chip, making shaders. Jobs stand in a queue and
// are done in small slices after a frame is drawn. When frames run late the slices shrink, so the work never causes a stutter.
//   ctx.work.add(() => buildOne())                          one small job
//   ctx.work.add(function* () { for (...) { ...; yield; } })  a long job: it may be paused at every yield
//   options: { first: 0, label: 'traffic', key: 'traffic-3' }  a lower `first` goes earlier; a new job replaces a waiting one with the same key
// add() gives a promise (true when done, false when dropped). Keep each piece under about 2 ms.
export const SLICE = { easy: 4, tight: 1.5, late: 0.5 }; // ms a frame may spend here
const STARVE = 20; // frames after which one piece is done anyway

export function createBudget({ clock = () => performance.now(), target = 1000 / 60 } = {}) {
  const queue = []; let id = 0, hungry = 0, smooth = target; const stats = { done: 0, waiting: 0, longest: 0, longestLabel: '', slice: 0 };
  const close = (j, ok) => { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); stats.waiting = queue.length; if (ok) stats.done++; j.end(ok); };
  /** one piece of the first job in the line */
  function piece() {
    const j = queue[0], t = clock(); let over = true;
    try { if (!j.it) { const r = j.fn(); if (r && typeof r.next === 'function') { j.it = r; over = !!r.next().done; } } else over = !!j.it.next().done; } catch (e) { console.error(`[work] ${j.label}`, e); }
    const d = clock() - t; if (d > stats.longest) { stats.longest = d; stats.longestLabel = j.label; } if (over) close(j, true); return d;
  }
  return {
    stats, get size() { return queue.length; },
    add(fn, { first = 5, label = 'job', key = null } = {}) {
      if (key !== null) { const old = queue.find((j) => j.key === key); if (old) close(old, false); }
      return new Promise((end) => { const j = { fn, first, label, key, id: id++, it: null, end }; let i = queue.length; while (i > 0 && queue[i - 1].first > first) i--; queue.splice(i, 0, j); stats.waiting = queue.length; });
    },
    drop(key) { const j = queue.find((q) => q.key === key); if (j) close(j, false); return !!j; },
    /** Once a frame, after drawing. ms = time since the last frame, busy = ms this frame has already used */
    run(ms, busy = 0) {
      smooth += (Math.min(ms, 100) - smooth) * 0.2; if (!queue.length) { hungry = 0; stats.slice = 0; return 0; }
      const late = Math.max(smooth, ms); let slice = late < target * 1.15 ? SLICE.easy : late < target * 1.6 ? SLICE.tight : SLICE.late;
      slice = Math.min(slice, Math.max(0, target - 2 - busy)); if (slice < SLICE.late) slice = 0; if (!slice && ++hungry < STARVE) { stats.slice = 0; return 0; }
      hungry = 0; stats.slice = slice; const t = clock(); do piece(); while (queue.length && clock() - t < slice); return clock() - t;
    },
    /** Behind the loading page: do everything up to and including this `first`, letting the page breathe in between */
    async drain(upTo = Infinity, breathe = () => new Promise((r) => setTimeout(r)), slice = 24) { while (queue.length && queue[0].first <= upTo) { const t = clock(); do piece(); while (queue.length && queue[0].first <= upTo && clock() - t < slice); await breathe(); } },
  };
}
