import { checkContent, railwayContent } from '@groundhog/content';
import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  builtAt,
  builtBy,
  createWorld,
  DX,
  DY,
  fastForward,
  fromSnapshot,
  NONE,
  placeNode,
  projectDay,
  stateHash,
  step,
  tileIndex,
  toSnapshot,
  type Dir,
  type World,
} from '../src/index.ts';
import { ring, row } from './helpers.ts';

const content = checkContent(railwayContent);
type Path = 'dirt' | 'flagstone' | 'rail';

/** A 40×40 world owned by one player, whose burrow is centred at (30, 30). The clock starts after dawn, unless asked. */
function world(tick = 1): World {
  const w = createWorld({ content, width: 40, height: 40, seed: 1, players: [{ x: 30, y: 30 }], generateNodes: false });
  w.owner.fill(0);
  w.players[0]!.money = 1e9;
  w.tick = tick;
  return w;
}
const lay = (w: World, path: Path, tiles: Array<[number, number]>) => {
  for (const [x, y] of tiles) w.path[tileIndex(w, x, y)] = w.content.pathIndex.get(path)! + 1;
};
const build = (w: World, building: string, x: number, y: number, rot: Dir) => {
  expect(applyCommand(w, { type: 'build', player: 0, building, x, y, rot })).toEqual({ ok: true });
  return w.entities[w.nextEntityId - 1]!;
};
const good = (w: World, id: string) => w.content.goodIndex.get(id)!;
/** How far east the walkers have come after each hop. */
const xs = (w: World, hops: number) => Array.from({ length: hops }, () => (step(w), w.walkers.map((k) => k.x)));

