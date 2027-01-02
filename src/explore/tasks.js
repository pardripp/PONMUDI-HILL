// Photo tasks: things to try to get into a picture. Each pays once. Plain facts in, so the tests need no browser.
//   shot = { kinds, herd, rare, stars, me (height of your vehicle as a share of the picture, 0 = not in it), cars (others in it),
//            zone, pin, s, view (viewpoint id), night, above (metres the camera is above the vehicle), vehicle, frame, aim }
export const TASKS = [
  { id: 'me', name: 'My ride', line: 'Fill a good part of the picture with your vehicle', coins: 30, ok: (q) => q.me > 0.3 },
  { id: 'river', name: 'By the river', line: 'Your vehicle at the Kallar bridge', coins: 40, ok: (q) => q.me > 0.1 && q.view === 'bridge' },
  { id: 'tea', name: 'Tea time', line: 'Your vehicle among the tea gardens', coins: 40, ok: (q) => q.me > 0.1 && q.zone === 'tea' },
  { id: 'block', name: 'Kerala traffic', line: 'Four other vehicles in one picture', coins: 50, ok: (q) => q.cars >= 4 },
  { id: 'ele', name: 'After you, aana', line: 'Your vehicle and an elephant together', coins: 100, ok: (q) => q.me > 0.05 && q.kinds.includes('elephant') },
  { id: 'dance', name: 'The dancer', line: 'A three-star picture of a peacock', coins: 80, ok: (q) => q.best === 'peacock' && q.stars === 3 },
  { id: 'stripes', name: 'Steady hands', line: 'A three-star picture of a tiger', coins: 150, ok: (q) => q.best === 'tiger' && q.stars === 3 },
  { id: 'herd', name: 'Family photo', line: 'Three animals in one picture', coins: 80, ok: (q) => q.herd >= 3 },
  { id: 'bend', name: 'From up here', line: 'Your vehicle in a hairpin, from at least 8 m above', coins: 60, ok: (q) => q.me > 0.04 && q.pin && q.above >= 8 },
  { id: 'dark', name: 'Night owl', line: 'Your vehicle on the night drive', coins: 60, ok: (q) => q.me > 0.1 && q.night },
  { id: 'card', name: 'Wish you were here', line: 'A viewpoint in the Postcard frame', coins: 60, ok: (q) => q.view && q.frame === 'postcard' },
  { id: 'rare', name: 'Proof!', line: 'A rare animal, caught on camera', coins: 200, ok: (q) => !!q.rare },
  { id: 'top', name: 'Above the clouds', line: 'Your vehicle at the summit', coins: 80, ok: (q) => q.me > 0.1 && q.zone === 'summit' },
  { id: 'art', name: 'Horn OK please', line: 'The Komban Lorry in the Lorry art frame', coins: 100, ok: (q) => q.me > 0.15 && q.vehicle === 'lorry' && q.frame === 'lorry' },
];
/** The tasks this picture finishes, leaving out the ones in done */
export const finished = (shot, done = {}) => TASKS.filter((t) => !done[t.id] && t.ok(shot));
