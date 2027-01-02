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

## Result, version 1.6.0
Draw calls / triangles, and time against 1.5.0. The two versions were timed in turn, twice on Low and Medium and four times on High. Single runs still swing by up to a third when the machine is busy.

| Place | Low | Medium | High |
|---|---|---|---|
| Village | 150 / 474k / -3% | 259 / 873k / +8% | 278 / 1,034k / +14% |
| Tea estates | 160 / 510k / -4% | 251 / 1,147k / +1% | 273 / 1,537k / 0% |
| Forest | 125 / 387k / -8% | 212 / 817k / +2% | 219 / 1,031k / +14% |
| Mist | 118 / 344k / -9% | 177 / 698k / +6% | 193 / 912k / 0% |
| Summit | 72 / 205k / -3% | 122 / 525k / -5% | 123 / 675k / +3% |

Memory after start is 237 MB on Low (218 MB in 1.5.0). `assets/` is still about 26 MB, because the new surfaces are painted in code. None of this was measured on a real graphics card or a real phone.

## What was upgraded
**Vehicles.** New: gloss, metallic, pearl, satin and matte paint, stripes, rims, glass tint, headlamp colour, underglow, a dirt slider, scratches, brake discs and calipers behind open rims. Already there: panel gaps, tyre tread, fluted lamps, cabins behind glass, mirrors, handles, wipers, plates, roof racks.

**Traffic.** New: an SUV, an old saloon and scooters; paint and dirt that change from trip to trip; other wheels; roof loads; turn signals; exhaust and dust; simpler shapes far away. Already there: eleven other kinds, brake lights.

**Nature.** New: fallen leaves and petals, pebbles, logs, tree ferns, wild flowers, weeds at walls, bark and rock relief with moss, puddles on the ground, wind gusts, plants that bend as you pass, river bed and glints. Already there: layered trees, tea, grass, wind sway.

**Particles.** New: pollen, grass seed, midges, butterflies, dragonflies, moths at lamps, falling petals, rain splashes, dust veils, bike sparks. Already there: dust in sunbeams, fireflies, mist, rain, tyre dust.

**Buildings and roads.** New: worn plaster, cement, tiles and tin; rain streaks, cracks, moss and mud; rooms and curtains behind windows, lit at night; shutters, gutters, pipes, awnings, shop fronts, wires, notice boards, bins. Roads have stone texture, sealed cracks, tyre marks, paved hairpins, crossings, rumble strips, painted words and reflectors.

**Characters.** New: fabric weave, creases, seams, buttons, silk sheen, hair shine, varied clothes, umbrellas in the rain, things in their hands, glossy hooves and sunlit coats.

**Props.** New: 19 painted surfaces, and new models for bowls, festival items, garlands and delivery loads; aged signs and landmark props.

**Light and shadows.** New: six times of day with windows, street lamps and headlights switching by themselves; crisp, normal and soft shadows; contact shadows; cool shade and warm bounce light; soft edge light on people. Already there: bloom, vignette, haze, sun rays, a colour grade for each part of the road.

**Layers.** New: one table for the drawing order, `src/core/layers.js`.

**Customisation.** New: the Scenery board (light, weather, mist, particles, shadow edges, surface detail, house colours, traffic, shuffle number) and the Details tab in the garage.

**Speed switches.** Low skips rooms behind windows, wall marks, bark and rock relief, ground puddles, litter, paint flake, traffic particles and the smallest props. The player can also choose fewer particles and light surface detail.

## Left out, and why
- Heat shimmer: the hill is cool and wet.
- Manholes, bollards, neon, city pavements, brick and wood-siding fronts: out of place on a Kerala hill road.
- Raised speed bumps: they would change the driving. There are painted strips instead.
- Separate switches for each drawing layer.
- New paint for lorries, buses and autos in traffic; lettering on tyres.
- Edge light on animals and vehicles; shadows of power lines; contact shadows of trunks and rocks on Low and Medium.
- A menu for fabrics, accessories or roadside people's clothes, and free colour pickers.
- House colours on the cottages, the sanatorium and the landmarks, which keep their own.

## Smooth frames
- **Work that can wait** goes to `ctx.work` (`src/core/budget.js`): `ctx.work.add(fn, { first, label, key })`, where `fn` does one small thing or is a generator that yields between pieces. The queue gets 4 ms of a good frame, 1.5 ms of a tight one and 0.5 ms of a late one. `await ctx.work.drain(upTo)` empties it behind the loading page.
- **Counting** is done by `ctx.meter` (`src/core/meter.js`): frame times, 1% lows and start-up steps (`meter.phase('name')`). Every pool of reused things reports itself with `ctx.meter.pool('dust', () => [used, size])`.
- **Seeing it:** F3, `?debug=1`, or Settings > Graphics > Show speed. It also names the graphics chip.
- **Launch check:** `node tools/launch.mjs --levels low,high --out a.json --base old.json` lists the worst frames after the start with their shaders, pictures and shapes. `--auto` plays with the automatic level.
