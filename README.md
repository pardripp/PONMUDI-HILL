<div align="center">

# Ponmudi: 22 Hairpins
### പൊന്മുടി

Drive a bus, a bike or a 4x4 up a hill road in Kerala, from the palm groves to the clouds.

**[Play in your browser](https://pardripp.github.io/PONMUDI-HILL/)** · laptop or phone, nothing to install

**[Download for Windows](https://github.com/pardripp/PONMUDI-HILL/releases/latest/download/Ponmudi-Setup.exe)** · 128 MB · Windows 10 or 11 · free · works offline

**[Download for Android](https://github.com/pardripp/PONMUDI-HILL/releases/latest/download/Ponmudi.apk)** · 25 MB · Android 7 or newer · free · works offline

<img src="docs/media/drive.gif" width="720" alt="The Kaadan 4x4 driving into a hairpin near the top of the hill">

</div>

## The game
Ponmudi is a real hill station near Thiruvananthapuram, known for the 22 hairpin bends on the way up. This game is a 6.9 km version of that climb. You start in a village on the highway and pass through rainforest, tea estates, mist and open grassland before you reach the top.

- **Eleven vehicles that handle differently:** a heavy bus, a 350 cc single, a light commuter bike and an open-top 4x4 to start with, and seven more to buy with coins, from a scooter to a painted lorry
- **Seven ways to play:** the climb against your own ghost, bus driver, delivering eggs, tea, milk and jasmine, downhill with hot brakes, endless traffic, a foggy night drive with lamps to light, and twelve stories from the people of the hill
- **A garage:** paint, finishes, stripes, wheels, tinted glass, lamps, painted side panels, clothes, helmets and upgrades
- **Your own weather:** pick the light, weather, mist, traffic and house colours in Settings
- **Something new every day:** a daily challenge and gift, weekly missions, more than 40 achievements, 20 driver levels, things to collect on the road at Onam, Vishu, Christmas, Kerala Piravi and Republic Day, and paper boats in the monsoon rain
- **Kerala traffic:** autos, lorries, jeeps, buses and tractors that queue, overtake and use their horns
- **Wildlife that owns the road:** elephants, tiger, gaur, spotted deer, boar, Nilgiri tahr, peacocks and cows walk out, stop the traffic and get saved in your album. About one group in fourteen is a rare one, such as a lone tusker
- **Photo mode:** stop the world, move the camera, and share the picture in a kasavu, mural, pookalam or lorry-art frame. Fourteen photo tasks pay coins
- **Things to find:** 22 brass bowls of red manjadi seeds and 10 viewpoints hidden along the road, and a golden bowl in a new place every day
- **Replays:** watch a ride again with film cameras slow it down, take photos in it and share a 12-second clip
- **People with some life in them:** they chat, look at you as you pass and wave when you sound the horn
- **Friends:** sign in with Google if you like, to keep your progress on every device, climb the leaderboards, race up to three friends live and score for your club. Send anyone a link to beat your time, no account needed
- **Boost and handbrake:** boost past slow lorries, and swing the tail round in a hairpin

| | |
|---|---|
| ![Main menu with the four vehicles](docs/media/menu.jpg) | ![Driving the bus through the village](docs/media/village.jpg) |
| ![Elephants crossing the forest road](docs/media/elephants.jpg) | ![Inside the bus cab](docs/media/cab.jpg) |
| ![Two men talking beside the road as the bus passes](docs/media/people.jpg) | ![The 4x4 above the clouds near hairpin 21](docs/media/kaadan.jpg) |

## Install
1. Download [Ponmudi-Setup.exe](https://github.com/pardripp/PONMUDI-HILL/releases/latest/download/Ponmudi-Setup.exe) and run it.
2. Windows may say "Windows protected your PC", because the installer isn't signed. Click **More info**, then **Run anyway**.
3. Open **Ponmudi** from the desktop.

The game picks graphics to suit your PC. If it still feels slow, choose **Low** or **Medium** in Settings.

## Controls
| Key | What it does |
|---|---|
| **W A S D** or arrows | Go, brake and steer. Hold brake after stopping to reverse |
| **Shift** or **E** | Boost. It refills by itself, faster after an overtake or a near miss |
| **Space** | Handbrake |
| **H** | Horn. Never at elephants |
| **C** | Camera: chase, far or driver's seat |
| **F** | Photo mode |
| **T** / **R** | Back on the road / reverse gear |
| **Esc** / **M** / **F11** | Pause / sound / full screen |

A gamepad works too: stick, triggers, and the right bumper to boost.

## On a phone
There are two ways to play on a phone: the Android app, or the [browser version](https://pardripp.github.io/PONMUDI-HILL/), which also works on iPhones. Both have thumb controls, full-screen landscape and graphics made for phones.

### Android app
1. On the phone, download [Ponmudi.apk](https://github.com/pardripp/PONMUDI-HILL/releases/latest/download/Ponmudi.apk) and open it.
2. Android asks whether your browser or Files app may install unknown apps. Allow it for this once, then tap **Install**. Play Protect may say it doesn't know the app, because it isn't from the Play Store: tap **Install anyway**.
3. Open **Ponmudi** from your apps. It needs no internet after that.

To update, install the new `Ponmudi.apk` over the old one. Your settings, album and photos stay.

### Graphics on a phone
The game picks a level for your phone. **Medium** and up add bloom, filmic colour and smoother edges, **High** adds sharper shadows, full-size textures and a longer view, and **Ultra** draws people and animals near you in full detail, as on a PC. If it stutters, choose a lower level in Settings.

| | |
|---|---|
| ![The 4x4 in the tea estates with the thumb wheel on the left](docs/media/phone.jpg) | ![The Thumpan near the summit with arrows and the sides swapped](docs/media/phone-swapped.jpg) |

- **Steer** by sliding your left thumb, with two arrows, or by tilting the phone. Choose in Settings.
- **Go, Brake, Boost, Horn and Handbrake** sit under your right thumb. **Swap sides** in Settings puts them under the left. Slide up from Go to boost, or across to brake.
- **Keep it like an app:** tap Install in the menu on Android. On an iPhone, use Share, then Add to Home Screen. After the first visit it also works offline.

To build the Android app yourself, or the `.aab` bundle for Google Play, see the notes at the top of `android/build.mjs`. To try your own changes on a phone, run `play-on-phone.bat` and open the address it shows on the same Wi-Fi. Tilt, Install and offline play only work on the online version, because they need a secure `https` address.

## Run from the code
You need [Node.js](https://nodejs.org) 20 or newer. There is nothing to install.

```bash
git clone https://github.com/pardripp/PONMUDI-HILL.git
cd PONMUDI-HILL
node server.mjs
```

Then open http://localhost:5200. On Windows you can double-click `play.bat` instead.

Run the tests with `npm test`. To build the Windows installer, see the notes at the top of `desktop/build.mjs`.

## How it's made
Three.js and plain JavaScript modules, with no game engine and no build step.

| Folder | What's in it |
|---|---|
| `src/core` | Road maths, terrain, settings |
| `src/world` | Road, barriers, sky, light, mist, water |
| `src/nature` | Forest, tea estates, villages, signs, roadside people |
| `src/rewards` | Coins, achievements, daily challenge, festivals and what the garage sells |
| `src/vehicles` | Vehicles, riders and animals, and how they move |
| `src/sim` | Physics, traffic, wildlife, collisions, cameras |
| `src/explore` | Photo mode, album, hidden bowls and viewpoints, replays |
| `src/ui` `src/audio` `src/fx` | Menus and display, sound, particles |
| `src/online` `online` | Sign-in, leaderboards, clubs, races, and the database behind them |
| `desktop` | The Windows program and its installer |
| `android` | The Android app |

- **Physics** runs at a fixed 120 steps a second, so the game handles the same at any frame rate.
- **The mountain** is grown around the road from the road's own curve and slope.
- **Animals** plant each foot on the ground as they walk, and their fur is drawn strand by strand.
- **Engines, horns and animal calls** are computed in code. There are no recordings.

[How the game works](docs/ARCHITECTURE.md) has the details.

## Credits
Made by **Parthip Binu** ([@pardripp](https://github.com/pardripp)).

Built with [Three.js](https://threejs.org) (MIT) and [Electron](https://www.electronjs.org) (MIT). The characters are based on [MakeHuman](http://www.makehumancommunity.org) data (CC0), and the tree skeletons were grown with [ez-tree](https://github.com/dgreenheck/ez-tree) (MIT). Fonts are Shrikhand and Anek Malayalam (OFL). Full lists are in the `CREDITS` files in [`assets`](assets).

You can play without an account. If you sign in, the [privacy policy](https://pardripp.github.io/PONMUDI-HILL/privacy.html) says what is stored and how to delete it.

This is a fan-made game. Its vehicles are made up, and it isn't connected to any bus operator, vehicle maker or tourism department.
