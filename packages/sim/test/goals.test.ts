import { checkContent, starterContent } from '@groundhog/content';
import { describe, expect, it } from 'vitest';
import { applyCommand, bit, createWorld, fastForward, NONE, projectDay, stateHash, step, tileIndex } from '../src/index.ts';
import { addWalker, content, lay, placeNode, ring, row } from './helpers.ts';

const CYCLE = 164;

type Reward = { salePct: number; restock: number };

/** Starter content plus a test altar that wants `count` twigs. */
function altarContent(count: number, altarBonusPct = starterContent.rules.altarBonusPct, reward: Reward = { salePct: 0, restock: 0 }) {
  return checkContent({
    ...starterContent,
    rules: { ...starterContent.rules, altarBonusPct },
    buildings: [
      ...starterContent.buildings,
      {
        id: 'test_altar',
        name: 'Test Altar',
        kind: 'altar',
        w: 3,
        h: 3,
        roles: ['offer', 'offer', 'offer', 'offer', 'solid', 'offer', 'offer', 'offer', 'offer'],
        wants: [{ good: 'twig', count }],
        reward,
      },
    ],
  });
}

/**
 * A frozen altar covering 21..23 × 9..11, just beyond the player's territory. The ground around it is
 * handed to the player (but not the altar itself), with a loop road round the altar, a shrub at its
 * corner and a hole facing onto it: the harvest scene of rules.test.ts, built around an altar.
 */
function altarWorld(count: number, altarBonusPct?: number, reward?: Reward) {
  const w = createWorld({
    content: altarContent(count, altarBonusPct, reward),
    width: 30,
    height: 20,
    seed: 1,
    players: [{ x: 10, y: 10 }],
    altars: [{ def: 'test_altar', x: 22, y: 10 }],
    generateNodes: false,
  });
  for (let y = 6; y <= 14; y++)
    for (let x = 18; x <= 26; x++) {
      const i = tileIndex(w, x, y);
      if (w.entities[w.occ[i]!]?.kind !== 'altar') w.owner[i] = 0;
    }
  w.players[0]!.money = 1_000_000;
  lay(w, 'flagstone', ring(20, 8, 24, 12));
  placeNode(w, 'shrub', 20, 7);
  expect(applyCommand(w, { type: 'build', player: 0, building: 'home', x: 19, y: 8, rot: 1 })).toEqual({ ok: true });
  const altar = w.entities.find((e) => e?.kind === 'altar')!;
  return { w, altar };
}

const maypole = { type: 'build', player: 0, building: 'maypole', x: 18, y: 10, rot: 0 } as const;

