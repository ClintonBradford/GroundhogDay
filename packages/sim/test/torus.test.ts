import { describe, expect, it } from 'vitest';
import { applyCommand, claim, createWorld, NONE, step, tileIndex, torusDelta } from '../src/index.ts';
import { addWalker, content, lay, placeNode, ring, row, testWorld } from './helpers.ts';

describe('toroidal world', () => {
  it('wraps coordinates and measures shortest offsets around the ring', () => {
    const w = testWorld();
    expect(tileIndex(w, -1, 0)).toBe(tileIndex(w, 19, 0));
    expect(tileIndex(w, 20, 21)).toBe(tileIndex(w, 0, 1));
    expect(torusDelta(20, 19, 1)).toBe(2);
    expect(torusDelta(20, 1, 19)).toBe(-2);
  });

  it('walks off the east edge and back on at the west, with normal timing', () => {
    const w = testWorld();
    w.tick = 1;
    // A flagstone loop around the whole map along row 2: x = 0..19.
    lay(w, 'flagstone', row(2, 0, 19));
    const k = addWalker(w, 18, 2, 1);
    step(w);
    expect([k.x, k.y]).toEqual([19, 2]);
    step(w);
    expect([k.x, k.y]).toEqual([0, 2]);
    // A full lap of 20 flagstone tiles takes 20 hops.
    for (let t = 0; t < 20; t++) step(w);
    expect([k.x, k.y]).toEqual([0, 2]);
  });

  it('places a multi-tile building across the corner and occupies the wrapped tiles', () => {
    const w = testWorld();
    // A small workshop anchored at (19,19) covers (19,19), (0,19), (19,0) and (0,0).
    expect(applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 19, y: 19, rot: 0 })).toEqual({ ok: true });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    for (const [x, y] of [[19, 19], [0, 19], [19, 0], [0, 0]] as const) expect(w.occ[tileIndex(w, x, y)]).toBe(ws.id);
    // Anything overlapping it, from either side of the edge, is refused (commands give wrapped coordinates).
    expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 0, y: 0, rot: 0 })).toEqual({ ok: false, reason: 'occupied' });
    expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 19, y: 19, rot: 0 })).toEqual({ ok: false, reason: 'occupied' });
  });

  it('a workshop straddling the edge takes inputs and gives outputs across it', () => {
    const w = testWorld();
    w.tick = 1;
    // Workshop anchored at (19,5): in (19,5), in (0,5), in (19,6), out (0,6). A path runs south along x=1.
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 19, y: 5, rot: 0 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'mulch' });
    lay(w, 'flagstone', [[1, 4], [1, 5], [1, 6], [1, 7]]);
    ws.slots[0] = w.content.goodIndex.get('twig')!;
    const k = addWalker(w, 1, 4, 2, 'clover');
    step(w); // at (1,5), its right (west) is the input tile (0,5)
    expect(k.carry).toBe(NONE);
    expect(ws.output).toBe(w.content.goodIndex.get('mulch'));
    step(w); // at (1,6), its right is the output tile (0,6)
    expect(k.carry).toBe(w.content.goodIndex.get('mulch'));
  });

  it('a building can be removed when it straddles the edge', () => {
    const w = testWorld();
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 19, y: 19, rot: 0 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    expect(applyCommand(w, { type: 'demolish', player: 0, id: ws.id })).toEqual({ ok: true });
    expect(w.occ[tileIndex(w, 0, 0)]).toBe(NONE);
  });

  it('territory claims wrap around the edges', () => {
    const w = testWorld();
    w.owner.fill(NONE);
    claim(w, 0, 0, 0, 2);
    expect(w.owner[tileIndex(w, -2, 0)]).toBe(0);
    expect(w.owner[tileIndex(w, 19, 19)]).toBe(0);
    expect(w.owner[tileIndex(w, 0, 2)]).toBe(0);
    expect(w.owner[tileIndex(w, 3, 0)]).toBe(NONE);
  });

  it('a burrow can start across a corner, and harvesting works across the edge', () => {
    const w = createWorld({ content, width: 20, height: 20, seed: 3, players: [{ x: 0, y: 0 }], generateNodes: false });
    const burrow = w.entities.find((e) => e?.kind === 'burrow')!;
    expect([burrow.x, burrow.y]).toEqual([19, 19]);
    expect(w.owner[tileIndex(w, 18, 0)]).toBe(0);
    // The burrow covers 19, 0, 1 in both axes. A loop road runs round it, across both edges, with the
    // hole and shrub at its corner as in the harvest test.
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 17, y: 18, rot: 1 });
    lay(w, 'flagstone', ring(18, 18, 22, 22).map(([x, y]) => [x % 20, y % 20] as [number, number]));
    placeNode(w, 'shrub', 18, 17);
    for (let t = 0; t <= 164; t++) step(w);
    expect(w.players[0]!.lastDayIncome).toBe(45);
  });
});
