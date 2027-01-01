// A small board a little before each viewpoint, so nobody has to guess where to stop.
import { VIEWPOINTS } from '../explore/places.js';

export function buildViewpoints(S) {
  for (const v of VIEWPOINTS) {
    const p = S.find({ s: v.s - 30, w: 1.5, d: 0.7, sides: [-1], span: 14, near: 3.2, far: 4.6, relief: 2 }) || S.find({ s: v.s - 30, w: 1.5, d: 0.7, sides: [-1, 1], span: 28, near: 3.2, far: 6, relief: 2.6 }); S.note(`view ${v.id}`, p); if (!p) continue;
    const foot = p.floor - p.base + 0.5, yaw = p.side < 0 ? p.yaw - 0.9 : p.yaw + 0.9; // turned towards whoever is driving up
    S.draw(p.x, p.z, yaw, (K) => { for (const x of [-0.5, 0.5]) K.bar([[x, -foot, 0], [x, 2.05, 0]], 0.04, { tex: 'wood', col: '#b99a78', seg: 7 }); K.box(1.3, 0.82, 0.05, 0, 1.2, 0.03, { tex: 'wood', col: '#a98a68', skip: '' }); S.board(K, 0, 1.61, 0.062, 1.24, 0.76, { bg: '#6b3a16', edge: '#f3e9c9', lines: [['കാഴ്ച', 0.44, '#ffd76a'], ['VIEWPOINT', 0.26, '#ffffff']] }); }, p.floor + 0.04);
  }
}
