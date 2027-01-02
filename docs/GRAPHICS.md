# Graphics overhaul: plan, layers and limits

## How the picture is drawn
The game uses three.js (WebGL 2) with plain JavaScript modules and no build step. `src/world/index.js` draws one frame: the scene goes into an HDR picture, then `src/world/post.js` adds bloom, sun rays, the colour grade for that part of the road, and a vignette. Low skips that and draws straight to the screen. Most surfaces are standard three.js materials with small additions patched into their shaders. Textures are either files in `assets/` or painted on a canvas once at start.

What limits speed, measured on 1.5.0:
- **Plants on High** are the largest cost: 932k of 1,666k triangles in the tea estates, which is also the slowest place at every level.
- **Vehicles on Low** are 188k to 276k triangles, about half of the picture.
- Draw calls peak at 375 on High, 332 on Medium and 220 on Low.

## Who does what
| Part | Covers |
|---|---|
| 1. Vehicles and traffic | `src/vehicles` cars, buses, bikes and paint; traffic variety |
| 2. Nature and particles | `src/nature` plants and ground cover; `src/fx` |
| 3. Buildings and roads | homes, shops, walls, road surface and street furniture |
| 4. People, animals and props | figures, clothes, animals, every small object |
| 5. Light and shadows | `src/world` light, shadows, post, moods |
| 6. Customisation | `src/core/options.js`, garage and settings screens |
| 7. Joining and speed | this file, `src/core/layers.js`, `tools/perf.mjs`, the joined branch |

## Layers, back to front
Solid things sort themselves by depth. See-through things need an order, and it lives in one table, `src/core/layers.js`.

| Layer | What is in it | Order |
|---|---|---|
| Sky and clouds | `world/sky.js` | solid, drawn last so hidden sky costs nothing |
| Far horizon | far mountains, cloud sea in the valley | `SEE.cloudSea` |
| Middle distance | terrain, tea slopes, homes, far plants | solid |
| Traffic and people | vehicles, walkers, animals | solid, stickers at `SEE.sticker` |
| Player and props | the player's vehicle, signs, things to collect | solid, stickers at `SEE.sticker` |
| Marks on the ground | wear, stains, puddles, leaves, then tyre marks, then contact shadows | `SEE.groundMark`, `SEE.skid`, `SEE.shadow` |
| Water and glass | river, windows | `SEE.river`, `SEE.glass` |
| Lights | pools on the road, halos, lamp glow, beams | `SEE.lightPool`, `SEE.halo`, `SEE.lampGlow`, `SEE.beam` |
| Air | dust, spray, mist, leaves, insects, rain, sparks | `SEE.particle`, `SEE.rain`, `SEE.spark` |
| Close foreground | leaves or drops right at the camera | `SEE.front` |
| Picture | bloom, rays, grade, vignette | `world/post.js` |
| Screen | menus and driving display | HTML over the canvas |

## Rules
1. Anything see-through takes its `renderOrder` from `SEE`, never a bare number, and sets `depthWrite: false`. The river is the one exception.
2. Anything flat on the ground takes its `polygonOffset` from `LIFT`. Never lift it with a height alone: that flickers far away.
3. Leaves, railings and wires are cut out (`alphaTest`) rather than see-through.
4. Keep the sharpness even: about 200 to 500 picture pixels per metre on anything seen close to the road, like the walls in `nature/kit.js` (`REP`). Things that repeat share one picture.
5. Whatever repeats is instanced or merged. New particles go into the pools in `src/fx`, not into pools of their own.
6. Low gains nothing that costs time. New shader work is switched off there by a define.
7. Nothing moves a hitbox, the road surface, or anything the driving code reads.

## Limits
Each place below must stay inside these on the joined branch. Time is compared with 1.5.0 on the same machine.

| Level | Draw calls | Triangles | Time |
|---|---|---|---|
| Low | 250 | 650k | +5% |
| Medium | 380 | 1,400k | +15% |
| High | 450 | 1,900k | +25% |

Files in `assets/` stay under 32 MB (26.4 MB in 1.5.0). Estimated texture memory stays under 300 MB on High and 110 MB on a phone on Low.

## Baseline, version 1.5.0
Draw calls / triangles / milliseconds. The times come from software drawing in a 640x360 window without a graphics card, so they only mean something next to each other. Repeat runs differ by up to 5%.

| Place | Low | Medium | High |
|---|---|---|---|
| Village | 209 / 608k / 294 | 332 / 921k / 619 | 375 / 1,018k / 699 |
| Tea estates | 220 / 621k / 349 | 313 / 1,298k / 1,432 | 368 / 1,666k / 2,003 |
| Forest | 159 / 491k / 312 | 271 / 945k / 775 | 289 / 1,112k / 1,117 |
| Mist | 164 / 443k / 263 | 220 / 800k / 598 | 250 / 963k / 1,086 |
| Summit | 72 / 269k / 218 | 117 / 601k / 473 | 117 / 681k / 1,067 |

Measure with `node tools/perf.mjs --out before.json`, then `node tools/perf.mjs --out after.json --base before.json`. Add `--counts` for a quick check of draw calls and triangles without times, and `--phone low,high` for phone levels.
