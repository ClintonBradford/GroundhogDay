import { describe, expect, it } from 'vitest';
import { applyCommand, builtAt, builtBy, NONE, tileIndex, type Built } from '../src/index.ts';
import { ring, testWorld } from './helpers.ts';

const build = (building: string, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0) => ({ type: 'build', player: 0, building, x, y, rot }) as const;
const path = (x: number, y: number, p: string | null) => ({ type: 'path', player: 0, x, y, path: p }) as const;

/** A world where only the burrow's own radius is melted (testWorld hands the player everything). */
function frontier() {
  const w = testWorld();
  w.owner.fill(NONE);
  // Only the burrow's own radius, as in a fresh world.
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if ((x - 10) ** 2 + (y - 10) ** 2 <= 49) w.owner[tileIndex(w, x, y)] = 0;
  w.players[0]!.money = 1_000_000;
  return w;
}

describe('demolishing (RULES §5)', () => {
  it('removing a path refunds it in full, as does replacing it with another kind', () => {
    const w = testWorld();
    const start = w.players[0]!.money;
    expect(applyCommand(w, path(2, 2, 'dirt'))).toEqual({ ok: true });
    expect(applyCommand(w, path(3, 2, 'dirt'))).toEqual({ ok: true });
    expect(w.players[0]!.money).toBe(start - 60 - 65);
    expect(applyCommand(w, path(2, 2, 'flagstone'))).toEqual({ ok: true });
    expect(w.players[0]!.money).toBe(start - 60 - 100);
    expect(applyCommand(w, path(2, 2, null))).toEqual({ ok: true });
    expect(applyCommand(w, path(3, 2, null))).toEqual({ ok: true });
    expect(w.players[0]!.money).toBe(start);
  });

  it('refunds the most recent price, so escalating costs stay right whatever order things are removed in', () => {
    const w = testWorld();
    w.players[0]!.money = 100_000;
    const money = () => w.players[0]!.money;
    for (const x of [2, 4, 6]) applyCommand(w, build('maypole', x, 2));
    expect(money()).toBe(100_000 - 4000 - 8000 - 12000);
    // Take down the first, cheapest one: the refund is the latest price, 12000.
    const first = w.entities.find((e) => e?.kind === 'tower')!;
    expect(applyCommand(w, { type: 'demolish', player: 0, id: first.id })).toEqual({ ok: true });
    expect(money()).toBe(100_000 - 4000 - 8000);
    // And the next one costs 12000 again.
    applyCommand(w, build('maypole', 8, 2));
    expect(money()).toBe(100_000 - 4000 - 8000 - 12000);
  });

  it('a maypole refreezes its ground when it comes down, unless that would strand roads or buildings', () => {
    const w = frontier();
    // (10,3) is the burrow's edge; a maypole there melts up to y = -4, i.e. rows 16..19 wrapped and 0..2.
    expect(applyCommand(w, build('maypole', 10, 3))).toEqual({ ok: true });
    expect(w.owner[tileIndex(w, 10, 0)]).toBe(0);
    expect(applyCommand(w, path(10, 0, 'dirt'))).toEqual({ ok: true });
    const pole = w.entities.find((e) => e?.kind === 'tower')!;
    expect(applyCommand(w, { type: 'demolish', player: 0, id: pole.id })).toEqual({ ok: false, reason: 'territory_in_use' });
    expect(w.entities[pole.id]).toBe(pole);
    expect(w.occ[tileIndex(w, 10, 3)]).toBe(pole.id);
    applyCommand(w, path(10, 0, null));
    expect(applyCommand(w, { type: 'demolish', player: 0, id: pole.id })).toEqual({ ok: true });
    expect(w.owner[tileIndex(w, 10, 0)]).toBe(NONE);
    expect(w.owner[tileIndex(w, 10, 3)]).toBe(0);
  });

  it('clear refunds everything; rebuilding what was cleared restores the layout and the spending', () => {
    const w = frontier();
    const start = w.players[0]!.money;
    applyCommand(w, build('maypole', 10, 3));
    for (const [x, y] of ring(8, 8, 12, 12)) applyCommand(w, path(x, y, 'flagstone'));
    applyCommand(w, path(10, 0, 'dirt'));
    applyCommand(w, build('home', 7, 8, 1));
    applyCommand(w, build('workshop_small', 4, 4, 2));
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'mulch' });
    const spent = start - w.players[0]!.money;
    const layout = { path: w.path.slice(), owner: w.owner.slice() };
    const items: Built[] = builtBy(w, 0);

    expect(applyCommand(w, { type: 'clear', player: 0 })).toEqual({ ok: true });
    expect(w.players[0]!.money).toBe(start);
    expect(w.entities.filter((e) => e && e.kind !== 'burrow')).toHaveLength(0);
    expect(w.path.every((p) => p === 0)).toBe(true);
    expect(w.owner[tileIndex(w, 10, 0)]).toBe(NONE);

    expect(applyCommand(w, { type: 'rebuild', player: 0, items })).toEqual({ ok: true });
    expect(start - w.players[0]!.money).toBe(spent);
    expect(w.path).toEqual(layout.path);
    expect(w.owner).toEqual(layout.owner);
    expect(w.entities.find((e) => e?.kind === 'workshop')!.recipe).toBe('mulch');
    expect(w.entities.find((e) => e?.kind === 'workshop')!.rot).toBe(2);
  });

  it('records what a demolish at a tile would remove', () => {
    const w = testWorld();
    applyCommand(w, build('workshop_small', 2, 2, 1));
    applyCommand(w, path(6, 6, 'dirt'));
    expect(builtAt(w, 0, 3, 3)).toEqual({ kind: 'building', building: 'workshop_small', x: 2, y: 2, rot: 1, recipe: null });
    expect(builtAt(w, 0, 6, 6)).toEqual({ kind: 'path', x: 6, y: 6, path: 'dirt' });
    expect(builtAt(w, 0, 10, 10)).toBeNull(); // the burrow cannot be demolished
    expect(builtAt(w, 0, 7, 7)).toBeNull();
  });
});
