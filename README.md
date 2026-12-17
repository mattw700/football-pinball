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

## Status

Step 1 (stack setup): a tilted table with rails and posts, and steel balls you can drop with a click or Space.
