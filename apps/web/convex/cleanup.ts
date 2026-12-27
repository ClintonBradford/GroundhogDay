import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { WORLD_TTL_MS } from './game';
import { deleteSnapshot } from './snapshots';

/** Worlds looked at per run; a full batch schedules another straight away. */
const REAP_BATCH = 25;
/** Rows deleted per mutation while clearing one world's data. */
const DELETE_BATCH = 500;

/**
 * Delete worlds with no commands or visits for WORLD_TTL_MS, finished or not (RULES §2). Run daily by
 * crons.ts. For tests, `ttlMs` overrides the age and `only` limits it to one world.
 */
export const reap = internalMutation({
  args: { ttlMs: v.optional(v.number()), only: v.optional(v.id('worlds')) },
  handler: async (ctx, { ttlMs, only }) => {
    const cutoff = Date.now() - (ttlMs ?? WORLD_TTL_MS);
    if (only) {
      const world = await ctx.db.get('worlds', only);
      if (world && (await lastActivity(ctx, world)) <= cutoff) await deleteWorld(ctx, world);
      return;
    }
    // Worlds from before lastActiveAt existed have none; they are judged by their newest command.
    const legacy = await ctx.db
      .query('worlds')
      .withIndex('by_last_active', (q) => q.eq('lastActiveAt', undefined))
      .take(REAP_BATCH);
    const stale = await ctx.db
      .query('worlds')
      .withIndex('by_last_active', (q) => q.gt('lastActiveAt', 0).lt('lastActiveAt', cutoff))
      .take(REAP_BATCH);
    for (const world of [...legacy, ...stale]) {
      const last = await lastActivity(ctx, world);
      if (last > cutoff) await ctx.db.patch('worlds', world._id, { lastActiveAt: last });
      else await deleteWorld(ctx, world);
    }
    if (legacy.length >= REAP_BATCH || stale.length >= REAP_BATCH) await ctx.scheduler.runAfter(0, internal.cleanup.reap, { ttlMs });
  },
});

/** The latest of the recorded activity and the newest command, which may be up to an hour newer. */
async function lastActivity(ctx: MutationCtx, world: Doc<'worlds'>) {
  const newest = await ctx.db
    .query('commands')
    .withIndex('by_world_tick', (q) => q.eq('worldId', world._id))
    .order('desc')
    .first();
  return Math.max(world.lastActiveAt ?? world._creationTime, newest?._creationTime ?? 0);
}

/** Remove the world at once (its page then says it is gone) with what was said in it, and its commands, snapshots and seats in batches. */
async function deleteWorld(ctx: MutationCtx, world: Doc<'worlds'>) {
  const worldId = world._id;
  await ctx.db.delete('worlds', worldId);
  if (world.chatId) await ctx.db.delete('chats', world.chatId);
  await ctx.scheduler.runAfter(0, internal.cleanup.deleteWorldData, { worldId });
}

export const deleteWorldData = internalMutation({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const commands = await ctx.db
      .query('commands')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
      .take(DELETE_BATCH);
    for (const c of commands) await ctx.db.delete('commands', c._id);
    if (commands.length >= DELETE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.cleanup.deleteWorldData, { worldId });
      return;
    }
    const snapshots = await ctx.db
      .query('snapshots')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
      .collect();
    for (const s of snapshots) await deleteSnapshot(ctx, s);
    const players = await ctx.db
      .query('players')
      .withIndex('by_world', (q) => q.eq('worldId', worldId))
      .collect();
    for (const p of players) await ctx.db.delete('players', p._id);
    const pings = await ctx.db
      .query('pings')
      .withIndex('by_world', (q) => q.eq('worldId', worldId))
      .collect();
    for (const p of pings) await ctx.db.delete('pings', p._id);
  },
});