describe('trains (RULES §3)', () => {
  it('cross two tiles a hop, or four if they are fast, where a groundhog on flagstones crosses one', () => {
    const run = (door: string, path: Path) => {
      const w = world();
      lay(w, path, row(5, 1, 30));
      build(w, door, 0, 5, 1);
      return xs(w, 4).flat();
    };
    expect(run('home', 'flagstone')).toEqual([1, 2, 3, 4]);
    expect(run('depot', 'rail')).toEqual([2, 4, 6, 8]);
    expect(run('depot_jump', 'rail')).toEqual([2, 4, 6, 8]);
    expect(run('depot_fast', 'rail')).toEqual([4, 8, 12, 16]);
  });

  it('keep to rails, and groundhogs to roads', () => {
    const w = world();
    lay(w, 'rail', row(5, 1, 4));
    lay(w, 'flagstone', row(5, 5, 8));
    lay(w, 'rail', [[5, 6]]);
    build(w, 'depot', 0, 5, 1);
    build(w, 'home', 9, 5, 3);
    for (let i = 0; i < 9; i++) step(w);
    expect(w.walkers.map((k) => [k.x, k.y])).toEqual([[4, 5], [5, 5]]);
  });

  it('go straight, else right, else left, and note every tile they pass', () => {
    const w = world();
    lay(w, 'rail', [[1, 5], [2, 5], [2, 6], [3, 6], [4, 6], [5, 6]]);
    build(w, 'depot_fast', 0, 5, 1);
    step(w);
    const [k] = w.walkers;
    expect([k!.x, k!.y, k!.dir]).toEqual([3, 6, 1]);
    expect(w.trails!.get(k!.id)!.map((s) => [s.x, s.y, s.dir, s.leaves])).toEqual([[0, 5, 1, 0], [1, 5, 1, 0.25], [2, 5, 1, 0.5], [2, 6, 2, 0.75], [3, 6, 1, 1]]);
    // The line ends two tiles on.
    step(w);
    expect(w.trails!.get(k!.id)).toHaveLength(3);
    step(w);
    expect(w.trails!.size).toBe(0);
  });

  it('wait for each other, unless one of them jumps', () => {
    const meet = (west: string, east: string) => {
      const w = world();
      lay(w, 'rail', row(5, 1, 20));
      build(w, west, 0, 5, 1);
      build(w, east, 21, 5, 3);
      for (let i = 0; i < 20; i++) step(w);
      return w.walkers.map((k) => k.x);
    };
    const [a, b] = meet('depot', 'depot_fast');
    expect(b! - a!).toBe(1);
    expect(meet('depot', 'depot_jump')).toEqual([20, 1]);
    expect(meet('depot_jump', 'depot')).toEqual([20, 1]);
    expect(meet('depot_jump', 'depot_jump')).toEqual([20, 1]);
  });

  it('never share a tile without jumping, nor with one going the same way', () => {
    const w = world();
    lay(w, 'rail', ring(2, 2, 12, 8));
    lay(w, 'rail', ring(6, 4, 16, 12));
    for (const [x, door] of [[4, 'depot'], [7, 'depot_fast'], [9, 'depot_jump'], [11, 'depot_fast']] as const) build(w, door, x, 1, 2);
    for (const [x, door] of [[8, 'depot_jump'], [13, 'depot'], [15, 'depot_fast']] as const) build(w, door, x, 13, 0);
    for (let i = 0; i < 140; i++) {
      step(w);
      const tiles = new Map<string, typeof w.walkers>();
      for (const k of w.walkers) tiles.set(`${k.x},${k.y}`, [...(tiles.get(`${k.x},${k.y}`) ?? []), k]);
      for (const here of tiles.values()) {
        if (here.length < 2) continue;
        expect(here).toHaveLength(2);
        expect(here[0]!.dir).not.toBe(here[1]!.dir);
        expect(here.some((k) => w.entities[k.home]!.def === 'depot_jump')).toBe(true);
      }
    }
  });

  it('drop off and pick up after every tile, several times in a hop', () => {
    const w = world();
    lay(w, 'rail', row(5, 1, 20));
    build(w, 'depot_fast', 0, 5, 1);
    build(w, 'workshop_small', 0, 3, 0).output = good(w, 'mortar');
    build(w, 'workshop_small', 2, 3, 0).output = good(w, 'clover_tea');
    const shop = build(w, 'workshop_small', 3, 6, 0);
    applyCommand(w, { type: 'setRecipe', player: 0, id: shop.id, recipe: 'burrow_brick' });
    step(w);
    // Mortar from the first tile, left in the workshop at the third, where there is tea to take on.
    expect(w.trails!.get(w.walkers[0]!.id)!.map((s) => s.carry)).toEqual([NONE, good(w, 'mortar'), good(w, 'mortar'), good(w, 'clover_tea'), good(w, 'clover_tea')]);
    expect(shop.slots).toEqual([good(w, 'mortar'), NONE, NONE]);
  });

  it.each(['depot', 'depot_jump', 'depot_fast'])('harvest nothing, but take raw goods from cranes (%s)', (door) => {
    const w = world();
    lay(w, 'rail', row(5, 1, 20));
    build(w, door, 0, 5, 1);
    const nodes = [placeNode(w, 'shrub', 1, 4), placeNode(w, 'vein', 2, 4)];
    for (let i = 0; i < 2; i++) step(w);
    const [train] = w.walkers;
    expect(train!.x).toBeGreaterThanOrEqual(4);
    expect([train!.carry, ...nodes.map((n) => n.stock)]).toEqual([NONE, 3, 2]);
    // There is a rock on its right, which comes first, and a crane with a gem on its left.
    const rock = placeNode(w, 'rock', 12, 6);
    const crane = build(w, 'crane', 12, 4, 2);
    crane.output = good(w, 'quartz');
    for (let i = 0; i < 5; i++) step(w);
    expect([train!.carry, crane.output, rock.stock]).toEqual([good(w, 'quartz'), NONE, 3]);
  });

  it('are out in the reconciled day too, and repeat it exactly', () => {
    const w = world(0);
    // A groundhog brings clover, then twigs, to a workshop between its road and the rails round the burrow.
    lay(w, 'flagstone', ring(22, 28, 25, 32));
    build(w, 'home', 24, 30, 1);
    placeNode(w, 'clover_patch', 21, 30);
    placeNode(w, 'shrub', 24, 29);
    const shop = build(w, 'workshop_small', 26, 29, 0);
    applyCommand(w, { type: 'setRecipe', player: 0, id: shop.id, recipe: 'mulch' });
    lay(w, 'rail', ring(28, 28, 32, 32));
    build(w, 'depot_fast', 33, 30, 3);
    // The train passes by this one.
    placeNode(w, 'rock', 30, 27);
    expect(projectDay(w).sales[0]).toEqual({ [good(w, 'mulch')]: 3 });
    const copy = fromSnapshot(content, toSnapshot(w));
    for (let i = 0; i < 1000; i++) step(w);
    fastForward(copy, 1000);
    expect(stateHash(copy)).toBe(stateHash(w));
  });
});

describe('dropping off and picking up (RULES §3)', () => {
  it('a groundhog does both on the same tile, and only in that order', () => {
    const w = world();
    lay(w, 'flagstone', row(28, 27, 34));
    build(w, 'home', 26, 28, 1);
    const shrub = placeNode(w, 'shrub', 27, 27);
    const rock = placeNode(w, 'rock', 29, 27);
    step(w);
    const [k] = w.walkers;
    expect(k!.carry).toBe(good(w, 'twig'));
    step(w); // Nothing beside it.
    step(w); // The burrow on its right takes the twig, and the rock on its left has a pebble.
    expect(k!.carry).toBe(good(w, 'pebble'));
    expect([shrub.stock, rock.stock]).toEqual([2, 2]);
  });
});

