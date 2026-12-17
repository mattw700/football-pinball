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

- `src/layout.js`: every table dimension, in metres, in table space (x right, y up, z toward the player)
- `src/physics.js`: Rapier world built from the layout: kinematic flippers and plunger, bumper and slingshot kicks, drain sensor
- `src/render.js`: Three.js scene built from the same layout
- `src/main.js`: input, scoring and the main loop

## Status

- Step 1, stack setup: done
- Step 2, physics prototype: playable table with flippers, plunger, slingshots, Block/Tackle/Sack pop bumpers, field goal targets, drain and 3-ball games
