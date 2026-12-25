import { checkContent } from '@groundhog/content';
import { createWorld, step, type World } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { layOut, modelRailway, plannedContent, type Legend } from '../src/game/demo.ts';
import { traceRoutes } from '../src/game/routes.ts';
import { buildScene, comingUp, Walkers, type Placed } from '../src/game/scene.ts';

const HOP = 600;
const FRAMES = 24;
const legend: Legend = { T: ['rail_tub', 2], E: ['rail_engine', 2] };

function world(rows: string[]): World {
  const w = createWorld({ content: checkContent(plannedContent), width: 24, height: 24, seed: 1, players: [{ x: 18, y: 18 }], generateNodes: false });
  w.owner.fill(0);
  w.players[0]!.money = 1e9;
  layOut(w, 0, 4, 4, rows, legend);
  return w;
}

/** Everything that moves, frame by frame, over so many hops of the game. */
function* film(w: World, hops: number): Generator<Placed[]> {
  const walkers = new Walkers();
  const { ways } = traceRoutes(w);
  for (let i = 0; i < hops; i++) {
    step(w);
    for (let f = 1; f <= FRAMES; f++) yield walkers.place(w, ways, { now: i * HOP + (f / FRAMES) * HOP, lastHopAt: i * HOP, hopMs: HOP, paused: false }).standing;
  }
}
const of = (kind: string, parts: Placed[]) => parts.filter((p) => p.art.name.startsWith(`${kind} `));

describe('groundhogs and carts', () => {
  // Round bends, over a crossing, and through a junction.
  const course = (door: string, path: string) => [`.${door}..`, 'ddddd', 'd...d', 'd.ddd', 'ddd..'].map((row) => row.replaceAll('d', path));

  it.each([
    ['a groundhog', 'hog', course('v', 'd')],
    ['a tub', 'cart', course('T', 'r')],
    ['an engine', 'cart', course('E', 'r')],
  ])('%s moves on without a jump', (_, kind, rows) => {
    let last: Placed | undefined;
    let far = 0;
    for (const parts of film(world(rows), 60)) {
      const [here, ...more] = of(kind, parts);
      expect(more).toEqual([]);
      // A tile is 36 px across, so an even speed is 1.5 px a frame; groundhogs also bounce.
      if (here && last) expect(Math.hypot(here.x - last.x, here.y - last.y)).toBeLessThan(kind === 'hog' ? 3.4 : 2.7);
      if (here && last) far += Math.hypot(here.x - last.x, here.y - last.y);
      last = here;
    }
    expect(far).toBeGreaterThan(1000);
  });

  it('puzzles over a road that ends, and never while there is a way on', () => {
    const lost = [...film(world(['>dd']), 6)].at(-1)!;
    expect(lost.map((p) => p.art.name)).toContain('puzzled');
    for (const parts of film(world(course('v', 'd')), 40)) expect(parts.map((p) => p.art.name)).not.toContain('puzzled');
  });

  it('puts whoever lives by the rails in a cart, and everybody else on foot', () => {
    const w = modelRailway();
    const homes = buildScene(w, false).standing;
    expect(of('station', homes)).toHaveLength(4);
    const parts = [...film(w, 20)].at(-1)!;
    expect(of('cart', parts)).toHaveLength(4);
    expect(of('hog', parts)).toHaveLength(w.walkers.length - 4);
  });

  it('never have to wait for a picture to be painted, or at least not for one much like it', () => {
    const w = modelRailway();
    const painted = new Set([...comingUp(w, false)].map((art) => art.name));
    const missing = (parts: Placed[]) => parts.map((p) => p.art).filter((art) => !painted.has(art.name) && !painted.has(art.like ?? '')).map((art) => art.name);
    for (const parts of film(w, 120)) expect(missing(parts)).toEqual([]);
    // When the world is complete, everybody with empty paws is glad at once.
    const morning = modelRailway();
    const early = [...film(morning, 3)].at(-1)!.map((p) => p.art.name);
    morning.completedAt = morning.tick;
    const glad = [...film(morning, 1)].at(-1)!;
    expect(of('hog', glad).filter((p) => !early.includes(p.art.name) && !painted.has(p.art.name)).length).toBeGreaterThan(3);
    expect(missing(glad)).toEqual([]);
  });
});
