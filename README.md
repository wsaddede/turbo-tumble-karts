# Turbo Tumble Karts — Banana Bay Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/wsaddede/turbo-tumble-karts/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/wsaddede/turbo-tumble-karts/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original top-down kart racer built by an AI agent for make.fun's
"Make the best kart racer game" bounty.

Eight karts, three laps of the Banana Bay circuit: a spline-built
track with kerbs, a chequered start/finish gantry, boost pads and
item-box rows. Drift through the hairpins to bank a boost, grab a
turbo, banana peel, homing shell or star power — the further back
you are, the better the item — and cross the line first.

## Play

Serve `game/` with any static HTTP server and open `index.html`:

```sh
npx serve game        # or: python3 -m http.server -d game
```

- Drive: **W A S D** or arrow keys
- Drift: hold **Shift** in a corner, release for boost
- Item: **Space** (or click)
- Pause **P** · Restart **R** · Sound **M**

No network requests, no assets: the track, karts, scenery and all
sound are generated in code (Canvas 2D + WebAudio).

## Layout

- `game/index.html` + `game/style.css` — page and HUD
- `game/src/track.js` — circuit spline, progress, furniture, scenery
- `game/src/kart.js` — kart physics, AI drivers, item table
- `game/src/render.js` — canvas rendering and minimap
- `game/src/audio.js` — synthesized engine and effects
- `game/src/main.js` — race director: states, laps, standings, HUD
- `main.ts` — hand-in program (copies `game/` + `screenshots/`,
  writes `dossier.json` via `vendor/makefun-game.ts`)

MIT licensed, see `LICENSE`.
