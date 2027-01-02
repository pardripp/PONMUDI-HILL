// What is drawn over what, from first to last. Solid things are drawn before see-through ones, and each of the two groups
// follows these numbers; things with the same number go near to far (solid) or far to near (see-through).
// Every `renderOrder` in the game must be one of these: tests/options.test.mjs looks.
export const LAYERS = {
  0: 'Houses, plants, people, animals, vehicles, props',
  1: 'Road and the tyre marks on it', 3: 'Window glass',
  4: 'Light on the ground at night', 5: 'The ground (after the road, which hides most of it) and lamp glows',
  10: 'Smoke, dust, spray and mist', 11: 'Rain', 12: 'Sparks',
  20: 'River', 50: 'Sky and far hills (last of the solid things, so hidden sky costs nothing)', 60: 'The sea of clouds below the summit', 61: 'Street lamps and fireflies', 62: 'Sunbeams', 63: 'Drifting dust in the light', 64: 'Headlamp beams in mist and dark',
};
// After all of these the finished picture goes through world/post.js (glow, colour, vignette) and the screens are laid on top.
