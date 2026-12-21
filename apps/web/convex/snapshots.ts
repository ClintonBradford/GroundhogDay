import { v } from 'convex/values';
import { advance as advanceWorld, fastForward, fromSnapshot, stateHash, toSnapshot, type Command, type Scheduled } from '@groundhog/sim';
import { internal } from './_generated/api';
import { internalAction, internalMutation, internalQuery, query } from './_generated/server';
import { content, cycleHops, SNAPSHOT_EVERY_CYCLES, tickAt } from './game';

export const latest = query({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    return await ctx.db
      .query('snapshots')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
      .order('desc')
      .first();
  },
});

export const loadForAdvance = internalQuery({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const world = await ctx.db.get('worlds', worldId);
    const snapshot = await ctx.db
      .query('snapshots')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
      .order('desc')
      .first();
    if (!world || !snapshot) return null;
    const commands = await ctx.db
      .query('commands')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).gte('tick', snapshot.tick))
      .take(10_000);
    return { world, snapshot, commands: commands.map((c) => ({ tick: c.tick, seq: c.seq, cmd: c.cmd as Command })) };
  },
});

export const save = internalMutation({
  args: { worldId: v.id('worlds'), tick: v.number(), hash: v.number(), data: v.string(), completedAt: v.union(v.number(), v.null()) },
  handler: async (ctx, { completedAt, ...args }) => {
    await ctx.db.insert('snapshots', args);
    if (completedAt !== null) await ctx.db.patch('worlds', args.worldId, { completedAt });
    // Keep the three most recent.
    const old = await ctx.db
      .query('snapshots')
      .withIndex('by_world_tick', (q) => q.eq('worldId', args.worldId))
      .order('desc')
      .take(10);
    for (const s of old.slice(3)) await ctx.db.delete('snapshots', s._id);
  },
});

/**
 * Advance the authoritative state to the latest cycle boundary and store a snapshot, then reschedule.
 * Commands are always scheduled in the future, so none can arrive for a tick this snapshot already covers.
 */
export const advance = internalAction({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const loaded = await ctx.runQuery(internal.snapshots.loadForAdvance, { worldId });
    if (!loaded) return;
    const { world, snapshot, commands } = loaded;
    const target = Math.floor(tickAt(world, Date.now()) / cycleHops) * cycleHops;
    if (target > snapshot.tick) {
      const w = fromSnapshot(content, JSON.parse(snapshot.data));
      const log: Scheduled[] = commands.filter((c) => c.tick < target);
      const lastCommandTick = log.length ? log[log.length - 1]!.tick + 1 : w.tick;
      advanceWorld(w, log, Math.min(target, lastCommandTick));
      fastForward(w, target);
      await ctx.runMutation(internal.snapshots.save, {
        worldId,
        tick: w.tick,
        hash: stateHash(w),
        data: JSON.stringify(toSnapshot(w)),
        completedAt: w.completedAt,
      });
      // A finished world never changes again, so it needs no more snapshots.
      if (w.completedAt !== null) return;
    }
    const next = world.startedAt + (target + SNAPSHOT_EVERY_CYCLES * cycleHops) * world.hopMs;
    await ctx.scheduler.runAt(next, internal.snapshots.advance, { worldId });
  },
});
