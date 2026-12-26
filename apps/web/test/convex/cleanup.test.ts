import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { WORLD_TTL_MS } from '../../convex/game';
import { allowGuests, backend, newWorld, restore, type Backend } from './setup.ts';

beforeEach(allowGuests);
afterEach(restore);

const TABLES = ['worlds', 'players', 'commands', 'snapshots', 'snapshotData'] as const;
const counts = (t: Backend) =>
  t.run(async (ctx) => Object.fromEntries(await Promise.all(TABLES.map(async (table) => [table, (await ctx.db.query(table).collect()).length]))));

async function playedWorld(t: Backend) {
  const worldId = await newWorld(t, { seats: 1 });
  await t.mutation(api.worlds.join, { worldId, sessionId: `s-${worldId}`, name: 'Ann' });
  return worldId;
}
const fill = (t: Backend, worldId: Id<'worlds'>, n: number) =>
  t.run(async (ctx) => {
    for (let i = 0; i < n; i++) await ctx.db.insert('commands', { worldId, tick: 1, seq: i, cmd: { type: 'clear', player: 0 } });
  });
const reap = async (t: Backend) => {
  await t.mutation(internal.cleanup.reap, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
};

describe('cleanup.reap', () => {
  it('clears a world left alone for a week with everything in it, and no other', async () => {
    const t = backend();
    const old = await playedWorld(t);
    await fill(t, old, 1200); // more than one batch
    // A margin, because the mock backend spaces out the creation times of rows made in one go.
    vi.advanceTimersByTime(WORLD_TTL_MS + 60_000);
    const recent = await playedWorld(t);
    await reap(t);
    expect(await t.query(api.worlds.get, { worldId: old })).toBeNull();
    expect(await t.query(api.worlds.get, { worldId: recent })).not.toBeNull();
    expect(await counts(t)).toEqual({ worlds: 1, players: 1, commands: 0, snapshots: 1, snapshotData: 1 });
  });

  it('spares a world whose newest command is more recent than its recorded activity', async () => {
    const t = backend();
    const worldId = await playedWorld(t);
    vi.advanceTimersByTime(WORLD_TTL_MS - 1000);
    await fill(t, worldId, 1);
    const commandAt = Date.now();
    vi.advanceTimersByTime(2000);
    await reap(t);
    const world = await t.run(async (ctx) => ctx.db.get('worlds', worldId));
    expect(world!.lastActiveAt).toBeGreaterThanOrEqual(commandAt);
  });

  it('judges worlds from before activity was recorded by their age', async () => {
    const t = backend();
    const worldId = await playedWorld(t);
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { lastActiveAt: undefined }));
    await reap(t);
    expect(await t.query(api.worlds.get, { worldId })).not.toBeNull();
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { lastActiveAt: undefined }));
    vi.advanceTimersByTime(WORLD_TTL_MS + 1);
    await reap(t);
    expect(await counts(t)).toEqual({ worlds: 0, players: 0, commands: 0, snapshots: 0, snapshotData: 0 });
  });
});
