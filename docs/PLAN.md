# GroundhogDay: Plan

A non-commercial fan tribute to Spry Fox and Sparkypants' 2013 co-op factory game *Leap Day*, rethemed around groundhogs. Players lay paths; groundhogs follow them and carry goods to workshops; workshops turn inputs into more valuable goods; and up to 8 players build one shared network over several real days.

**Scope:** we follow the original's core rules and feel closely, but with our own name, characters, art and look. The recipe tree is original content, tuned to the statistics of the archived recipedia. The rules live in `docs/RULES.md`.

## Stack

| Layer | Choice | Why |
|---|---|---|
| App framework | TanStack Start (React, Vite, file routes, server functions) | Requested; full-stack TypeScript |
| Simulation | `packages/sim`: pure TypeScript, no DOM, deterministic | The same code runs on client, server and in tests |
| Rendering | PixiJS (WebGL) on an isometric tile grid, with React for the HUD | Handles hundreds of moving sprites; React stays out of the frame loop |
| Backend / sync | Convex (officially supports TanStack Start through `@convex-dev/react-query`) | Reactive queries, transactional mutations, scheduled jobs for day ticks, auth |
| Tests | Vitest for the simulation; Playwright smoke tests for the app | |
| Monorepo | pnpm workspaces: `apps/web`, `packages/sim`, `packages/content`, `convex/` | |

## Multiplayer model

The world is a deterministic tile simulation. Hundreds of groundhogs move every tick, but they change only because of a small number of player actions. **Sync the actions, not the state.**

- **Command log.** Each player action (place path, remove path, build, set recipe) is one Convex mutation. The mutation validates the action against the authoritative world and appends `{tick, playerId, cmd}` to a `commands` table.
- **Deterministic lockstep with a server clock.**
  - The server sets the world tick from a fixed epoch: wall-clock time divided by the length of one hop.
  - Every client runs the same simulation from the latest snapshot, then replays the commands in order.
  - The simulation uses integer math and stable iteration order, with no floats in game state.
  - Movement and crafting use no randomness. Any random content generation uses a seeded RNG.
- **Snapshots.** Snapshots follow activity: the first command after a snapshot schedules the next, at the first day boundary after it (plus a settling margin), and it keeps coming each day while commands do. A quiet world takes none, because its latest snapshot and a fast-forward give its state exactly, so it costs no server time. Each snapshot also fast-forwards ahead to predict when the last altar fills, so the lobby can show completion without simulating. The latest three snapshots are kept, and commands older than the oldest of them are pruned. Late joiners and reconnecting clients load the latest snapshot and then the commands since it.
- **Ordering.** Within a tick, commands are ordered by a seat priority that rotates each tick, then by each player's own sequence number. No counter is shared between players, so their commands never conflict on the server.
- **Lifetime.** A daily job deletes worlds with no commands or visits for a week, finished or not.
- **Desync detection.** Each snapshot stores a state hash. Clients follow only the hash, compare it with their own at that tick, and download the state itself on a mismatch or when they have fallen behind.
- **Optimistic UI.** A client shows its own placement immediately. If the server rejects it, the next query update rolls it back.
- **Presence** is who is online, and where players point. An open page tells the server that its player is here every 30 seconds, on the player's own row. The world's row, which every page follows, only changes when somebody comes or goes. Other players' cursors aren't shown.

### Conflict resolution

Players' actions can conflict, for example two players claiming the same region at once.

1. **World state comes in two kinds.**
   - *Structural state*: tiles, paths, buildings, territory and settings. Only player commands change it. Convex stores it in real tables, one document per map chunk (for example 16×16 tiles).
   - *Dynamic state*: groundhog positions, carried goods and workshop slots. It comes from running the simulation and lives in snapshots and on clients.
