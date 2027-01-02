// Every icon in the game, drawn for this project. One 24 px grid, 2 px strokes, round joins.
// They take the colour of the text around them.
const svg = (box, body, cls = 'ico') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;
const line = (d) => svg('0 0 24 24', `<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</g>`);
const solid = (d) => svg('0 0 24 24', `<g fill="currentColor">${d}</g>`);

export const ICONS = {
  pause: solid('<rect x="6" y="5" width="4.2" height="14" rx="1"/><rect x="13.8" y="5" width="4.2" height="14" rx="1"/>'),
  play: solid('<path d="M7 4.6v14.8c0 .8.9 1.3 1.6.8l11-7.4c.6-.4.6-1.2 0-1.6l-11-7.4C7.900 3.300 7 3.800 7 4.600z"/>'),
  fog: line('<path d="M4 8h11M18.500 8H20M4 12.500h3M10.500 12.500H20M4 17h9M16.500 17H20"/>'),
  shade: svg('0 0 24 24', '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
  leaf: line('<path d="M5 19C4 10 9.500 4.500 20 4.500 20 15 14.500 20 7 17M5 19c2.500-5 5.500-7.500 9.500-9"/>'),
  grid: line('<path d="M4 4.500h16v15H4zM4 9.500h16M4 14.500h16M9.500 4.500v5M14.500 9.500v5M9.500 14.500v5"/>'),
  camera: line('<path d="M3.500 8.500h3.700l1.700-2.700h6.200l1.700 2.700h3.700v10H3.500z"/><circle cx="12" cy="13.200" r="3.200"/>'),
  sound: line('<path d="M4 9.500v5h3.300l4.700 4v-13l-4.700 4z"/><path d="M15.500 9.200a4 4 0 0 1 0 5.600M18 6.800a7.400 7.400 0 0 1 0 10.400"/>'),
  muted: line('<path d="M4 9.500v5h3.300l4.700 4v-13l-4.700 4z"/><path d="M16 9.700l4.600 4.600M20.600 9.700L16 14.300"/>'),
  settings: line('<path d="M4 7h9M17.500 7H20M4 17h2.500M11 17h9"/><circle cx="15.200" cy="7" r="2.300"/><circle cx="8.800" cy="17" r="2.300"/>'),
  help: line('<path d="M12 6.300C10 4.900 7 4.600 3.500 5.200v13c3.500-.6 6.500-.3 8.500 1.100 2-1.400 5-1.700 8.500-1.100v-13C17 4.600 14 4.900 12 6.300zM12 6.300v13"/>'),
  get: line('<path d="M12 4v10.500M7.500 10.300L12 14.800l4.500-4.500M5 19.500h14"/>'),
  swap: line('<path d="M4 8.500h15M15.200 4.700L19 8.500l-3.800 3.800M20 15.500H5M8.800 11.700L5 15.500l3.800 3.800"/>'),
  power: line('<path d="M12 3.800v8.200M7.300 6.900a7.300 7.300 0 1 0 9.400 0"/>'),
  screen: line('<path d="M4 9V4.500h5M15 4.500h5V9M20 15v4.500h-5M9 19.500H4V15"/>'),
  home: line('<path d="M3.800 11.500L12 4.500l8.200 7M6.300 9.800v9.700h11.400V9.800M10 19.500v-5h4v5"/>'),
  retry: line('<path d="M18.900 14.500a7.300 7.300 0 1 1-.6-6.200M18.800 3.900v4.700h-4.700"/>'),
  share: line('<path d="M12 14.500V3.800M8 7.300l4-3.600 4 3.600M7.500 11H5v9h14v-9h-2.500"/>'),
  back: line('<path d="M10.500 5.500L4 12l6.500 6.500M4.500 12H20"/>'),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
  horn: line('<path d="M3.500 10v4l4 .8L19 19V5L7.500 9.200zM8.200 15.200l1.300 4.300h2.600l-1.300-3.400"/>'),
  rotate: line('<rect x="8" y="2.500" width="8" height="14" rx="1.600"/><path d="M3.500 13.500c0 4 3.300 7 7.700 7M8.800 18.200l2.600 2.300-2.600 2"/>'),
  paw: solid('<ellipse cx="12" cy="16" rx="5" ry="4.2"/><ellipse cx="5.300" cy="11.200" rx="1.900" ry="2.500"/><ellipse cx="9.500" cy="7.200" rx="2" ry="2.700"/><ellipse cx="14.500" cy="7.200" rx="2" ry="2.700"/><ellipse cx="18.700" cy="11.200" rx="1.900" ry="2.500"/>'),
  boost: solid('<path d="M13.500 2.500L5 13.500h5.500L9.500 21.500 19 10h-6z"/>'),
  wheel: line('<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.200"/><path d="M3.800 11h6M14.200 11h6M12 14.200v6"/>'),
  picture: line('<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M4 16.500l5-5 4 4 2.500-2.500 4.500 4.500"/><circle cx="15.800" cy="8.800" r="1.300"/>'),
  road: line('<path d="M8.500 4L4 20M15.500 4L20 20M12 5v2.500M12 11v2.500M12 17v2.500"/>'),
  bus: line('<path d="M4 17V7.200C4 5.400 5.400 4.500 7 4.500h10c1.600 0 3 .9 3 2.700V17zM4 11.500h16M12 4.500v7"/><circle cx="7.800" cy="17.800" r="1.900"/><circle cx="16.200" cy="17.800" r="1.900"/>'),
  crate: line('<path d="M4 8.500L12 4.500l8 4v8L12 20.500l-8-4zM4 8.500l8 4 8-4M12 12.500v8"/>'),
  down: line('<path d="M5 5h9a3.500 3.500 0 0 1 0 7H9.500a3.500 3.500 0 0 0 0 7H19M15.500 15.500L19 19l-3.500 3.500"/>'),
  endless: line('<path d="M12 12c-2-2.800-3.600-4-5.300-4a4 4 0 0 0 0 8c1.700 0 3.300-1.200 5.300-4s3.600-4 5.300-4a4 4 0 0 1 0 8c-1.700 0-3.300-1.200-5.300-4z"/>'),
  moon: line('<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"/>'),
  talk: line('<path d="M4 5.500h16v10.500h-9L6.500 20v-4H4zM8 9.300h8M8 12.300h5"/>'),
  heart: solid('<path d="M12 20.300C6 15.800 3.300 12.700 3.300 9.200A4.600 4.600 0 0 1 12 7a4.600 4.600 0 0 1 8.700 2.200c0 3.500-2.700 6.600-8.700 11.100z"/>'),
  lock: line('<rect x="5" y="10.500" width="14" height="9.500" rx="1.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>'),
  check: line('<path d="M5 12.500l4.700 4.700L19.500 7"/>'),
  flame: solid('<path d="M12.800 2.500c.6 3.700-4.800 6-4.800 11a2.800 2.800 0 0 0 2.300 2.800c-.6-2.300 1-3.600 1.900-5 .9 1.700 3 2.700 2.700 5.200 1.300-.5 1.900-1.800 1.800-3.200 1.300 1.200 1.900 2.700 1.600 4.300-.5 2.600-2.900 4.400-6.200 4.400-3.900 0-6.700-2.600-6.700-6.500 0-5.700 6.300-7.300 7.400-13z"/>'),
  // The hairpin on the painted board: a road that comes back on itself. Drawn for a left turn, mirrored for right.
  hairpin: svg('0 0 40 48', '<path d="M31 45V19a11 11 0 0 0-22 0v13" fill="none" stroke="currentColor" stroke-width="6.500"/><path d="M1 29.500h16L9 42z" fill="currentColor"/>', 'ico hairpin'),
  coin: svg('0 0 24 24', '<circle cx="12" cy="12" r="10" fill="#e2b13c"/><circle cx="12" cy="12" r="7.200" fill="none" stroke="#8e6116" stroke-width="1.600"/><path d="M12 7.500l1.400 3 3.200.400-2.400 2.200.600 3.200-2.800-1.600-2.800 1.600.600-3.200-2.400-2.200 3.200-.400z" fill="#8e6116"/>', 'ico coin'),
  lock: line('<rect x="5" y="10.500" width="14" height="9.500" rx="1.600"/><path d="M8.200 10.500V7.800a3.800 3.800 0 0 1 7.600 0v2.700"/>'),
  garage: line('<path d="M3.500 20V9.500L12 4l8.500 5.500V20M7 20v-7.500h10V20M7 16.200h10"/>'),
  cup: line('<path d="M7.500 4.500h9v5a4.500 4.500 0 0 1-9 0zM7.500 6H4c0 3 1.300 5 3.800 5.200M16.500 6H20c0 3-1.300 5-3.800 5.200M12 14v3.500M8.500 20h7"/>'),
  gift: line('<path d="M4.500 11.500h15V20h-15zM3.500 7.800h17v3.700h-17zM12 7.800V20M12 7.800C10 3.500 6.500 4 7 6.300c.2 1 1.500 1.500 5 1.500M12 7.800c2-4.300 5.500-3.800 5 -1.500-.2 1-1.500 1.500-5 1.500"/>'),
  tick: line('<path d="M5 12.800l4.500 4.500L19.500 7"/>'),
  rain: line('<path d="M7 14a4 4 0 0 1 .3-8A5.200 5.200 0 0 1 17 7.500a3.300 3.300 0 0 1 .3 6.500M8 17l-1 3M12.500 17l-1 3M17 17l-1 3"/>'),
  star2: line('<path d="M12 3.800l2.500 5.300 5.800.800-4.200 4.100 1 5.800-5.100-2.800-5.100 2.800 1-5.800-4.200-4.100 5.800-.800z"/>'),
  star: svg('0 0 48 48', '<path d="M24 3.500l6.200 13.300 14.500 1.900-10.600 10.100 2.700 14.400L24 36.200 11.200 43.200l2.700-14.400L3.300 18.700l14.500-1.900z"/>', 'star'),
};


// A tharavadu gable: tiled roof with curved eaves and brass finials. Sits on top of every board.
export const GABLE = (() => {
  const W = 480, top = (x) => 12 + 44 * Math.pow(Math.min(1, Math.abs(x - W / 2) / (W / 2)) , 1.0) * 0.86, eave = (x) => 58 - 8 * Math.pow(Math.abs(x - W / 2) / (W / 2), 3);
  const pts = Array.from({ length: 41 }, (_, i) => i * W / 40), roof = `M${pts.map((x) => `${x.toFixed(1)} ${(x < W * 0.3 || x > W * 0.7 ? top(x) + 0 : 12 + 44 * 0.4 * 0.86).toFixed(1)}`).join('L')}L${[...pts].reverse().map((x) => `${x.toFixed(1)} ${eave(x).toFixed(1)}`).join('L')}z`;
  const ribs = Array.from({ length: 39 }, (_, i) => { const x = (i + 1) * W / 40, k = (x - W / 2) * 0.12, y0 = (x < W * 0.3 || x > W * 0.7 ? top(x) : 27.2); return `M${(x - k * 0.6).toFixed(1)} ${y0.toFixed(1)}L${(x + k * 0.1).toFixed(1)} ${eave(x).toFixed(1)}`; }).join('');
  const fin = (x) => `<path d="M${x - 5} 28h10l-2-5a4 4 0 1 0-6 0zM${x} 17l-2.200-6L${x} 3l2.200 8z" fill="#d9a63a"/>`;
  return svg(`0 0 ${W} 62`, `<path d="${roof}" fill="#a5442a"/><path d="${ribs}" stroke="#7d2f1b" stroke-width="2" fill="none"/><path d="M${W * 0.3} 27.200H${W * 0.7}" stroke="#7d2f1b" stroke-width="5"/>${fin(W * 0.3)}${fin(W / 2)}${fin(W * 0.7)}`, 'gable');
})();
