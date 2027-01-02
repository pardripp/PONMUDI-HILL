# How the game works

Plain ES modules, no bundler and no build step. `src/main.js` loads each system, owns the state machine and runs the frame loop. Systems share one `ctx` object and talk through an event bus.

## Frame loop
Physics runs at a fixed 120 Hz. Every drawn frame interpolates between the last two physics steps, so the game handles the same at 30 fps and at 144 fps. After that each system gets `update(dt)`, and the world renders.

## Where things are
- `s` is metres along the road and `off` is sideways, positive to the right. India drives on the left, so your lane is at `off = -1.85` and oncoming traffic at `+1.85`.
- Forward is `(sin h, 0, cos h)` and y is up. Models face +z.
- `src/core/route.js` answers every question about the road: position, height, heading, curvature, banking, width and the hairpins.
- Placement always uses a seeded random generator, so the hill is identical on every load.

## The hill
The road is a spline built from curvature, with its own grade profile. `tools/build-terrain.mjs` grows the mountain around it and bakes `data/terrain.bin`. Trees, tea, homes and signs are placed by plain functions that also run in Node, so a test can check that nothing stands on the road.

The air, the drifting mist banks and the cloud shadows are one shared shader function in `world/atmosphere.js`, so land, plants, vehicles and sky always agree. Sun rays are a quarter-size pass in `world/post.js`. Sunbeams between the trees, dust and headlamp cones are in `world/beams.js`, and `world/moods.js` holds the colour grade and bloom of each part of the road, blended at the edges. Low leaves out the beams, colour moods, cloud shadows, mist banks, sun rays and soft leaf edges. A tree whose hue is 2, 3 or 4 is in flower (`nature/forest.js`), and a negative glow on a building means a lamp that is lit only at night.

**Time of day.** `core/daytime.js` turns `settings.scene` into facts in `state.env`: `time`, `lamps` (0 to 1, read this to switch anything that glows), `dark` and `shadows`. `env.night` is only the night mode's own switch and always wins. `world/daylight.js` is one table with the numbers of each time: sun, sky, air, shade, shadows and grade. After a change the bus says `daytime`. `?time=dusk` in the address tries one.

**Weather for the eye.** `world.setAir({ fog, mist, clear, rain, cover, dust })` lies on top of the hill's own weather. It never touches `env.slick`, which is what the tyres feel.

**Contact shadows.** `world/contact.js` draws every soft patch under things in one call. `world.contact.fix(...)` is for what stays put, `world.contact.put(...)` for what moves, each frame. Vehicles, people, animals, trunks and rocks are already in there.

## Driving
| File | Job |
|---|---|
| `sim/player.js` | Bus, bike and 4x4 handling: grip, weight, steering feel, boost, handbrake |
| `sim/traffic.js` | Eleven kinds of traffic that keep distance, overtake and queue |
| `sim/collisions.js` | Boxes against boxes and barriers |
| `sim/wildlife.js` | Animals that walk out, hold up the traffic and leave |
| `sim/camera.js` | Chase, far and cab views |

## Ways to play
`src/modes/` holds everything beyond the plain climb. `state.rideMode` names the mode of a ride: `climb` `bus` `delivery` `downhill` `endless` `night` `story`.
| File | Job |
|---|---|
| `modes/list.js`, `modes/story.js` | The modes, bus stops, loads and the twelve stories, as plain numbers and words |
| `modes/rules.js` | Stops, timetable, passenger requests, load, brake heat, road lamps, overtake chains, lives and time limits. Runs inside the physics step, so the tests drive it like the game |
| `modes/index.js` | Chooses a ride, keeps bests, shows the ghost and pays coins |
| `modes/recorder.js`, `modes/double.js` | Records a run and draws a second vehicle on it |
| `modes/scenery.js` | Bus stops, passengers, finish banners and the load on the vehicle |
| `world/night.js` | Headlights, street lamps and fireflies. `state.env.night` also darkens the sky and air |
| `ui/modes.js` | Mode board, story board, the plate while driving and the finish board |

To add a story, add an entry to `CHAPTERS`. To add a mode, add it to `MODES` and `rideFor`. The best climb of each vehicle is kept in `ponmudi_v2_ghost_<vehicle>`.

## People and animals
Each model is a compact binary file with three levels of detail and one texture set.
- `vehicles/rider.js` solves arms and legs with inverse kinematics from targets such as "hand here, foot there".
- `vehicles/animals.js` plants every hoof on the ground and lets the body pass over it. Fur is drawn as thin shells of strands.
- `nature/crowd.js` brings the people nearest to you to life. Bus passengers are baked into one mesh, so a full bus costs one or two draw calls.

## Screens
Menus are kasavu cloth under a tiled roof; what you read while driving is painted road furniture. `ui/style.css` has the colours and shapes, `ui/modes.css` the ways to play, and `ui/screens.css` the finish: cloth weave, the row of vehicles, garage meters, goals, pause and finish boards. Class names are shared by every style sheet, so give a new one a name of its own. `ui/scenes.js` draws the small paintings on the mode tiles; a new mode needs an entry there. After a change run `node src/ui/dev/check.mjs`, which opens every screen at nine sizes and reports anything cut off or touching.

