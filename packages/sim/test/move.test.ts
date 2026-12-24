import { describe, expect, it } from 'vitest';
import { applyCommand, NONE, step, tileIndex } from '../src/index.ts';
import { lay, ring, testWorld } from './helpers.ts';

describe('moving buildings', () => {
  it('moves and rotates a workshop for free, keeping its recipe and clearing its contents', () => {
    const w = testWorld();
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 2, y: 2, rot: 0 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'mulch' });
    ws.slots[0] = w.content.goodIndex.get('twig')!;
    const money = w.players[0]!.money;
    expect(applyCommand(w, { type: 'move', player: 0, id: ws.id, x: 4, y: 3, rot: 1 })).toEqual({ ok: true });
    expect([ws.x, ws.y, ws.rot]).toEqual([4, 3, 1]);
    expect(ws.roles).toEqual(['in', 'in', 'out', 'in']);
    expect(w.occ[tileIndex(w, 2, 2)]).toBe(NONE);
    expect(w.occ[tileIndex(w, 5, 4)]).toBe(ws.id);
    expect(ws.recipe).toBe('mulch');
    expect(ws.slots).toEqual([NONE, NONE, NONE]);
    expect(w.players[0]!.money).toBe(money);
  });

  it('rotates in place, and may overlap its own old footprint', () => {
    const w = testWorld();
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 2, y: 2, rot: 0 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    expect(applyCommand(w, { type: 'move', player: 0, id: ws.id, x: 2, y: 2, rot: 2 })).toEqual({ ok: true });
    expect(applyCommand(w, { type: 'move', player: 0, id: ws.id, x: 3, y: 2, rot: 2 })).toEqual({ ok: true });
    expect(w.occ[tileIndex(w, 2, 2)]).toBe(NONE);
    expect(applyCommand(w, { type: 'move', player: 0, id: ws.id, x: 3, y: 2, rot: 2 })).toEqual({ ok: false, reason: 'no_change' });
  });

  it('refuses occupied or foreign ground and puts the building back exactly', () => {
    const w = testWorld();
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 2, y: 2, rot: 1 });
    const home = w.entities.find((e) => e?.kind === 'home')!;
    lay(w, 'dirt', [[5, 5]]);
    expect(applyCommand(w, { type: 'move', player: 0, id: home.id, x: 5, y: 5, rot: 1 })).toEqual({ ok: false, reason: 'occupied' });
    w.owner[tileIndex(w, 6, 6)] = NONE;
    expect(applyCommand(w, { type: 'move', player: 0, id: home.id, x: 6, y: 6, rot: 1 })).toEqual({ ok: false, reason: 'not_your_territory' });
    expect([home.x, home.y, home.rot]).toEqual([2, 2, 1]);
    expect(w.occ[tileIndex(w, 2, 2)]).toBe(home.id);
    const burrow = w.entities.find((e) => e?.kind === 'burrow')!;
    expect(applyCommand(w, { type: 'move', player: 0, id: burrow.id, x: 1, y: 1, rot: 0 })).toEqual({ ok: false, reason: 'cannot_move' });
  });

  it("a moved hole's groundhog starts again from the new spot", () => {
    const w = testWorld();
    lay(w, 'flagstone', ring(8, 8, 12, 12));
    step(w, [{ type: 'build', player: 0, building: 'home', x: 7, y: 8, rot: 1 }]);
    for (let t = 0; t < 10; t++) step(w);
    const home = w.entities.find((e) => e?.kind === 'home')!;
    expect(applyCommand(w, { type: 'move', player: 0, id: home.id, x: 13, y: 12, rot: 3 })).toEqual({ ok: true });
    expect(w.walkers).toHaveLength(1);
    expect([w.walkers[0]!.x, w.walkers[0]!.y, w.walkers[0]!.dir]).toEqual([13, 12, 3]);
  });

  it('a maypole cannot be moved', () => {
    const w = testWorld();
    w.owner.fill(NONE);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if ((x - 10) ** 2 + (y - 10) ** 2 <= 49) w.owner[tileIndex(w, x, y)] = 0;
    w.players[0]!.money = 1_000_000;
    applyCommand(w, { type: 'build', player: 0, building: 'maypole', x: 10, y: 3, rot: 0 });
    const pole = w.entities.find((e) => e?.kind === 'tower')!;
    const owner = w.owner.slice();
    expect(applyCommand(w, { type: 'move', player: 0, id: pole.id, x: 3, y: 10, rot: 0 })).toEqual({ ok: false, reason: 'cannot_move' });
    expect(applyCommand(w, { type: 'move', player: 0, id: pole.id, x: 10, y: 3, rot: 1 })).toEqual({ ok: false, reason: 'cannot_move' });
    expect([pole.x, pole.y, pole.rot]).toEqual([10, 3, 0]);
    expect(w.owner).toEqual(owner);
  });

  it('refuses positions that are not whole tiles on the map', () => {
    const w = testWorld();
    w.players[0]!.money = 1_000_000;
    for (const [x, y] of [[NaN, 3], [Infinity, 3], [2 ** 53 + 1, 3], [3.5, 3], [-1, 3], [3, w.height]] as const) {
      expect(applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x, y, rot: 0 })).toEqual({ ok: false, reason: 'out_of_bounds' });
      expect(applyCommand(w, { type: 'path', player: 0, x, y, path: 'dirt' })).toEqual({ ok: false, reason: 'out_of_bounds' });
    }
  });
});
