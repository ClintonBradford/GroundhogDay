import { describe, expect, it } from 'vitest';
import { applyCommand, NONE, priceOf, projectDay, projectedIncome, step } from '../src/index.ts';
import { addWalker, lay, placeNode, ring, row, testWorld } from './helpers.ts';

/** Hops a walker spends on tiles x=3..5 of row 5, entering from a flagstone tile at x=2. */
function traverse(kinds: Array<'dirt' | 'flagstone'>) {
  const w = testWorld();
  w.tick = 1; // skip dawn, which would clear hand-placed walkers
  lay(w, 'flagstone', [[2, 5], [6, 5], [7, 5]]);
  kinds.forEach((k, i) => lay(w, k, [[3 + i, 5]]));
  const k = addWalker(w, 2, 5, 1);
  let hops = 0;
  for (let t = 0; t < 50 && k.x !== 6; t++) {
    step(w);
    if (k.x >= 3 && k.x <= 5) hops++;
  }
  return hops;
}

describe('path timing (RULES §3)', () => {
  it('3 flagstone tiles take 3 hops', () => expect(traverse(['flagstone', 'flagstone', 'flagstone'])).toBe(3));
  it('3 dirt tiles take 6 hops', () => expect(traverse(['dirt', 'dirt', 'dirt'])).toBe(6));
  it('flagstone, dirt, flagstone takes 5 hops', () => expect(traverse(['flagstone', 'dirt', 'flagstone'])).toBe(5));
});

describe('route rule (RULES §3)', () => {
  it('goes straight when it can, otherwise right, otherwise left, and stops at a dead end', () => {
    const w = testWorld();
    w.tick = 1;
    // Heading east along row 3 into a T: straight is blocked, right (south) and left (north) are open.
    lay(w, 'flagstone', [...row(3, 1, 4), [4, 2], [4, 4]]);
    const k = addWalker(w, 1, 3, 1);
    for (let t = 0; t < 4; t++) step(w);
    expect([k.x, k.y, k.dir]).toEqual([4, 4, 2]);
    // Dead end at (4,4): groundhogs never turn back, so it waits there.
    for (let t = 0; t < 5; t++) step(w);
    expect([k.x, k.y, k.dir]).toEqual([4, 4, 2]);
  });

  it('only drops off or picks up on arriving at a tile', () => {
    const w = testWorld();
    w.tick = 1;
    // A dead-end road beside a shrub: the walker arrives once, takes one twig, then stands still.
    lay(w, 'flagstone', row(3, 1, 3));
    placeNode(w, 'shrub', 3, 2);
    const shrub = w.entities.find((e) => e?.kind === 'node')!;
    const k = addWalker(w, 1, 3, 1);
    step(w); // (2,3): nothing beside it
    step(w); // (3,3): arrives; the shrub is on its left
    expect(k.carry).toBe(w.content.goodIndex.get('twig'));
    k.carry = NONE; // even with empty paws, standing still it takes nothing more
    for (let t = 0; t < 5; t++) step(w);
    expect(k.carry).toBe(NONE);
    expect(shrub.stock).toBe(2);
  });

  it('does not let a walker step onto a tile held by one heading the same way', () => {
    const w = testWorld();
    w.tick = 1;
    lay(w, 'dirt', row(3, 1, 8));
    const lead = addWalker(w, 2, 3, 1);
    const follow = addWalker(w, 1, 3, 1);
    step(w); // lead moves to (3,3) and waits a hop on dirt; follow moves to (2,3)
    step(w);
    step(w); // lead moves on to (4,3)
    expect(lead.x).toBe(4);
    expect(follow.x).toBeLessThan(lead.x);
    for (let t = 0; t < 10; t++) {
      step(w);
      expect(follow.x === lead.x && follow.y === lead.y).toBe(false);
    }
  });
});

