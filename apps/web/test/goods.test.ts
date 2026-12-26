import { ANY_GEM, chainsOf } from '@groundhog/content';
import { createWorld } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { contentOf, fertileSeed, layoutFor, MAX_SEATS, NEW_WORLD_CONTENT } from '../convex/game';
import { findGoods, gemsOf, tally, type Search } from '../src/game/goods.ts';

const content = contentOf({ content: NEW_WORLD_CONTENT });
const seats = Array.from({ length: MAX_SEATS }, (_, i) => i + 1);
const world = (n: number, seed = 1) => createWorld({ content, ...layoutFor(n), seed });

describe('finding goods', () => {
  const found = (search: Search) => findGoods(content, search);
  const ids = (search: Search) => found(search).flatMap(([, some]) => some);

  it('lists them all, by steps and then by value', () => {
    expect(ids({}).sort()).toEqual(content.goods.map((g) => g.id).sort());
    expect(found({}).map(([steps]) => steps)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const [steps, some] of found({})) {
      expect(some.every((id) => content.depth[id] === steps)).toBe(true);
      const values = some.map((id) => content.values[id]!);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
  });

  it('finds them by name or by what goes into them, whatever the accents and capitals', () => {
    expect(ids({ text: ' DEJA ' })).toEqual(['deja_vu', 'time_loop']);
    expect(ids({ text: 'lullaby' })).toEqual(['lullaby', 'perfect_nap']);
    expect(ids({ text: 'any gem' })).toEqual(['twinkle', 'trinket', 'marbles', 'rainbow', 'mosaic']);
    expect(ids({ text: 'bulldozer' })).toEqual([]);
  });

  it('leaves out what a workshop has no room for, and what the gems of a world cannot make', () => {
    const size = new Map(content.recipes.map((r) => [r.output, r.inputs.length]));
    const small = ids({ slots: 3 });
    expect(small).toContain('mortar');
    expect(small.every((id) => size.get(id)! <= 3)).toBe(true);
    expect(ids({ slots: 5 })).toHaveLength(130);
    // The best good for every size of group (docs/GOODS.md).
    const best = { perfect_nap: 1, snow_day: 2, time_loop: 3, early_spring: 4, northern_lights: 5, may_day: 8 };
    for (const [id, players] of Object.entries(best)) for (const n of seats) expect(ids({ gems: gemsOf(world(n)) }).includes(id), `${id} with ${n}`).toBe(n >= players);
    // Everybody has a gem of their own.
    for (const n of seats) expect(gemsOf(world(n)).size).toBe(n);
  });

  it('counts the same good once', () => {
    expect(tally(['pebble', 'dew', 'pebble'])).toEqual([['pebble', 2], ['dew', 1]]);
  });
});

describe('new worlds', () => {
  it.each(seats)('with %i seats have altars that such a group can finish in a day', (n) => {
    const layout = layoutFor(n);
    expect(layout.players).toHaveLength(n);
    const wants = layout.altars.flatMap((a) => content.buildings.find((b) => b.id === a.def)!.wants);
    const chains = chainsOf(content);
    const common = new Set(content.goods.filter((g) => g.kind === 'common').map((g) => g.id));
    const needs: Record<string, number> = {};
    for (const { good, count } of wants) {
      const { gems, raw } = chains.get(good)!;
      expect(gems, good).toBeLessThanOrEqual(n);
      for (const [id, k] of Object.entries(raw)) {
        const material = common.has(id) ? id : ANY_GEM;
        needs[material] = (needs[material] ?? 0) + k * count;
      }
    }
    for (const start of [1, 1000, 2000, 3000, 4000]) {
      const grows: Record<string, number> = {};
      for (const e of world(n, fertileSeed(content, layout, start)).entities)
        if (e?.kind === 'node') {
          const node = content.nodes.find((d) => d.id === e.def)!;
          grows[node.good] = (grows[node.good] ?? 0) + node.yield;
        }
      for (const [id, k] of Object.entries(needs)) expect(grows[id]! / k, `${id} from ${start}`).toBeGreaterThanOrEqual(1.15);
    }
  });

  it('keep burrows and altars apart, wherever the map wraps', () => {
    for (const n of seats) {
      const { width, height, players, altars } = layoutFor(n);
      const spots = [...players, ...altars];
      const apart = (size: number, a: number, b: number) => Math.min(Math.abs(a - b), size - Math.abs(a - b));
      spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(Math.max(apart(width, a.x, b.x), apart(height, a.y, b.y))).toBeGreaterThanOrEqual(13)));
    }
  });
});
