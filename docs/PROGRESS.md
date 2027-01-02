# Saved progress, coins and unlocks

`src/core/progress.js` keeps everything a player earns. Every system reaches it as `ctx.progress`. It works offline and has no DOM code, so the node tests use it too.

```js
const { progress, bus } = ctx;

progress.earn({ coins: 50, xp: 50, why: 'delivery' });   // emits 'earn', and 'levelup' on a new level
progress.coins; progress.xp; progress.level;             // level = { level, name, mal, from, to, part }
progress.spend(200);                                     // false, and nothing taken, if there are too few coins

progress.buy('frame:kathakali', 300);                    // pay and own; or unlock(id) to give it for free
progress.owns('frame:kathakali');                        // ids are 'kind:name'
progress.fit('paint:ksrtc', 'sunset');                   // one choice per slot
progress.fitted('paint:ksrtc', 'original');              // second value is the default

progress.count('deliveries');                            // counters only go up
progress.atLeast('longestEndless', 4200);                // keeps the highest value

progress.define([{ id: 'eggs', name: 'Not one broken', line: 'Deliver eggs without damage', stat: 'eggsSafe', goal: 1, coins: 200 }]);
progress.achieve('someId');                              // for achievements without a counter

const mine = progress.box('album', { seen: {} });        // a private drawer for one system
mine.data.seen.tiger = 3; mine.save();
```

## Rules
- **Pay only for real driving.** Check `state.mode === 'ride'`. The menu film and the demo emit the same events.
- **Define achievements once**, when your system is created. They appear in the Goals board by themselves.
- **Don't add a saved key of your own.** Use a `box`, so sync carries it.
- Best times stay in `ponmudi_v2_best_<vehicle>` and the wildlife log in `ponmudi_v2_wild`. Never rename or clear them.

## End of a ride
`main.js` emits `result` with `state.result` just before the finish board opens:
`{ vehicle, mode, time, best, isBest, hits, overtakes, wild, topSpeed, stars }`.
`mode` is `state.rideMode`, which is `'climb'` for the normal ride. Other modes set their own name, so climb rewards, stars and best times are only given for a climb.

## Events
`earn {coins, xp, why}` · `levelup {level, name}` · `unlock {id}` · `fit {slot, value}` · `achievement {id, name, line, coins}` · `progress {what}` (something changed: redraw) · `result`

## Sync
`progress.export()` gives plain JSON and `progress.import(other)` joins another copy into this one. Importing the same copy twice changes nothing. Each device counts its own coins, so coins earned on two offline devices add up and nothing is paid twice. Boxes and fitted items take the newer copy.

## Rewards
`src/rewards/` turns driving into coins and is reached as `ctx.rewards`. `catalog.js` holds what the garage sells, `achievements.js` the achievements, `calendar.js` the daily challenge, weekly missions, festivals, monsoon and weekend vehicle (all worked out from the date, in Kerala time), `decor.js` the festival garlands, and `tokens.js` the things to collect on the road.
- `rewards.canDrive(id)` is true for free, bought and weekend vehicles. `cmd:start` refuses any other and emits `locked`.
- `state.upgrades(kind)` gives the upgrade levels the physics uses. `result.upgraded` is their sum, so a leaderboard can tell a tuned vehicle from a standard one.
- After the rewards have run, `result.coins` and `result.earned` (`[name, coins]` lines) say what the ride paid.
- It also pays for `collect`, `viewpoint`, `rare` and `photo:taken`. Do not pay for those again.
- On localhost, `?date=2027-07-10` shows the game on another day.
- A daily challenge names its own way to play (`mode`, `option`, `vehicle`), what it measures (`key`) and the `goal`.
- `rewards.season` is the festival, `'monsoon'` or null. It is looked at again on every visit to the menu, and a change emits `season {id}`.
- While a season is on, twelve things wait along every ride. Driving through one emits `token {season, n, total, one, many}`, which pays 10 coins and counts in `tok:<season>`. What they win is in `SEASONS` in `catalog.js`. To add a season, add it there, a shape in `tokens.js` and a garland in `decor.js`.
- `LEVEL_PRIZES` in `catalog.js` says what each level wins.
- In the garage, `tryOn(slot, id)` from `vehicles/style.js` shows a thing without saving it. Only the Buy button pays.
- The Details page sells `finish`, `stripes`, `rims`, `tint`, `lamps` and `glow`, each fitted per vehicle as `<type>:<kind>`. `dirt:<kind>` is free: 0 to 1, or null for the dirt the road gives. `looksFor(kind)` says what a vehicle can have.
- An eased ride (see Scenery options in ARCHITECTURE.md) pays coins and stars as usual, but never the daily challenge or the best-time bonus.
- One missed day a week does not break the gift streak.