describe('harvest and sale (RULES §1, §3)', () => {
  it('picks up from a node on the left and sells to the burrow on the right', () => {
    const w = testWorld();
    // Burrow covers 9..11 × 9..11, with a loop road around it. A home at (7,8) faces east onto the
    // loop's corner, and a shrub at (8,7) is beside that corner.
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 7, y: 8, rot: 1 });
    lay(w, 'flagstone', ring(8, 8, 12, 12));
    placeNode(w, 'shrub', 8, 7);
    const start = w.players[0]!.money;
    const cycle = 148 + 16;
    for (let t = 0; t <= cycle; t++) step(w);
    // The shrub yields 3 twigs a day at 15 each.
    expect(w.players[0]!.lastDayIncome).toBe(45);
    expect(w.players[0]!.money).toBe(start + 45);
    // The day's breakdown: 3 twigs.
    expect(projectDay(w).sales[0]).toEqual({ [w.content.goodIndex.get('twig')!]: 3 });
  });
});

describe('prices', () => {
  it('quotes the next escalated price for buildings and paths', () => {
    const w = testWorld();
    expect(priceOf(w, 0, { building: 'home' })).toBe(1000);
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 2, y: 2, rot: 0 });
    expect(priceOf(w, 0, { building: 'home' })).toBe(1200);
    expect(priceOf(w, 0, { path: 'dirt' })).toBe(60);
    expect(priceOf(w, 0, { building: 'burrow' })).toBeNull();
  });
});

describe('crafting (RULES §5)', () => {
  function workshopScene() {
    const w = testWorld();
    w.tick = 1;
    // Small workshop at (5,5): in (5,5), in (6,5), in (5,6), out (6,6). Path runs south along x=7.
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 5, y: 5, rot: 0 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'mulch' });
    lay(w, 'flagstone', [[7, 4], [7, 5], [7, 6], [7, 7], [7, 8]]);
    return { w, ws };
  }

  it('crafts in one hop; the walker that delivered the last input can take the product next step', () => {
    const { w, ws } = workshopScene();
    ws.slots[0] = w.content.goodIndex.get('twig')!;
    const k = addWalker(w, 7, 4, 2, 'clover');
    step(w); // arrives at (7,5); its right is input tile (6,5)
    expect(k.carry).toBe(NONE);
    expect(ws.output).toBe(w.content.goodIndex.get('mulch'));
    expect(ws.slots.every((s) => s === NONE)).toBe(true);
    step(w); // arrives at (7,6); its right is the output tile (6,6)
    expect(k.carry).toBe(w.content.goodIndex.get('mulch'));
    expect(ws.output).toBe(NONE);
  });

  it('accepts only goods the recipe still needs', () => {
    const { w, ws } = workshopScene();
    const k = addWalker(w, 7, 4, 2, 'pebble');
    step(w);
    expect(k.carry).toBe(w.content.goodIndex.get('pebble'));
    expect(ws.slots.every((s) => s === NONE)).toBe(true);
  });

  it('refuses all inputs while a product waits on the output tile', () => {
    const { w, ws } = workshopScene();
    ws.output = w.content.goodIndex.get('mulch')!;
    const k = addWalker(w, 7, 4, 2, 'twig');
    step(w);
    expect(k.carry).toBe(w.content.goodIndex.get('twig'));
    expect(ws.slots.every((s) => s === NONE)).toBe(true);
  });

  it('needs different gems for each "any gem" input', () => {
    const { w, ws } = workshopScene();
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'trinket' });
    ws.slots[0] = w.content.goodIndex.get('quartz')!;
    const k = addWalker(w, 7, 4, 2, 'quartz');
    step(w);
    expect(k.carry).toBe(w.content.goodIndex.get('quartz'));
    k.carry = w.content.goodIndex.get('mica')!;
    k.x = 7;
    k.y = 4;
    k.dir = 2;
    step(w);
    expect(k.carry).toBe(NONE);
  });
});