2. **Structural conflicts: the first commit wins.** A mutation reads the chunk documents it touches, validates the action and writes in the same transaction. Convex transactions are serializable with optimistic concurrency. When two players act on the same tiles, one commit lands; the other retries, sees the new state and is rejected. A building that covers several chunks updates all of them in one transaction, so it lands whole or not at all.
3. **Order comes from the server.** Each accepted command gets a sequence number from the server. Commands are ordered by that number, never by client timestamps, so ties within one tick break the same way on every client.
4. **Conditions that depend on dynamic state are judged when the command takes effect.** One example is not having enough of a good the simulation produces. The command is accepted into the log, and the simulation itself applies or rejects it at its scheduled tick by a deterministic rule. Every client reaches the same verdict. Being accepted into the log means the command will be judged, not that it succeeded.
5. **Input delay, with rollback as a fallback.** The server schedules each command a few ticks ahead, about 200–300 ms. A client that receives a command too late reloads its last snapshot (or a short in-memory history) and replays from there.
6. **Feedback and prevention.**
   - A player's own pending action shows at once as a "ghost", through a Convex optimistic update. If it is rejected, the ghost disappears and the player sees why.
   - Players can point at a place for the others, and talk (RULES §8).
   - While a player drags out a path or a claim, they hold a short lease on those tiles. Other players see the tiles as reserved, so most collisions never happen.

**As built (Phase 4 MVP).**
- The server checks the player's seat and that the command is well formed, assigns the tick (the server clock plus a 300 ms input delay, plus 1) and the sequence number (from the seats' rotating priority and the player's own counter), and stores the command.
- All validity checks, including conflicting claims on the same tiles, happen in the simulation when the command takes effect (point 4). The command with the lower sequence number wins, and every client computes the same verdict.
- The chunked structural tables in point 2 are therefore not built yet. They would only add earlier feedback and anti-griefing, and can be added if the load test or play shows a need.
- Tile leases are also not built yet.

**Performance to be measured later.** Several choices above are provisional until they can be benchmarked:
- chunk size, which trades contention against how much each transaction reads;
- input-delay length against how often rollback happens and what replay costs;
- lease length and lease write volume;
- rollback through snapshot reload against keeping an in-memory ring of recent states.

The Phase 4 load test covers all of these.

Bandwidth is about one small record per player action, regardless of how many creatures exist. If Convex's per-mutation latency or cost turns out to be a problem, a Cloudflare Durable Object or PartyKit room can replace it without touching the simulation. Phase 4 includes a spike to measure this.

### Offline progress (to be designed)

Worlds keep running while nobody is connected. Income is the reconciled day (`docs/RULES.md` §2): what a whole day earns with the current layout, a pure function of that layout, paid out every few seconds. With no commands arriving offline, catch-up is the elapsed time × that rate. No simulation is needed beyond computing one day. The full design, including scheduled wake-ups at day boundaries and the "while you were away" view, is still to be written.

## Inputs
`inspiration/` is third-party material, so it is git-ignored and kept only locally.

- `inspiration/recipedia/recipedia-compressed.js`: a Wayback Machine capture of the fan recipedia, the newest content version we have.
  - It holds 145 goods: 4 common materials, 9 gem types, and 131 crafted goods with recipe variants by level.
  - It is untrusted archived JS: parse it, never execute it.
- `inspiration/wiki-pages/`: dumps of the relevant leap-day.fandom.com pages, plus a full current-pages XML export (`.7z`, not yet reviewed), all CC BY-SA. They mix several game versions, mostly early ones; where they conflict, the recipedia wins. We use them for feel and core concepts, not precise recreation. Any wiki text quoted into the repo or the game falls under ShareAlike.
- Digested into `docs/RULES.md` (draft spec, with sources tagged) and `docs/research/recipedia-analysis.md`. The scripts are in `tools/research/`.