describe('cranes (RULES §5)', () => {
  /** A crane at (5, 5) facing `rot`, with a road tile on each side of it. */
  function yard(def: string, rot: Dir) {
    const w = world();
    const crane = build(w, def, 5, 5, rot);
    lay(w, 'flagstone', [[5, 4], [6, 5], [5, 6], [4, 5]]);
    return { w, crane };
  }
  const SIDES = [[5, 4], [6, 5], [5, 6], [4, 5]] as const;
  /** Someone comes to each side of the crane in turn, past it. Returns the sides at which it `did` something. */
  function sides(w: World, carry: string | null) {
    return SIDES.flatMap(([x, y], side) => {
      const d = ((side + 1) & 3) as Dir;
      const k = { id: 900 + side, x: x - DX[d], y: y - DY[d], dir: d, cd: 0, carry: carry ? good(w, carry) : NONE, carryBy: carry ? 1 : 0, home: NONE };
      w.walkers = [k];
      step(w);
      expect([k.x, k.y]).toEqual([x, y]);
      return (k.carry === NONE) !== (carry === null) ? [side] : [];
    });
  }

  it.each([
    ['crane', 0, 2, 0],
    ['crane', 1, 3, 1],
    ['crane_right', 1, 0, 1],
    ['crane_right', 0, 3, 0],
    ['crane_left', 1, 2, 1],
    ['crane_left', 3, 0, 3],
  ] as const)('a %s facing %i takes from side %i and gives to side %i', (def, rot, from, to) => {
    const { w, crane } = yard(def, rot);
    expect(sides(w, 'twig')).toEqual([from]);
    expect([crane.slots, crane.output]).toEqual([[NONE], good(w, 'twig')]);
    // It has its hand full now.
    expect(sides(w, 'dew')).toEqual([]);
    expect(sides(w, null)).toEqual([to]);
    expect(crane.output).toBe(NONE);
  });

  it('takes a hop to swing round, and keeps track of who had a hand in the good', () => {
    const { w, crane } = yard('crane', 1);
    lay(w, 'flagstone', [[4, 4], [6, 4]]);
    const giver = { id: 900, x: 4, y: 4, dir: 2 as Dir, cd: 0, carry: good(w, 'twig'), carryBy: 6, home: NONE };
    const taker = { id: 901, x: 6, y: 4, dir: 2 as Dir, cd: 0, carry: NONE, carryBy: 0, home: NONE };
    w.walkers = [giver, taker];
    step(w);
    // Both came to it on the same hop: the good was still on its way.
    expect([giver.carry, taker.carry, crane.output]).toEqual([NONE, NONE, good(w, 'twig')]);
    Object.assign(taker, { x: 6, y: 4, dir: 2 });
    step(w);
    expect([taker.carry, taker.carryBy]).toEqual([good(w, 'twig'), 6]);
  });

  it('never load a building, or take from one', () => {
    const w = world();
    const shop = build(w, 'workshop_small', 6, 5, 0);
    applyCommand(w, { type: 'setRecipe', player: 0, id: shop.id, recipe: 'mulch' });
    const into = build(w, 'crane', 5, 5, 1);
    into.output = good(w, 'twig');
    const out = build(w, 'crane', 8, 6, 1);
    shop.output = good(w, 'mulch');
    for (let i = 0; i < 10; i++) step(w);
    expect([into.output, shop.output, out.output, out.slots[0]]).toEqual([good(w, 'twig'), good(w, 'mulch'), NONE, NONE]);
  });

  it('pass goods from road to rail', () => {
    const w = world(0);
    // Twigs come by road to a crane, which lifts them over to a train that goes round the burrow.
    lay(w, 'flagstone', ring(22, 28, 26, 32));
    build(w, 'home', 21, 30, 1);
    placeNode(w, 'shrub', 24, 27);
    build(w, 'crane', 27, 30, 1);
    lay(w, 'rail', ring(28, 28, 32, 32));
    build(w, 'depot', 30, 33, 0);
    expect(projectDay(w).sales[0]).toEqual({ [good(w, 'twig')]: 3 });
  });

  it('can be moved, taken down, put back and cleared away like any building', () => {
    const w = world();
    const before = w.players[0]!.money;
    const crane = build(w, 'crane_right', 5, 5, 1);
    crane.output = good(w, 'twig');
    expect(applyCommand(w, { type: 'move', player: 0, id: crane.id, x: 7, y: 5, rot: 2 })).toEqual({ ok: true });
    expect([crane.x, crane.rot, crane.output]).toEqual([7, 2, NONE]);
    const built = builtAt(w, 0, 7, 5)!;
    expect(built).toEqual({ kind: 'building', building: 'crane_right', x: 7, y: 5, rot: 2, recipe: null });
    expect(applyCommand(w, { type: 'demolish', player: 0, id: crane.id })).toEqual({ ok: true });
    expect(w.players[0]!.money).toBe(before);
    expect(applyCommand(w, { type: 'rebuild', player: 0, items: [built] })).toEqual({ ok: true });
    expect(builtBy(w, 0)).toEqual([built]);
    expect(applyCommand(w, { type: 'clear', player: 0 })).toEqual({ ok: true });
    expect([builtBy(w, 0), w.players[0]!.money]).toEqual([[], before]);
  });
});
