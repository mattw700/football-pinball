# Football Pinball

A browser 3D pinball game with an original football theme.

- Graphics: [Three.js](https://threejs.org)
- Physics: [Rapier](https://rapier.rs) (`@dimforge/rapier3d-compat`)
- Dev server and build: [Vite](https://vite.dev)

## Run locally

```sh
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

## Build

```sh
npm run build    # outputs to dist/
npm run preview  # serves the built site
```

Pushes to `main` deploy to GitHub Pages through `.github/workflows/pages.yml`.

## Controls

- Flippers: Left/Right Shift, Z and /, or the arrow keys
- Plunger: hold Space (or Down) to pull back, release to launch
- N: new game
- Touch: tap the left or right side to flip, the middle to launch

## Physics tests

```sh
npm test
```

Runs headless Rapier checks (plunger launch, flipper shot, drain, bumper kick, and a 60 second random game where the ball must never escape).

## Layout

- `src/layout.js`: every table dimension, in metres, in table space (x right, y up, z toward the player), plus the insert lamp list
- `src/physics.js`: Rapier world built from the layout: kinematic flippers and plunger, bumper and slingshot kicks, ramp, helmet, saucer, rollovers, drain sensor
- `src/render.js`: Three.js scene built from the same layout, with bloom, backbox, marquee bulbs and the LED scoreboard
- `src/lamps.js`: the light show (steady states, flashes, waves, strobes, attract chase)
- `src/art.js`: all textures are drawn on canvases at load time (playfield, backglass, cabinet art, scoreboard), so there are no image files
- `src/main.js`: input, scoring and the main loop

## Status

- Step 1, stack setup: done
- Step 2, physics prototype: done
- Step 3, table and visuals: done. Seven pop bumpers (Block, Tackle, Sack, Blitz, Snap, Punt, Hike), stadium ramp, helmet, 4th-down saucer, rollover lanes, field goal targets with goalposts, flasher domes, about 40 insert lamps, backglass with LED scoreboard, chasing marquee bulbs and bloom
- Step 4, sounds and full rules: next

All names and art are original. There is no NFL or real team IP.