describe('altars (RULES §7)', () => {
  it('a frozen altar takes nothing', () => {
    const { w, altar } = altarWorld(5);
    for (let t = 0; t <= CYCLE; t++) step(w);
    expect(altar.delivered).toEqual([0]);
    // The groundhog picked up a twig and is still carrying it round the loop.
    expect(w.walkers[0]!.carry).toBe(w.content.goodIndex.get('twig'));
  });

  it('a maypole melts the altar; getting everything in a day finishes it, on the hop the last good arrives', () => {
    const { w, altar } = altarWorld(3);
    step(w, [maypole]);
    expect(w.owner[tileIndex(w, 22, 10)]).toBe(0);
    expect(w.entities.some((e) => e?.kind === 'tower')).toBe(true);
    // The shrub gives 3 twigs a day. The altar shows each one as the reconciled day delivers it.
    const finishedAt = projectDay(w).finished[altar.id]!;
    expect(finishedAt).toBeGreaterThan(0);
    while (w.tick < finishedAt) step(w);
    expect(altar.delivered).toEqual([2]);
    step(w);
    expect(altar.delivered).toEqual([3]);
    // With one altar, finishing it finishes the world.
    expect(w.completedAt).toBe(finishedAt);
    expect(w.events.filter((e) => e.kind === 'altar_filled' || e.kind === 'world_complete').map((e) => e.kind)).toEqual(['altar_filled', 'world_complete']);
    // A finished world can still be watched, but not changed.
    expect(applyCommand(w, { type: 'path', player: 0, x: 19, y: 12, path: 'dirt' })).toEqual({ ok: false, reason: 'world_complete' });
  });

  it('altars start again each dawn and are finished again each day', () => {
    const { w, altar } = altarWorld(3);
    step(w, [maypole]);
    const finishedAt = projectDay(w).finished[altar.id]!;
    while (w.tick <= CYCLE) step(w);
    expect(altar.delivered).toEqual([0]);
    while (w.tick <= CYCLE + finishedAt) step(w);
    expect(altar.delivered).toEqual([3]);
    expect(w.events.filter((e) => e.kind === 'altar_filled').map((e) => e.tick)).toEqual([finishedAt, CYCLE + finishedAt]);
  });

  it("an altar a day's deliveries can't finish is never finished", () => {
    const { w, altar } = altarWorld(5);
    step(w, [maypole]);
    expect(projectDay(w).finished[altar.id]).toBeUndefined();
    let most = 0;
    while (w.tick <= 10 * CYCLE) {
      step(w);
      most = Math.max(most, altar.delivered[0]!);
    }
    expect(most).toBe(3);
    expect(w.completedAt).toBeNull();
    expect(w.events.some((e) => e.kind === 'altar_filled')).toBe(false);
  });

  it("a finished altar's restock reward puts more goods on every node, from that hop to the day's end", () => {
    const { w, altar } = altarWorld(3, undefined, { salePct: 0, restock: 4 });
    step(w, [maypole]);
    const shrub = w.entities.find((e) => e?.kind === 'node')!;
    const finishedAt = projectDay(w).finished[altar.id]!;
    while (w.tick < finishedAt) step(w);
    const before = shrub.stock;
    step(w);
    expect(shrub.stock).toBe(before + 4);
    // Dawn restores the plain yield (and the groundhog may take one on the same hop).
    while (w.tick <= CYCLE) step(w);
    expect(shrub.stock).toBeLessThanOrEqual(3);
  });

  it("an altar's sale reward raises burrow sale prices for the rest of the reconciled day", () => {
    const w = createWorld({ content, width: 30, height: 20, seed: 1, players: [{ x: 8, y: 10 }, { x: 22, y: 10 }], generateNodes: false });
    w.tick = 1;
    w.ledger = [0, 0];
    w.saleBonus = [0, 0];
    w.saleBoost = 50;
    lay(w, 'flagstone', row(8, 6, 8));
    addWalker(w, 6, 8, 1, 'twig', bit(1));
    step(w);
    // A 15 twig pays 15 + 7 (half, rounded down) to both contributors.
    expect(w.ledger).toEqual([22, 22]);
    expect(w.saleBonus).toEqual([7, 7]);
  });

  it('an altar takes only what it wants in a day', () => {
    const { w } = altarWorld(2);
    step(w, [maypole]);
    const day = projectDay(w);
    const twig = w.content.goodIndex.get('twig')!;
    const altarId = w.entities.find((e) => e?.kind === 'altar')!.id;
    expect(day.offerings[altarId]!.map((hops) => hops.length)).toEqual([2]);
    expect(day.altarSales[0]![twig]).toBe(2);
  });

  it('a wanted delivery pays its value plus the altar bonus, which the content rules set', () => {
    const twigValue = 15;
    for (const [bonus, each] of [
      [20, 18],
      [50, 22], // 22.5, rounded down
      [0, 15],
    ] as const) {
      const { w } = altarWorld(5, bonus);
      step(w, [maypole]);
      const day = projectDay(w);
      expect(day.altarSales[0]![w.content.goodIndex.get('twig')!]).toBe(3);
      expect(day.income[0]).toBe(3 * each);
      expect(each).toBe(Math.floor((twigValue * (100 + bonus)) / 100));
    }
  });

  it('fast-forward matches stepping, for an altar that is finished each day and one that never is', () => {
    for (const count of [3, 5]) {
      const a = altarWorld(count, undefined, { salePct: 10, restock: 2 }).w;
      const b = altarWorld(count, undefined, { salePct: 10, restock: 2 }).w;
      step(a, [maypole]);
      step(b, [maypole]);
      // Completion stops nothing but commands, so a world that completes keeps its days repeating.
      const to = 30 * CYCLE + 7;
      while (a.tick < to) step(a);
      fastForward(b, to);
      expect(b.completedAt).toBe(a.completedAt);
      expect(a.completedAt === null).toBe(count === 5);
      expect(stateHash(b)).toBe(stateHash(a));
    }
  });

  it("a maypole holding up the altar's road cannot come down while the road is there", () => {
    const { w } = altarWorld(5);
    step(w, [maypole]);
    const pole = w.entities.find((e) => e?.kind === 'tower')!;
    expect(applyCommand(w, { type: 'demolish', player: 0, id: pole.id })).toEqual({ ok: false, reason: 'territory_in_use' });
  });
});

describe('shared credit (RULES §1)', () => {
  /** Two players: burrows covering 7..9 and 21..23 (× 9..11). */
  const twoPlayers = () => createWorld({ content, width: 30, height: 20, seed: 1, players: [{ x: 8, y: 10 }, { x: 22, y: 10 }], generateNodes: false });

  it("every contributor, and the burrow's owner, earns a sold good's full value", () => {
    const w = twoPlayers();
    w.tick = 1;
    w.ledger = [0, 0]; // tally sales, as the reconciled day does
    lay(w, 'flagstone', row(8, 6, 8));
    // A twig harvested in player 1's territory, sold at player 0's burrow.
    addWalker(w, 6, 8, 1, 'twig', bit(1));
    step(w);
    expect(w.ledger).toEqual([15, 15]);
  });

  it('a crafted good belongs to everyone whose goods went in, and to the workshop owner', () => {
    const w = twoPlayers();
    w.tick = 1;
    expect(applyCommand(w, { type: 'build', player: 0, building: 'workshop_small', x: 6, y: 6, rot: 0 })).toEqual({ ok: true });
    const ws = w.entities.find((e) => e?.kind === 'workshop')!;
    applyCommand(w, { type: 'setRecipe', player: 0, id: ws.id, recipe: 'mulch' });
    ws.slots[0] = w.content.goodIndex.get('twig')!;
    ws.slotBy[0] = bit(1);
    ws.slots[1] = w.content.goodIndex.get('clover')!;
    ws.slotBy[1] = bit(1);
    step(w);
    expect(ws.output).toBe(w.content.goodIndex.get('mulch'));
    expect(ws.outputBy).toBe(bit(0) | bit(1));
    expect(ws.slotBy).toEqual([0, 0, 0]);
  });

  it('frozen nodes yield nothing', () => {
    const w = twoPlayers();
    w.tick = 1;
    // (15,1) is beyond both territories.
    expect(w.owner[tileIndex(w, 15, 1)]).toBe(NONE);
    placeNode(w, 'shrub', 15, 1);
    lay(w, 'flagstone', row(2, 13, 16));
    const k = addWalker(w, 13, 2, 1);
    for (let t = 0; t < 3; t++) step(w);
    expect(k.carry).toBe(NONE);
  });
});