## Status
- Done:
  - **Phase 0 draft:** the research and `docs/RULES.md`.
  - **Phase 1 core:**
    - `packages/content`: schemas, validator and a small original starter set.
    - `packages/sim`: walkers, path timing, harvesting, set-recipe workshops, the day cycle, reconciled-day income paid out continuously, commands, snapshots, hashes, and `fastForward` for unchanged layouts.
  - **Phase 2 first playable:** `apps/web` (TanStack Start + Pixi).
    - `/practice` is a private world with pause and fast-forward.
    - It has build tools, hopping groundhogs, a HUD, a workshop inspector and the Burrowpedia.
  - **Phase 4 MVP:** Convex on a local deployment, with no account needed at first (seats now belong to Discord accounts). Covers worlds, seats, the ordered command log, scheduled authoritative snapshots, and the lobby at `/`.
    - The world is a torus (RULES §4). The renderer draws each layer once and shows it as copies shifted by whole map periods, so the plane repeats seamlessly.
    - `NetGame` (`/w/$worldId`) replays the log on the server clock, with checkpoints, rollback for late commands, and resync when a snapshot hash differs.
  - **Art:** the look of RULES §10, with drawings for everything in the game and most of what is planned ([ART.md](ART.md)).
  - **Trains and cranes** (RULES §3 and §5), in worlds started since: trains, jump trains and fast trains on rails, and cranes that pass goods between walkers, straight across or round a corner. The bottom bar has a drawer for each kind of thing.
  - **The full goods tree** ([GOODS.md](GOODS.md)), in worlds started since: 130 recipes up to 11 steps deep, altars that want them, worlds for up to eight players, and a Burrowpedia to find and choose recipes in.
  - **Maps with regions** ([RULES §4](RULES.md#4-map-and-territory)): places where one resource is common, open ground to build on, and always enough for the altars.
  - **Altars that can be filled** ([GOODS.md](GOODS.md#altars)), in worlds started since, and `packages/layouts`: a tool that runs a layout without a browser, and layouts that win.
- Tests:
  - `packages/sim` and `packages/content`: unit tests, including wrap-around movement, crafting, placement and determinism.
  - `apps/web/test/convex`: the Convex functions, run by `convex-test` with the real Convex Auth component.
  - `pnpm smoke`: practice in Edge.
  - `pnpm smoke:guide`: the guided start in Edge, followed step by step.
  - `pnpm load`: eight players in a world with 520 groundhogs on the local backend, and what that asks of it. A command costs about 8 function calls and 6 KB read from the database with eight pages open.
  - `pnpm smoke:touch`: the map by touch in Edge.
  - `pnpm smoke:trains`: a railway and a crane in Edge.
  - `pnpm smoke:mp`: two browsers share a world, agree on state hashes, and match the server's snapshot after a reload.
- Next: the [road to v1.0](#road-to-v10).
- Waiting on decisions: the open questions in `docs/RULES.md` §9.
- **Dev setup:**
  - Node is pinned per-project through `devEngines`, so nothing is installed globally. Run everything through `pnpm`.
  - `pnpm dev` starts the local Convex backend and Vite together at http://localhost:3000. `pnpm test`, `pnpm typecheck`, `pnpm smoke`, `pnpm smoke:guide`, `pnpm smoke:touch`, `pnpm smoke:trains` and `pnpm smoke:mp` (with `pnpm dev` running) do what they say.

## Road to v1.0

**Goal:** a group of friends can learn the game, build together and really finish a world.

**Decided:** no shrines or totems in v1.0. Playing in a shared world will need a Discord sign-in; practice stays open to all.

Each step is its own pull request, or a few, in this order:

1. **Prove the goals can be met.** Done: see [Winnable, and how we know](GOODS.md#winnable-and-how-we-know).
   - A tool that runs a layout without a browser and reports its goods, bottlenecks, cost and finish time.
   - Winning layouts for 1, 2, 4 and 8 players on real maps, kept as tests.
   - How fast money comes in, including overnight, against what a winning layout costs.
   - Altars and prices tuned from that, in a new content set. Extremely hard is fine; impossible is not.
2. **Seats that belong to people.** Done, as described in [RULES §8](RULES.md#8-multiplayer-shape):
   - Seats tied to the Discord account, so that they work on any device, with the Discord name. Players who have a seat in their browser can claim it when they sign in.
   - Leaving a seat, and taking over one that was left or unused for 3 days, with its land, buildings and gem. Many worlds can't be finished without every player's gem.
   - Opening a link only watches; a button takes a seat. Full and finished worlds can be watched too.
   - Guest play stays on test deployments (`ANONYMOUS_WORLDS`): previews can't use Discord, and the browser tests need it.
3. **See and talk to each other.** Done, as described in [RULES §8](RULES.md#8-multiplayer-shape): names and colours on burrows, a list of players with their gems and who is online, the owner of any building, pings on the map, and a short chat with limits.
4. **Teach it and end it.** Done:
   - A short guided start in practice. The first visit to practice plays on a map of its own (`apps/web/src/game/guide.ts`), where the steps are marked on the ground.
   - A results screen with the days taken and each player's share, and a "while you were away" summary ([RULES §8](RULES.md#8-multiplayer-shape)).
5. **Prove it holds up.**
   - A load test with 8 players and 500+ groundhogs. Done: `pnpm load` (`apps/web/test/load/`). With everybody building nonstop, every page stays the same as the others and the server.
   - The browser tests in CI. Done: the `browser` job, against a backend of its own.
   - A trial with real players on dev.
6. **Polish and release.** Then the tag `v1.0.0`.
   - Touch. Done: one finger pans, taps, and draws with the road and demolish tools; two pan and zoom (`apps/web/src/game/touch.ts`).
   - Sound with a mute button. Done: made in the browser from a few notes (`apps/web/src/game/sound.ts`).
   - A licence.

**Done when** every layout of step 1 wins in the tests, and a real group has finished a world of four or more without help.

**After v1.0:** shrines, totems, building unlocks, the other planned buildings, level crossings, recipe levels and freeform workshops. The chunked tables and tile leases under [Conflict resolution](#conflict-resolution) come only if the load test shows a need.

## Phases

The original plan, by phase. What is left of it is in the road to v1.0.

### Phase 0: Research and rules spec
- A draft is done (`docs/RULES.md`).
- Remaining: settle the open questions in §9 and choose a retheme name for each concept.
- Exit: a rules spec precise enough to write tests against.

### Phase 1: Simulation core (`packages/sim`)
- Grid, paths, walker movement, resource nodes, workshops in set-recipe mode, command application, snapshot serialization, state hash.
- **Time:** the tick is one hop, and a day is 148 hops. Stone path takes 1 hop per tile and wood path 2, plus 1 extra hop when switching path type. Each hop runs in a fixed order:
  1. walkers move, then drop off and pick up goods;
  2. workshops consume complete inputs;
  3. products appear for the next hop.
- Content is data-driven: Zod schemas for materials, goods, recipes, altars and buildings, plus a validator for cycles, unreachable goods and the value rule.
- Golden tests:
  - the same commands always produce the same hash;
  - replay from a snapshot matches a full run;
  - a day with no commands repeats exactly.
- Structural and dynamic state stay separate in the data model (see Conflict resolution).
- The simulation can reject a command at the tick it takes effect, deterministically and with a reason code.
- Replay is cheap enough to support rollback.

### Phase 2: Single-player client
- TanStack Start app with a Pixi isometric renderer, camera pan and zoom, build tools, and the local simulation loop.
- Placeholder art in a consistent groundhog theme.

### Phase 3: Content
- Original recipe tree in `packages/content`, tuned to the recipedia statistics:
  - 4 common materials, plus one gem per player from a pool of 8;
  - recipes with 1–5 inputs, chaining up to about 11 steps deep;
  - one fixed form per recipe (no recipe levels; RULES §6), with gem goods worth more than gem-free goods of the same depth;
  - altar wants tuned so a world takes the intended time.
- An in-game recipe browser (the "Burrowpedia") generated from the same data.
- Balancing tools: a headless simulation runner that reports throughput.
- Deferred: freeform workshops, which need their own prefix-free recipe tree (`docs/RULES.md` §5).
- Option for a later version: recipe levels and golden goods (`docs/RULES.md` §6).

### Phase 4: Multiplayer on Convex
- Schema: `worlds`, `players`, `commands`, `snapshots`, `presence`.
- Validating mutations, the snapshot scheduler, the client resync path and desync detection.
- Chunked structural tables, first-commit-wins validation, server-assigned sequence numbers, input delay and client rollback.
- Optimistic "ghosts" with rejection reasons, and presence with tile leases.
- Load spike: 8 clients and 500+ groundhogs; measure latency and cost. Include deliberate conflict scenarios and the open performance questions under Conflict resolution.

### Phase 5: Worlds and progression
- Multi-day world lifecycle (create, join, 4-day run, end-of-world results), lobbies and invites, auth.
- Goals: boss altars, shrines and totems (`docs/RULES.md` §7).
- Final art pass, audio, onboarding and tutorial.