## Look of vehicles, people and animals
- `vehicles/shade.js` works out once per model how closed-in each vertex is (attribute `shade`). The shared vehicle paint in `materials.js` uses it for dark corners, and adds road dust, old rain marks and rain beads. Low quality keeps the shade and drops the rest.
- `vehicles/trim.js` holds what only your own vehicle gets: cabins behind clear glass, wipers, curtains, tassels, tools. Ask `fine()` in `parts.js` before adding more, so traffic stays light. Put cabin parts inside `m.indoors(...)` so no rain falls on them.
- `vehicles/people.js` marks limbs, clothes, head, hair and eyes (attribute `part`), so cloth creases, hair has strands and eyes shine. `windy()` gives a rider's shirt its flutter.
- `DRESS` in the same file says how each person is dressed (sleeve end, hems, buttons, silk, denim, shoes), and the shader puts seams, stitches, buttons, weave and soles there. Low (`LITE`) skips that.
- Clothes colours: `WARDROBE` lists [top, below the waist] for each person and null keeps the cloth as it was woven. `setWardrobe({ sir: [['#cfe0c8', null]] })` changes them at any time, and the people at the roadside change at once. `dyeable(name)` gives one body its own colours without copying any picture.
- `nature/crowd.js`, `THINGS` and `carried()`: what people have with them, such as a tea basket, a school bag, shopping, an umbrella when it rains, a glass of tea or a phone.
- `vehicles/animals.js`, `hide()`: breathing, belly shade, wet coats, glossy hooves, a sunlit edge, and red earth on the elephants.
- `vehicles/dirt.js` keeps how dusty, muddy and wet your own vehicle is. It goes by distance and ground: verges dirty it fast, wet earth gives mud, rain washes dust off first and mud last. Each ride starts clean. `mine()` in `materials.js` gives your vehicle its own copy of the shared paint, so traffic is not touched; a new painted or lettered surface gets dirty by itself. Low quality skips it.
- After changing a model, run `node tools/portraits.mjs van,tiger` to take its menu picture again.

**Dressing up a vehicle.** `src/vehicles/look.js` is the list of finishes, stripes, rims, glass, lamp colours and underglow, as plain data. Each choice is one saved slot, `part:vehicle`; `style.js` puts it on the model. `dirt:<vehicle>` is 0 to 1, or nothing for dirt that builds up by itself.

**Passing traffic.** Each trip gets a number, `v.look` (`sim/traffic.js`), and `vary.js` turns it into paint, wheels, a roof load and dirt. Shapes are shared: parts inked with the colour `'tint'` are white and take the vehicle's own colour in the shader, so a new colour needs no new shape. `settings.scene.seed` picks another mix of vehicles and `settings.traffic` how many. `v.indicate` is the turn signal: 1 left, -1 right, 2 both.

**Far versions.** `far.js` makes two simpler versions of every passing vehicle from the finished model, and switches by its size on the screen (distances in `AT`). Anything new on a traffic model that uses the main material is included by itself; a part that comes and goes needs `userData.load`. Lamp glows stay separate and keep the name `veh-glow-`.

**In the air.** `fx/road.js` adds exhaust and dust for the traffic and sparks for a sliding bike, using the pools of `fx/index.js`. Low skips it.

## Props
Everything small that stands, hangs, is carried or is collected is in `src/props/`. Nothing there has a flat colour.

| File | What it does |
|---|---|
| `art.js` | Paints 19 surfaces once in code (paint, brass, iron, cloth, jute, paper, petal, rind and so on): colour, relief and roughness in one texture |
| `kit.js` | `Prop` collects parts (box, turn, tube, cut, leaf, sheet) into one mesh. All props share one material, so a prop is one draw |
| `make.js` | The props: bowls, festival things, garlands, delivery loads, the stop, lamps, and what people carry |
| `wear.js` | `weather()` ages a painted board; `roadPaint()` is worn paint on the road |

- To add a prop, write it in `make.js` inside `once()`, which keeps the shape for the next time. `src/props/test/props.test.mjs` checks it for bad numbers, size and triangles.
- `node tools/props.mjs out.png "token onam,load milk"` draws a sheet of props.
- For small village things, `either(K, plain, full)` and `extra(K, full)` in `nature/lean.js` give Low a simpler shape without another draw.
- Village things use the nature kit, which knows some of the same surfaces by name (`tex: 'brass'`, see `nature/layers.js`).

## Photos, album and replays
`src/explore/` only reads the game. It stops the world with `state.photo` or `state.replay` and takes the camera with `state.freeCam`.

