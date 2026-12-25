import { checkContent, starterContent } from '@groundhog/content';
import { applyCommand, createWorld, DX, DY, NONE, step, tileIndex, wrapX, wrapY, type Dir, type World } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { stub, traceRoutes, way, WAYS } from '../src/game/routes.ts';

const content = checkContent({ ...starterContent, paths: [...starterContent.paths, { id: 'rail', name: 'Rail', hops: 1, cost: { base: 0, step: 0 } }] });
const SIZE = 24;
const SIDES = [0, 1, 2, 3] as const;

/** A world drawn as text, its corner at (x0, y0): d, f and r are dirt, flagstone and rail; ^ > v < are holes facing that way. */
function world(rows: string[], x0 = 2, y0 = 2): World {
  const w = createWorld({ content, width: SIZE, height: SIZE, seed: 1, players: [{ x: 20, y: 20 }], generateNodes: false });
  w.owner.fill(0);
  w.players[0]!.money = 1e9;
  rows.forEach((row, dy) =>
    row.split('').forEach((mark, dx) => {
      const [x, y] = [wrapX(w, x0 + dx), wrapY(w, y0 + dy)];
      const path = 'dfr'.indexOf(mark);
      const rot = '^>v<'.indexOf(mark);
      if (path >= 0) w.path[tileIndex(w, x, y)] = path + 1;
      if (rot >= 0) expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x, y, rot: rot as Dir }).ok).toBe(true);
    }),
  );
  return w;
}

/** For every tile of the text, the ways across it by the sides they join. */
function ways(rows: string[], x0 = 2, y0 = 2): string[][] {
  const w = world(rows, x0, y0);
  const routes = traceRoutes(w);
  const name = (side: number) => 'NESW'[side]!;
  return rows.map((row, y) =>
    row.split('').map((_, x) => {
      const here = routes.ways[tileIndex(w, wrapX(w, x0 + x), wrapY(w, y0 + y))]!;
      return [...WAYS.filter((k) => here & k.bit).map((k) => name(k.from) + name(k.to)), ...SIDES.filter((s) => here & stub(s)).map(name)].join('+');
    }),
  );
}

describe('routes', () => {
  it('count a way as the same one in both directions', () => {
    for (const a of SIDES) for (const b of SIDES) if (a !== b) expect(way(a, b)).toBe(way(b, a));
    expect(new Set([...WAYS.map((k) => k.bit), ...SIDES.map(stub)]).size).toBe(10);
  });

  it('go round a ring', () => {
    expect(ways(['ddd', 'd.d', 'ddd'])).toEqual([['ES', 'EW', 'SW'], ['NS', '', 'NS'], ['NE', 'EW', 'WN']]);
  });

  it('keep two lanes side by side apart, joined only where a groundhog turns round', () => {
    const [top, bottom] = ways(['ffffff', 'ffffff']);
    expect(top!.slice(1, 5)).toEqual(['EW', 'EW', 'EW', 'EW']);
    expect(bottom!.slice(1, 5)).toEqual(['EW', 'EW', 'EW', 'EW']);
  });

  it('bend a side road into the one it joins, to the right', () => {
    // Up the side road, then right: east. Nobody on the main road turns into it.
    const rows = ways(['ddddd', 'd...d', 'ddddd', '..d..', '..d..']);
    expect(rows[2]![2]).toBe('EW+ES');
    expect(rows[3]![2]).toBe('NS');
    expect(rows[4]![2]).toBe('N');
  });

  it('lead out of a hole, and on in under it', () => {
    expect(ways(['v....', 'ddddd'])).toEqual([['S', '', '', '', ''], ['NE', 'EW', 'EW', 'EW', 'W']]);
    // One that faces no road looks to its right, then its left, as groundhogs do.
    expect(ways(['^d'])).toEqual([['E', 'W']]);
  });

  it('leave roads that nobody would turn into separate', () => {
    // The middle column joins two sides of a ring, but groundhogs on the ring go straight past both its ends.
    const rows = ways(['ddddd', 'd.d.d', 'd.d.d', 'ddddd']);
    expect(rows[0]).toEqual(['ES', 'EW', 'EW', 'EW', 'SW']);
    expect([rows[1]![2], rows[2]![2]]).toEqual(['S', 'N']);
  });

  it('keep rails and roads to themselves', () => {
    expect(ways(['ddrr'])).toEqual([['E', 'W', 'E', 'W']]);
  });

  it('run on across the edges of the map', () => {
    expect(ways(['ddd', 'd.d', 'ddd'], SIZE - 1, SIZE - 2)).toEqual(ways(['ddd', 'd.d', 'ddd']));
  });

  it('mark a tile that lies alone', () => {
    const w = world(['d']);
    const { ways: found, path } = traceRoutes(w);
    expect([found[tileIndex(w, 2, 2)], path[tileIndex(w, 2, 2)]]).toEqual([0, 1]);
  });

  it('show every step that groundhogs take', () => {
    // Lanes side by side, crossings, a plaza, side roads and dead ends, with holes facing every way.
    const w = world([
      'v.v....d..>ffff',
      'fffffffffffffff',
      'f..d..fff..d..f',
      'f..d.<fff..dddd',
      'fffdfffffffd.^d',
      '^..ddddddddd..d',
      '...d..v....dddd',
      '...ddddddd.....',
    ]);
    const { ways: found } = traceRoutes(w);
    let steps = 0;
    const last = new Map<number, { x: number; y: number }>();
    for (let hop = 0; hop < 140; hop++) {
      step(w);
      for (const k of w.walkers) {
        const from = last.get(k.id);
        if (from && (from.x !== k.x || from.y !== k.y)) {
          const d = SIDES.find((side) => wrapX(w, from.x + DX[side]) === k.x && wrapY(w, from.y + DY[side]) === k.y)!;
          const [out, into] = [found[tileIndex(w, from.x, from.y)]!, found[tileIndex(w, k.x, k.y)]!];
          const touches = (tile: number, side: number) => (tile & stub(side)) !== 0 || WAYS.some((way) => tile & way.bit && (way.from === side || way.to === side));
          expect(touches(out, d), `out of ${from.x},${from.y} by side ${d}`).toBe(true);
          expect(touches(into, (d + 2) & 3), `into ${k.x},${k.y} from side ${(d + 2) & 3}`).toBe(true);
          steps++;
        }
        last.set(k.id, { x: k.x, y: k.y });
      }
    }
    expect(steps).toBeGreaterThan(300);
    expect(w.walkers.every((k) => k.carry === NONE)).toBe(true);
  });
});
