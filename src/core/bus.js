export function createBus() {
  const m = new Map();
  return {
    on(t, f) { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); return () => m.get(t).delete(f); },
    emit(t, d) { const l = m.get(t); if (l) for (const f of [...l]) { try { f(d); } catch (e) { console.error(`[bus:${t}]`, e); } } },
  };
}
