import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_REBUILD } from '@groundhog/sim';
import { api } from '../../convex/_generated/api';
import { layoutFor, MAX_SEATS } from '../../convex/game';
import { COMMAND_BURST, COMMAND_RATE, commandCost, spend } from '../../convex/limits';
import { RECHECK_LIMIT, RECHECK_MS } from '../../convex/snapshots';
import { allowGuests, backend, newWorld, refusal, restore } from './setup.ts';

beforeEach(allowGuests);
afterEach(restore);

describe('the command allowance', () => {
  it('allows a burst, then a steady rate', () => {
    let player: { tokens?: number; tokensAt?: number } = {};
    for (let i = 0; i < COMMAND_BURST; i++) player = spend(player, 1, 1000);
    expect(() => spend(player, 1, 1000)).toThrow(/Too many commands/);
    player = spend(player, COMMAND_RATE, 2000);
    expect(() => spend(player, 1, 2000)).toThrow();
  });

  it('refills no further than a full burst, and ignores a clock that steps back', () => {
    expect(spend({ tokens: 0, tokensAt: 0 }, 1, 1e12).tokens).toBe(COMMAND_BURST - 1);
    expect(spend({ tokens: 5, tokensAt: 1000 }, 1, 0).tokens).toBe(4);
  });

  it('covers undoing a clear of a whole map in one go', () => {
    const { width, height } = layoutFor(1);
    const rebuilds = Math.ceil((width * height) / MAX_REBUILD);
    expect(rebuilds * commandCost({ type: 'rebuild', items: Array(MAX_REBUILD).fill(0) })).toBeLessThanOrEqual(COMMAND_BURST);
  });

  it("keeps a full world's players, all flooding at once, below what a snapshot can recount", () => {
    expect(MAX_SEATS * (COMMAND_BURST + (COMMAND_RATE * RECHECK_MS) / 1000)).toBeLessThan(RECHECK_LIMIT);
  });

  it('applies to each player separately', async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 2 });
    const send = (sessionId: string) => t.mutation(api.commands.submit, { worldId, sessionId, cmd: { type: 'path', x: 11, y: 11, path: 'dirt' } });
    for (const sessionId of ['ann', 'bob']) await t.mutation(api.worlds.join, { worldId, sessionId, name: sessionId });
    await t.run(async (ctx) => {
      const ann = await ctx.db.query('players').withIndex('by_session', (q) => q.eq('sessionId', 'ann')).first();
      await ctx.db.patch('players', ann!._id, { tokens: 0, tokensAt: Date.now() });
    });
    expect(await refusal(send('ann'))).toMatch(/Too many commands/);
    await send('bob');
    vi.advanceTimersByTime(1000);
    await send('ann');
  });
});
