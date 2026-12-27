# GroundhogDay

A non-commercial fan tribute to Spry Fox and Sparkypants' 2013 co-op factory game *Leap Day*, rethemed around groundhogs.

- `docs/PLAN.md`: architecture and phases
- `docs/RULES.md`: draft rules spec
- `docs/ART.md`: every sprite, and how it is drawn
- `docs/research/`: analysis of archived source material
- `inspiration/`: archived reference material, kept locally and not published here
- `tools/research/`: analysis scripts
- `tools/smoke/`: browser smoke tests (Playwright driving Microsoft Edge)

## Running it

Everything runs through `pnpm`, which downloads the pinned Node version into the project.

```sh
pnpm install
pnpm dev          # local Convex backend + web app at http://localhost:3000
pnpm storybook    # every drawing, and a demo railway to paint on, at http://localhost:6006
pnpm test         # simulation, content, web and Convex function tests
pnpm typecheck
pnpm lint
pnpm layout packages/layouts/wins/4-seats.json  # what a layout makes, costs and lacks in a day
pnpm smoke        # practice-mode browser test (needs pnpm dev running)
pnpm load         # eight players in a big world, about a minute (needs pnpm dev running)
pnpm smoke:guide  # the guided start in a browser (needs pnpm dev running)
pnpm smoke:touch  # the map by touch in a browser (needs pnpm dev running)
pnpm smoke:trains # trains and cranes in a browser (needs pnpm dev running)
pnpm smoke:mp     # two-player browser test, about 3 minutes (needs pnpm dev running)
```

Convex runs locally with no account. Deployed environments (live, dev and PR previews on the
home cluster, backed by Convex cloud) are described in [docs/DEPLOY.md](docs/DEPLOY.md).
