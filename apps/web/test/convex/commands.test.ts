import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_REBUILD } from '@groundhog/sim';
import { api } from '../../convex/_generated/api';
import { COMMAND_PAGE as PAGE, INPUT_DELAY_MS, seqFor, tickAt } from '../../convex/game';
import { allowGuests, backend, newWorld, refusal, restore, type Backend } from './setup.ts';

beforeEach(allowGuests);
afterEach(restore);

const path = (x = 11, y = 11) => ({ type: 'path' as const, x, y, path: 'dirt' });

async function seated(t: Backend) {
  const worldId = await newWorld(t, { seats: 2 });
  await t.mutation(api.worlds.join, { worldId, sessionId: 'ann', name: 'Ann' });
  await t.mutation(api.worlds.join, { worldId, sessionId: 'bob', name: 'Bob' });
  const world = (await t.query(api.worlds.get, { worldId }))!;
  return { worldId, world };
}

describe('commands.submit', () => {
  it('needs a seat in that world', async () => {
    const t = backend();
    const { worldId } = await seated(t);
    const other = await newWorld(t);
    await t.mutation(api.worlds.join, { worldId: other, sessionId: 'cat', name: 'Cat' });
    for (const sessionId of ['nobody', 'cat', ''])
      expect(await refusal(t.mutation(api.commands.submit, { worldId, sessionId, cmd: path() }))).toBe('You have no seat in this world');
  });

  it("records the caller's own seat as the player, and won't take one from the client", async () => {
    const t = backend();
    const { worldId } = await seated(t);
    await t.mutation(api.commands.submit, { worldId, sessionId: 'bob', cmd: path() });
    const rows = await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } });
    expect(rows.map((r) => r.cmd.player)).toEqual([1]);
    const forged = { ...path(), player: 0 } as ReturnType<typeof path>;
    await expect(t.mutation(api.commands.submit, { worldId, sessionId: 'bob', cmd: forged })).rejects.toThrow(/player/);
  });

  it('refuses malformed commands before they reach the log', async () => {
    const t = backend();
    const { worldId } = await seated(t);
    const cases = [
      [path(-1, 0), /tile on the map/],
      [path(52, 0), /tile on the map/],
      [path(1.5, 0), /tile on the map/],
      [path(NaN, 0), /tile on the map/],
      [{ type: 'path', x: 1, y: 1, path: 'motorway' }, /unknown path/],
      [{ type: 'build', building: 'castle', x: 1, y: 1, rot: 0 }, /unknown building/],
      [{ type: 'build', building: 'home', x: 1, y: 1, rot: 4 }, /rot must be/],
      [{ type: 'demolish', id: -1 }, /whole number/],
      [{ type: 'setRecipe', id: 1, recipe: 'gold' }, /unknown recipe/],
      [{ type: 'rebuild', items: Array.from({ length: MAX_REBUILD + 1 }, () => ({ kind: 'path', x: 1, y: 1, path: 'dirt' })) }, /at most/],
      [{ type: 'rebuild', items: [{ kind: 'path', x: 1, y: 99, path: 'dirt' }] }, /tile on the map/],
    ] as const;
    for (const [cmd, message] of cases)
      expect(await refusal(t.mutation(api.commands.submit, { worldId, sessionId: 'ann', cmd: cmd as ReturnType<typeof path> }))).toMatch(message);
    expect(await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } })).toEqual([]);
  });

  it('schedules a command slightly ahead of the clock', async () => {
    const t = backend();
    const { worldId, world } = await seated(t);
    vi.advanceTimersByTime(12_345);
    const { tick } = await t.mutation(api.commands.submit, { worldId, sessionId: 'ann', cmd: path() });
    expect(tick).toBe(tickAt(world, Date.now() + INPUT_DELAY_MS) + 1);
  });
});

describe('seqFor', () => {
  it('orders a tick by a seat priority that rotates, then by each player in turn, without ties', () => {
    const world = { seats: [0, 1, 2] };
    const firstSeat = (tick: number) => [0, 1, 2].sort((a, b) => seqFor(world, a, tick, 5) - seqFor(world, b, tick, 5))[0];
    expect([0, 1, 2, 3].map(firstSeat)).toEqual([0, 1, 2, 0]);
    for (let tick = 0; tick < 4; tick++) {
      expect(seqFor(world, 1, tick, 6)).toBeGreaterThan(seqFor(world, 1, tick, 5));
      expect(new Set([0, 1, 2].flatMap((seat) => [0, 1, 2 ** 39].map((n) => seqFor(world, seat, tick, n)))).size).toBe(9);
    }
  });
});

describe('commands.after', () => {
  it('pages through the whole log in replay order, even when many commands share a tick', async () => {
    const t = backend();
    const { worldId } = await seated(t);
    const total = PAGE * 2 + 10;
    await t.run(async (ctx) => {
      for (let i = 0; i < total; i++)
        await ctx.db.insert('commands', { worldId, tick: i < 5 ? 1 : i < total - 5 ? 2 : 3, seq: i, cmd: { ...path(), player: 0 } });
    });
    const seen: number[] = [];
    let after = { tick: 0, seq: -1 };
    for (;;) {
      const rows = await t.query(api.commands.after, { worldId, after });
      seen.push(...rows.map((r) => r.seq));
      if (rows.length < PAGE) break;
      const last = rows[rows.length - 1]!;
      after = { tick: last.tick, seq: last.seq };
    }
    expect(seen).toEqual(Array.from({ length: total }, (_, i) => i));

    const page = (limit: number) => t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 }, limit });
    expect((await page(7)).map((r) => r.seq)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const limit of [0, -1, 1.5, PAGE + 1, Infinity]) expect(await refusal(page(limit))).toMatch(/limit must be/);
  });
});
