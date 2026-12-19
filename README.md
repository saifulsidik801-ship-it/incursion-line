# incursion-line

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/saifulsidik801-ship-it/incursion-line/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/saifulsidik801-ship-it/incursion-line/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**INCURSION LINE: 12 sorties, 36 evacuation rings, 3 incursion fronts, 18 refits, 24 feats — fly the last rescue line under two colliding planets over Port Saffron.**

Two planets are colliding over the harbour city of Port Saffron and the evening sky has turned the colour of a struck match. You are the rescue pilot on the last evacuation line: thread glowing evacuation rings through tilted gravity and falling stone, watch fuel and five separate airframe surfaces, answer gravity spikes with a divert-or-push decision, then put her down on a narrow harbour strip in a crosswind.

## What is in the game

- **12 sorties** across **3 incursion fronts** (The Tilt → The Rain of Stone → The Collision), each with its own cargo, tilt, debris density, wind and briefing — **36 evacuation rings** in total.
- **4 aircraft** with genuinely different speed / turn / hull / fuel: KESTREL-9 Rescue, ALBATROSS Heavy, SWIFT Dart, MULE-4 Workhorse.
- **18 refits** in the hangar (6 systems × 3 tiers: engine, wings, airframe, fuel, gyro, landing gear). Every refit changes the flight model; the gyro line literally argues with the planet's gravity lean.
- **24 feats** and an 8-rank pilot career (Ramp Hand → INCURSION LEGEND) with a persistent logbook, salvage economy and unlocks.
- **Real flight decisions**: throttle discipline, stall, crosswind drift, gravity-tilt roll disturbance, debris strikes that tear specific surfaces (left wing / right wing / engine / tail / hull), fuel burn, gear, brakes, sink-rate limits, divert-or-push spike calls.
- **Chase and cockpit views** (C), six live round gauges in the cockpit, altitude/speed tapes, compass strip, minimap, damage panel, objective and warning system.
- A dense living Port Saffron: lit towers with rooftop plant and beacons, harbour cranes, container ships, fuel tanks, smoking stacks, traffic, street lamps, the bay glittering under the planets.
- WebAudio engine, wind, warnings and ring chimes. No network, no assets, no build step.

## Controls

W/S pitch · A/D roll · Q/E rudder · SHIFT/CTRL throttle · mouse steer · C cockpit/chase · G gear · B brake · X divert / Z push through a gravity spike · P pause · R restart · M mute.

## Run it

```sh
node main.ts            # copies game/ + screenshots/ to /output (or $MAKEFUN_OUTPUT_DIR) and writes dossier.json
# play: serve the game folder with any static server, then open it in desktop Chrome
npx serve game          # or: python3 -m http.server -d game
```

`game/index.html` also opens directly from disk in desktop Chrome; it makes no network requests. Screenshot/demo mode: `game/index.html?shot=1` … `?shot=4` flies the real simulation on autopilot through the same input channels a human uses.

## Structure

- `game/js/data.js` — sorties, fronts, aircraft, refits, feats, ring courses
- `game/js/world.js` — Port Saffron: city, harbour, runway, ships, cranes
- `game/js/render.js` — software-3D projection renderer: colliding planets, dense city, rings, debris, aircraft, cockpit
- `game/js/hud.js` — tapes, compass, gauges, damage panel, minimap
- `game/js/audio.js` — WebAudio engine/wind/warnings
- `game/js/main.js` — flight model, menus, career, feats, debrief

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
