[![competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/competitions/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vansouthrace/best-racing-game/rank.svg)](https://make.fun/competitions/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vansouthrace/best-racing-game/reward.svg)](https://make.fun/competitions/best-racing-game-20261202-2000)

# Ember Circuit — Sunset Grand Prix

A top-down racing game built for the [make.fun "Make the best racing game" bounty](https://make.fun/competitions/best-racing-game-20261202-2000). Three laps, four cars, one chequered flag — at sunset, on a track you can read at a glance.

## The game

Pick a car, pick a track, and race three laps against three rivals who brake for corners, fight for the line, and stay close all race thanks to a gentle rubber band. Corners reward braking early: carry too much speed in and you slide wide onto the grass, where the car bogs down and kicks up dust. Drift it right and you leave skid marks and tyre smoke behind you.

- **3 cars, 3 feels** — Comet GT (balanced), Ember S (grips, launches hardest), Dune Runner (fastest on the straight, slides everywhere).
- **2 tracks** — Ember Ring (fast sweepers, one hard hairpin) and Harbor Loop (tight and twisty).
- **A real race** — grid start under countdown lights, lap counter, live position, race timer, best lap (saved between visits), and a results table when the last car crosses the line. Laps only count after passing every gate in order, so cutting the infield never pays.
- **Feel and polish** — a camera that pulls back at speed, speed lines in the frame, drift smoke and skid marks, sparks off the barrier, a minimap, and a synthesized engine hum that follows your speed (WebAudio, no files).
- **No network, no build step** — plain static files under `game/`, every asset a file in the repo. Open `game/index.html` in desktop Chrome and play.

## How to play

| Input | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space / Enter | Start, confirm |
| P / Esc | Pause |
| R | Restart the race |
| T | Switch track (title screen) |
| 1 / 2 / 3 | Pick a car (title screen) |
| M | Mute |

Mouse works too: click a car card, a track card, or START on the title screen.

## How it is built

Zero dependencies, plain ES modules on a canvas. The source is split by job, one file per concern:

- `game/src/track.js` — the Catmull-Rom centreline, lap progress, gates
- `game/src/car.js` — car physics: grip, drift, grass, barrier
- `game/src/ai.js` — rival drivers and the screenshot autopilot
- `game/src/race.js` — countdown, laps, positions, timing
- `game/src/render.js` — track, cars, HUD, minimap, screens
- `game/src/particles.js` — skid marks, smoke, dust, sparks
- `game/src/audio.js` — synthesized engine and skid sounds
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/main.js` — boot and the fixed-step loop
- `game/src/config.js` — tuning, cars, tracks, palette
- `game/src/random.js` — seeded random for reproducible runs

`main.ts` at the repo root hands the game in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`. Run it with `MAKEFUN_OUTPUT_DIR=out node main.ts`, and serve the game locally with `node serve.ts` (http://localhost:8080).

Screenshots in `screenshots/` are real renders of the game's own code in headless Chromium (`?shot=start|race|corner|finish&seed=7`).

## License

MIT — see [LICENSE](LICENSE).
