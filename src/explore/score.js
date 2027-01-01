// What is in the picture? Plain numbers, so it can be tested without a browser.
//   list  = [{ kind, rare, x, y, d }]: x, y = place in the picture (-1..1), d = height of the animal as a share of the picture's height
/** Returns { kinds, rare, stars, best }: one star for having it in view, two for a good size, three for a close and centred picture */
export function judge(list) {
  const seen = list.filter((a) => Math.abs(a.x) < 0.95 && Math.abs(a.y) < 0.95 && a.d > 0.045); let stars = 0, best = null, top = -1;
  for (const a of seen) { const mid = Math.max(Math.abs(a.x), Math.abs(a.y)), n = a.d > 0.24 && a.d < 1.5 && mid < 0.6 ? 3 : a.d > 0.11 ? 2 : 1, v = n * 10 + Math.min(a.d, 1) - mid * 0.1; if (v > top) { top = v; stars = n; best = a.kind; } }
  return { kinds: [...new Set(seen.map((a) => a.kind))], rare: seen.find((a) => a.rare)?.rare || null, stars, best };
}