| File | What it does |
|---|---|
| `photo.js`, `frames.js`, `looks.js` | Photo mode. The picture is drawn again at full size, then coloured and framed in a 2D canvas |
| `sight.js`, `score.js` | Finds a camera spot with nothing in the way, checks which animals really show, and gives the stars |
| `photos.js` | The photo shelf: IndexedDB `ponmudi_photos`, 80 pictures and 6 clips at most |
| `tasks.js`, `sight.js` | What each photo task needs, and whether a camera can see its subject past hills, leaves and vehicles |
| `places.js`, `finds.js`, `rare.js` | Where bowls and viewpoints are, how they are found, and the rare animals |
| `album.js`, `viewer.js`, `share.js` | The album, one large picture or clip, and getting it out: web share, download or the Android app's `PonmudiFiles` |
| `replay.js`, `witness.js`, `clip.js` | Plays `modes.recorder.last` again through `sim.play()`. The witness remembers the traffic and animals near you; clips come from `MediaRecorder` |

What was found is kept in `progress.box('explore')`. New bowls, viewpoints and rare animals are announced as facts, and the rewards pay for them. Photo tasks and the golden bowl of the day (`goldenFor(day)`, the same for everyone) are paid by `explore/index.js`.

## Events
Commands: `cmd:start` `cmd:restart` `cmd:demo` `cmd:pause` `cmd:resume` `cmd:home` `cmd:vehicle` `cmd:camera` `cmd:respawn` `cmd:reverse`
Facts: `mode` `countdown` `hit` `pin` `finish` `horn` `gear` `vehicle` `overtake` `wild` `animal` `footfall` `result` `night` `daytime` `mode:select` `mode:stop` `mode:doors` `mode:missed` `mode:cargo` `mode:hot` `mode:life` `mode:lap` `mode:lamp` `mode:check` `mode:ask` `mode:answer` `collect` `golden` `viewpoint` `viewpoint:near` `rare` `photo` `photo:taken` `replay`

## Speed
[GRAPHICS.md](GRAPHICS.md) has the layers, the limits for each graphics level and how to measure them with `tools/perf.mjs`. Medium and Low cut distances, shadows, fur and the number of people. Auto picks a level and changes it if the frame rate drops.

## Phones
`src/core/device.js` decides whether this is a phone. Phones use `PHONE_QUALITY` and a 60 fps cap, and they fetch the animals after the menu appears. Low and Medium use half-size character, animal and ground colour textures; High and Ultra load them full size (`RICH.hd`, read once at start). Medium and up draw through `world/post.js`, which falls back to drawing straight to the screen if the chip can't render half-float pictures. Ultra is phone-only and gives people and animals near the camera desktop detail (`RICH.ultra`). `src/ui/touch.js` holds the thumb controls and `src/ui/phone.js` holds full screen, tilt, the back button and installing. `sw.js` keeps files for offline play. Raise its `VERSION` whenever a picture, model or sound changes.

## Online
`src/online/` holds everything online, and the game never waits for it. `index.js` ties it together, `api.js` talks to the service with plain fetch and WebSocket, `sync.js` joins progress from several devices, `race.js` runs live races and `panel.js` is the Online board. Race cars send their position only when the others could not have guessed it, about once a second. Challenge links hold the whole challenge after the `#`, so they need no service. The server's rules are in `online/setup.sql`, and `online/README.md` explains the setup.

## Android app
`android/` wraps the game in one full-screen WebView. `MainActivity.java` serves every file from inside the app at `https://appassets.androidplatform.net/` and refuses any other address except the online service, so it plays offline. Google sign-in opens in the phone's browser and comes back through `com.parthipbinu.ponmudi://signin`. The page is opened with `?app=android`, which `device.js` reads as `APP`: no service worker and no install button. `android/build.mjs` builds and signs `Ponmudi.apk` with a JDK and tools from Maven Central, with no Android SDK. Phones only install an update signed with the same key, so keep the key it makes.

## Tests
`npm test` drives every vehicle up the whole road, rams every barrier, watches the cameras for jolts, runs traffic for minutes and checks that no plant or building touches the road.

## Scenery options
`core/options.js` lists what the player can choose on the Scenery board (`ui/around.js`): light, weather, mist, shadows, particles, surface detail, house colours and a shuffle number. To add one, add it there with its default, and a row in `around.js`.

- Read `settings.scene`. It is always complete, also with an old or damaged save. Change it with `settings.setScene(name, value)`, which refuses anything not listed and emits `settings` with `{ key: 'scene', name, value }`.
- Weather and mist go to `world.setAir` through `airOf`, and wind is `state.env.wind`. They change what you see, never the grip: the tyres read `env.slick`, the road's own water.
- Particles and surface detail change `ctx.quality.particles` and `ctx.quality.detail` in `tuneQuality`, so a system only has to follow `setQuality`.
- **Fair play:** less than full traffic, thinner mist, and clear, dusty or breezy weather make a ride easier. `isEased` decides, and `state.eased` stays on for the whole ride once it was true at any moment. The result carries `eased`. Such a ride keeps its coins and stars and has a best time of its own (`ponmudi_v2_eased_<vehicle>`), but never touches the leaderboard, the best time, the ghost, a friend's challenge or the daily challenge. A new option that makes driving easier belongs in `isEased`. In a live race everybody gets the same amount of traffic (`RACE_TRAFFIC`) and the designed weather and mist, whatever their settings or device: `state.even` is on for that ride.
