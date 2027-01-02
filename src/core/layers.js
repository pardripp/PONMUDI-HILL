// The order in which the picture is put together, back to front. Every see-through thing takes its place from here, so
// two parts of the game never fight over who is in front. docs/GRAPHICS.md explains each layer.

/** Solid things hide each other by depth; their order only saves work, by drawing what covers the most first */
export const SOLID = { things: 0, road: 1, ground: 5, sky: 50 };

/** See-through things, `mesh.renderOrder`. Numbers leave gaps: add a name here rather than a bare number in a file */
export const SEE = {
  cloudSea: -10,   // the sea of cloud in the valley, behind everything else see-through
  sticker: 0,      // letters and stripes on vehicles and signs, waterfalls
  groundMark: 1,   // wear, stains, moss, patches, puddles, fallen leaves painted on the ground
  skid: 2,         // tyre marks
  shadow: 3,       // soft contact shadows, over every mark and under every light
  river: 4,
  lightPool: 5,    // headlight and lamp light lying on the road
  glass: 6,
  halo: 7,         // glow around a vehicle's lamps
  lampGlow: 8,     // glow around street lamps and windows
  beam: 9,         // light shafts and headlight cones
  particle: 10,    // dust, spray, smoke, mist, leaves, insects
  rain: 11,
  spark: 12,
  front: 20,       // anything right in front of the camera
};

/** Flat things on the ground: how far each is pulled towards the camera so it never flickers against the road.
 *  Use as { polygonOffset: true, polygonOffsetFactor: n, polygonOffsetUnits: n } */
export const LIFT = { groundMark: -1, paint: -3, skid: -4, shadow: -5, lightPool: -6 };
