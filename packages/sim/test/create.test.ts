import { ANY_GEM, chainsOf, checkContent, treeContent } from '@groundhog/content';
import { describe, expect, it } from 'vitest';
import { createWorld, NONE, SPARE_PCT, stateHash, tileIndex, torusDelta, type CreateWorldOptions, type World } from '../src/index.ts';

const content = checkContent(treeContent);
const layout = {
  content,
  width: 52,
  height: 52,
  players: [
    { x: 13, y: 13 },
    { x: 39, y: 13 },
    { x: 13, y: 39 },
    { x: 39, y: 39 },
  ],
  altars: [
    { def: 'jewel_altar', x: 26, y: 26 },
    // Across the edges of the map, where gaps are easy to get wrong.
    { def: 'thaw_altar', x: 0, y: 0 },
  ],
};
const seeds = Array.from({ length: 25 }, (_, i) => i * 7919 + 1);
const make = (seed: number, more: Partial<CreateWorldOptions> = {}) => createWorld({ ...layout, seed, ...more });
const of = (w: World, kind: string) => w.entities.flatMap((e) => (e?.kind === kind ? [e] : []));

function grows(w: World) {
  const total: Record<string, number> = {};
  for (const e of of(w, 'node')) {
    const { good, yield: n } = w.content.nodes.get(e.def)!;
    total[good] = (total[good] ?? 0) + n;
  }
  return total;
}

function wants(altars: readonly string[]) {
  const total: Record<string, number> = {};
  for (const def of altars)
    for (const { good, count } of content.buildings.find((b) => b.id === def)!.wants)
      for (const [id, n] of Object.entries(chainsOf(content).get(good)!.raw)) {
        const raw = content.goods.find((g) => g.id === id)?.kind === 'gem' ? ANY_GEM : id;
        total[raw] = (total[raw] ?? 0) + n * count;
      }
  return total;
}

describe('a new map (RULES §4)', () => {
  it('is the same for the same seed, and another for another', () => {
    expect(stateHash(make(5))).toBe(stateHash(make(5)));
    expect(stateHash(make(5))).not.toBe(stateHash(make(6)));
  });

  it('keeps resources 3 tiles from altars and 2 from burrows, on every side', () => {
    for (const seed of seeds) {
      const w = make(seed);
      const least = (kind: string) => {
        const gaps = of(w, kind).flatMap((b) =>
          of(w, 'node').map((n) => Math.max(Math.abs(torusDelta(w.width, b.x + 1, n.x)), Math.abs(torusDelta(w.height, b.y + 1, n.y))) - 2),
        );
        return Math.min(...gaps);
      };
      expect(least('altar'), `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(least('burrow'), `seed ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('grows at least 5% more than its altars want, however much that is', () => {
    expect(SPARE_PCT).toBe(5);
    const greedy = ['jewel_altar', 'thaw_altar', 'aurora_altar', 'eight_altar'];
    for (const defs of [greedy.slice(0, 2), greedy]) {
      const altars = defs.map((def, i) => ({ def, x: (i % 2) * 26, y: (i >> 1) * 26 }));
      for (const seed of seeds.slice(0, 10)) {
        const total = grows(make(seed, { altars }));
        for (const [good, n] of Object.entries(wants(defs))) expect(total[good]! * 100, `${good}, seed ${seed}`).toBeGreaterThanOrEqual(n * 105);
      }
    }
  });

  it('refuses to be too small for that', () => {
    expect(() => make(1, { width: 14, height: 14, players: [{ x: 7, y: 7 }], altars: [{ def: 'eight_altar', x: 0, y: 0 }] })).toThrow('too small');
  });

  it('starts every player with two of each resource on their own land', () => {
    for (const seed of seeds) {
      const w = make(seed);
      for (const p of w.players) {
        const mine = of(w, 'node').filter((n) => w.owner[tileIndex(w, n.x, n.y)] === p.id);
        for (const { id } of content.nodes) expect(mine.filter((n) => n.def === id).length, `${id}, seed ${seed}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('has regions where one resource is common, and open ground', () => {
    let alike = 0;
    let all = 0;
    for (const seed of seeds) {
      const w = make(seed);
      const nodes = of(w, 'node');
      const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(torusDelta(w.width, a.x, b.x), torusDelta(w.height, a.y, b.y));
      for (const n of nodes) {
        const near = nodes.filter((o) => o !== n).map((o) => ({ o, d: apart(n, o) })).sort((a, b) => a.d - b.d);
        alike += near.slice(0, 3).filter(({ o }) => o.def === n.def).length;
        all += 3;
      }
      // Somewhere there is a square of 11 by 11 tiles with nothing on it.
      const square = Array.from({ length: 121 }, (_, i) => [i % 11, Math.floor(i / 11)] as const);
      const clear = (_: number, i: number) => square.every(([dx, dy]) => w.occ[tileIndex(w, (i % 52) + dx, Math.floor(i / 52) + dy)] === NONE);
      expect(w.occ.some(clear), `seed ${seed}`).toBe(true);
    }
    // By chance it would be one in five.
    expect(alike / all).toBeGreaterThan(0.4);
  });

  it('shares its resources out between the burrows', () => {
    for (const seed of seeds) {
      const w = make(seed);
      // Every burrow is in the middle of a quarter of this map.
      const quarters = [0, 0, 0, 0];
      for (const n of of(w, 'node')) quarters[(n.x < 26 ? 0 : 1) + (n.y < 26 ? 0 : 2)]!++;
      expect(Math.min(...quarters), `seed ${seed}: ${quarters.join(', ')}`).toBeGreaterThanOrEqual(18);
    }
  });
});
