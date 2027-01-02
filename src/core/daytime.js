// Time of day: what the player chose (settings.scene) turned into plain facts in state.env. Looks only, never the driving.
//   env.time    one of TIMES, the time being shown ('own' = the early morning the hill was designed in)
//   env.lamps   0..1: street lamps, house windows, signs and headlights are on. Read this to switch any lamp
//   env.dark    true when it is fully dark to the eye: a night ride, or the night chosen in the settings
//   env.night   the night mode's own switch, set by modes/. A night ride always shows the night, whatever was chosen
//   env.shadows one of SHADOWS
// After a change the bus says 'daytime' with { time, lamps, dark }. ?time=dusk in the address tries one without saving it.
export const TIMES = ['own', 'golden', 'midday', 'overcast', 'dusk', 'night'], SHADOWS = ['crisp', 'normal', 'soft'];

export function applyDaytime(env, settings, only = null) {
  const scene = settings?.scene || {}, time = env.night ? 'night' : TIMES.includes(only) ? only : TIMES.includes(scene.time) ? scene.time : 'own';
  env.time = time; env.dark = time === 'night'; env.lamps = env.dark || time === 'dusk' ? 1 : 0; env.shadows = SHADOWS.includes(scene.shadows) ? scene.shadows : 'normal'; return env;
}