describe('commands', () => {
  it('rejects building outside territory, on occupied tiles, or without funds', () => {
    const w = testWorld();
    w.owner.fill(-1);
    expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 1, y: 1, rot: 0 })).toEqual({ ok: false, reason: 'not_your_territory' });
    w.owner.fill(0);
    expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 10, y: 10, rot: 0 })).toEqual({ ok: false, reason: 'occupied' });
    expect(applyCommand(w, { type: 'build', player: 0, building: 'burrow', x: 1, y: 1, rot: 0 })).toEqual({ ok: false, reason: 'not_for_sale' });
    w.players[0]!.money = 500;
    expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 1, y: 1, rot: 0 })).toEqual({ ok: false, reason: 'insufficient_funds' });
  });

  it('escalates costs with each one owned', () => {
    const w = testWorld();
    const p = w.players[0]!;
    const start = p.money;
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 1, y: 1, rot: 0 });
    applyCommand(w, { type: 'build', player: 0, building: 'home', x: 2, y: 1, rot: 0 });
    expect(start - p.money).toBe(1000 + 1200);
    applyCommand(w, { type: 'path', player: 0, x: 1, y: 2, path: 'dirt' });
    applyCommand(w, { type: 'path', player: 0, x: 2, y: 2, path: 'dirt' });
    expect(start - p.money).toBe(2200 + 60 + 65);
  });

  it('rotates footprints', () => {
    const w = testWorld();
    applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 1, y: 1, rot: 1 });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    // Rotated a quarter turn clockwise, the output tile moves from bottom-right to bottom-left.
    expect(ws.roles).toEqual(['in', 'in', 'out', 'in']);
  });
});

describe('reconciled day (RULES §2)', () => {
  /** The harvest scene from above, but the hole is built at `buildPhase` hops into day 0. */
  function scene(buildPhase: number) {
    const w = testWorld();
    lay(w, 'flagstone', ring(8, 8, 12, 12));
    placeNode(w, 'shrub', 8, 7);
    for (let t = 0; t < buildPhase; t++) step(w);
    step(w, [{ type: 'build', player: 0, building: 'home', x: 7, y: 8, rot: 1 }]);
    return w;
  }

  it('a hole built mid-day puts its groundhog out at once', () => {
    const w = scene(100);
    expect(w.walkers).toHaveLength(1);
  });

  it("values the day by the final layout, however late in the day it was built", () => {
    for (const phase of [0, 100, 146]) expect(projectedIncome(scene(phase))).toEqual([45]);
  });

  it('pays the day out in instalments every few hops, prorated from the reconciled day', () => {
    const w = scene(0);
    const start = w.players[0]!.money;
    const paid = () => w.players[0]!.money - start;
    // scene(0) has run 1 hop; payouts land at the start of hops 8, 16, ...
    while (w.tick <= 8) step(w);
    expect(paid()).toBe(Math.floor((45 * 8) / 164));
    while (w.tick <= 16) step(w);
    expect(paid()).toBe(Math.floor((45 * 16) / 164));
    // A whole cycle with an unchanged layout pays exactly one day's income.
    while (w.tick <= 164) step(w);
    expect(paid()).toBe(45);
    expect(w.players[0]!.lastDayIncome).toBe(45);
  });

  it('a layout finished late in the day only earns for the rest of that day', () => {
    const earned = [0, 100, 146].map((phase) => {
      const w = scene(phase);
      const start = w.players[0]!.money;
      while (w.tick <= 164) step(w);
      return w.players[0]!.money - start;
    });
    // Payouts cover whole 8-hop windows, so a late build is paid from the start of its window.
    expect(earned).toEqual([45, 45 - Math.floor((45 * 96) / 164), 45 - Math.floor((45 * 144) / 164)]);
  });

  it('demolishing a hole sends its groundhog home', () => {
    const w = scene(10);
    const home = w.entities.find((e) => e?.kind === 'home')!;
    step(w, [{ type: 'demolish', player: 0, id: home.id }]);
    expect(w.walkers).toHaveLength(0);
    expect(projectedIncome(w)).toEqual([0]);
  });
});
