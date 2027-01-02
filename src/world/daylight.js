// What each time of day looks like, as plain numbers. 'own' is the early morning the hill was designed in; the others are
// set against it. Used by atmosphere.js (air), sky.js, lighting.js, beams.js, post.js and moods.js.
//   dir    where the sun (or moon) stands      sun, power   its colour and strength     fill   strength of the light from the sky
//   cool, warm, warmth   the air away from and toward the sun       mist   tint of the mist       cover   more (or less) cloud
//   horizon, zenith, glow, lit, shade   the sky and both sides of its clouds    ground   light thrown back up by the land
//   bounce cool light from the sky into the shade, and its strength; warm light thrown up by sunny ground, and its strength
//   soft, depth   blur and darkness of shadows   clouds   cloud shadows on the land   rays, beam   light seen in the air
//   grade  shade rgb, light rgb, colour (x), contrast (+), bloom (+)
const own = {
  dir: [0.60, 0.44, 0.67], sun: '#ffdcab', power: 5.2, fill: 1.06, cool: '#a9bfcf', warm: '#ffcb8c', warmth: 1, mist: [1, 1, 1], cover: 0, stars: 0,
  horizon: [0.42, 0.60, 0.80], zenith: [0.085, 0.205, 0.47], glow: [1.55, 1.12, 0.66], lit: [1, 1, 1], shade: [1, 1, 1], ground: [0.085, 0.088, 0.050],
  soft: 1, depth: 0.96, clouds: 1, rays: '#ffd9a0', beam: 1, bounce: ['#a9c4ea', 0.22, '#e0b070', 0.42], grade: [1, 1, 1, 1, 1, 1, 1, 0, 0],
};
export const LOOKS = {
  own,
  golden: { ...own, dir: [-0.62, 0.27, 0.70], sun: '#ffae62', power: 5.0, fill: 0.98, cool: '#b3aebb', warm: '#ffa255', warmth: 1.05, mist: [1.08, 0.95, 0.84],
    horizon: [0.78, 0.56, 0.42], zenith: [0.115, 0.19, 0.40], glow: [1.75, 0.92, 0.38], lit: [1.14, 0.82, 0.60], shade: [0.98, 0.82, 0.84], ground: [0.120, 0.082, 0.045],
    soft: 1.2, bounce: ['#a8b2e0', 0.34, '#f0a060', 0.55], rays: '#ffb869', beam: 1.25, grade: [0.985, 0.985, 1.03, 1.035, 1.0, 0.93, 1.05, 0.02, 0.02] },
  midday: { ...own, dir: [0.22, 0.93, 0.30], sun: '#fff1dc', power: 5.0, fill: 1.10, cool: '#adc6de', warm: '#dfe4e2', warmth: 0.42, cover: 0.03,
    horizon: [0.46, 0.67, 0.90], zenith: [0.055, 0.180, 0.48], glow: [1.15, 1.08, 0.96], lit: [1.05, 1.11, 1.22], shade: [1.18, 1.18, 1.18], ground: [0.125, 0.125, 0.078],
    soft: 0.85, bounce: ['#a9c8f0', 0.26, '#e4cfa0', 0.60], rays: '#fff0d8', beam: 0.55, grade: [1, 1.0, 1.01, 0.985, 1.0, 1.045, 1.03, 0.02, -0.01] },
  overcast: { ...own, dir: [0.35, 0.82, 0.45], sun: '#e6edf2', power: 1.15, fill: 1.22, cool: '#adb8bf', warm: '#c4cac9', warmth: 0.40, mist: [0.90, 0.92, 0.94], cover: 0.50,
    horizon: [0.56, 0.62, 0.66], zenith: [0.33, 0.39, 0.45], glow: [0.72, 0.75, 0.77], lit: [0.62, 0.72, 0.86], shade: [0.94, 0.95, 0.94], ground: [0.068, 0.074, 0.052],
    soft: 2.6, depth: 0.60, bounce: ['#c0ccd8', 0.25, '#a8a890', 0.12], clouds: 0, rays: '#dfe6ea', beam: 0, grade: [0.985, 1.0, 1.02, 0.975, 1.0, 1.045, 0.90, 0.02, -0.02] },
  dusk: { ...own, dir: [-0.72, 0.13, 0.68], sun: '#ff7f58', power: 1.0, fill: 1.5, cool: '#4b5578', warm: '#ff7440', warmth: 0.40, mist: [0.36, 0.35, 0.47], cover: 0.02, stars: 0.5,
    horizon: [0.36, 0.25, 0.31], zenith: [0.030, 0.052, 0.150], glow: [1.15, 0.42, 0.20], lit: [0.68, 0.33, 0.33], shade: [0.34, 0.30, 0.42], ground: [0.030, 0.027, 0.034],
    soft: 1.8, depth: 0.80, bounce: ['#9aa0e0', 0.55, '#c08070', 0.22], clouds: 0, rays: '#ff8a55', beam: 0.25, grade: [0.965, 0.975, 1.06, 1.03, 0.985, 0.98, 1.02, 0, 0.04] },
  night: { ...own, sun: '#9db8ff', power: 0.85, fill: 2.3, soft: 1, clouds: 0, beam: 0, bounce: ['#000000', 0, '#000000', 0] }, // the moon; its sky and air are painted in sky.js and atmosphere.js
};
export const lookOf = (env) => LOOKS[env.time] || own;
