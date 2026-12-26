import { checkContent } from '@groundhog/content';
import { applyCommand, createWorld, NONE, step, type World } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { layOut, modelRailway, plannedContent, type Legend } from '../src/game/demo.ts';
import { traceRoutes } from '../src/game/routes.ts';
import { buildScene, comingUp, Cranes, Walkers, type Placed } from '../src/game/scene.ts';

const HOP = 600;
const FRAMES = 24;
const legend: Legend = { T: ['depot', 2], E: ['depot_fast', 2] };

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

describe('groundhogs and trains', () => {
  // Round bends, over a crossing, and through a junction.
  const course = (door: string, path: string) => [`.${door}..`, 'ddddd', 'd...d', 'd.ddd', 'ddd..'].map((row) => row.replaceAll('d', path));

  it.each([
    // A tile is 36 px across and a hop 24 frames long, so an even speed is 1.5 px a frame for each tile; groundhogs also bounce.
    ['a groundhog', 'hog', course('v', 'd'), 3.4],
    ['a train', 'cart', course('T', 'r'), 2 * 2.7],
    ['a fast train', 'cart', course('E', 'r'), 4 * 2.7],
  ])('%s moves on without a jump', (_, kind, rows, most) => {
    let last: Placed | undefined;
    let far = 0;
    for (const parts of film(world(rows), 60)) {
      const [here, ...more] = of(kind, parts);
      expect(more).toEqual([]);
      if (here && last) expect(Math.hypot(here.x - last.x, here.y - last.y)).toBeLessThan(most);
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

  it('shows a train with what it carries at each tile, though it crosses several in a hop', () => {
    const w = world(['.....', '.rrrr']);
    w.tick = 1; // Dawn would empty the workshop.
    expect(applyCommand(w, { type: 'build', player: 0, building: 'depot_fast', x: 4, y: 5, rot: 1 }).ok).toBe(true);
    expect(applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 4, y: 3, rot: 0 }).ok).toBe(true);
    w.entities[w.nextEntityId - 1]!.output = w.content.goodIndex.get('mulch')!;
    // It gets mulch at the first of its four tiles, a quarter into the hop.
    const laden = [...film(w, 1)].map((parts) => of('good', parts).length);
    expect(laden).toEqual(Array.from({ length: FRAMES }, (_, i) => (i + 1 < FRAMES / 4 ? 0 : 1)));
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

describe('cranes', () => {
  it.each([
    ['crane', [6, 7, 0, 1, 2]],
    ['crane_right', [0, 1, 2]],
    ['crane_left', [4, 3, 2]],
  ] as const)('a %s swings its arm round with a good, and back without', (def, course) => {
    const w = world([]);
    expect(applyCommand(w, { type: 'build', player: 0, building: def, x: 5, y: 5, rot: 1 }).ok).toBe(true);
    const crane = w.entities[w.nextEntityId - 1]!;
    const painted = new Set([...comingUp(w, false)].map((art) => art.name));
    const cranes = new Cranes();
    const standing = buildScene(w, false).cranes;
    const at = (now: number, hop: number) => cranes.place(w, standing, { now, lastHopAt: hop * HOP, hopMs: HOP, paused: false });
    /** Where the arm points, each time that changes over a hop. */
    const swing = (hop: number, laden: number) => {
      const seen: number[] = [];
      for (let f = 0; f <= FRAMES; f++) {
        const parts = at((hop + f / FRAMES) * HOP, hop);
        expect(of('good', parts)).toHaveLength(laden);
        const [{ art }] = of('crane', parts) as [Placed];
        expect(painted).toContain(art.name);
        const heading = Number(art.name.split(' ').at(-1));
        if (heading !== seen.at(-1)) seen.push(heading);
      }
      return seen;
    };
    expect(swing(0, 0)).toEqual([course[0]]);
    crane.output = w.content.goodIndex.get('twig')!;
    expect(swing(1, 1)).toEqual(course);
    expect(swing(2, 1)).toEqual([course.at(-1)]);
    crane.output = NONE;
    expect(swing(3, 0)).toEqual([...course].reverse());
  });
});
