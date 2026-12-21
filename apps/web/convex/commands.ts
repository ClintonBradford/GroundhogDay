import { ConvexError, v } from 'convex/values';
import { MAX_REBUILD, type Command } from '@groundhog/sim';
import { mutation, query } from './_generated/server';
import { INPUT_DELAY_MS, tickAt } from './game';
import { commandArgs } from './validators';

/**
 * Accept a command into the world's log. The server only orders and schedules it: a tick slightly in the
 * future and the next sequence number. Whether it succeeds (territory, space, money) is decided by the
 * simulation when it takes effect, identically on every client (docs/PLAN.md, Conflict resolution).
 */
export const submit = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), cmd: commandArgs },
  handler: async (ctx, { worldId, sessionId, cmd }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) throw new ConvexError('No such world');
    const player = await ctx.db
      .query('players')
      .withIndex('by_session', (q) => q.eq('sessionId', sessionId).eq('worldId', worldId))
      .unique();
    if (!player) throw new ConvexError('Join the world first');
    if ((cmd.type === 'build' || cmd.type === 'move') && ![0, 1, 2, 3].includes(cmd.rot)) throw new ConvexError('rot must be 0–3');
    if (cmd.type === 'rebuild') {
      if (cmd.items.length > MAX_REBUILD) throw new ConvexError(`at most ${MAX_REBUILD} items`);
      if (cmd.items.some((i) => i.kind === 'building' && ![0, 1, 2, 3].includes(i.rot))) throw new ConvexError('rot must be 0–3');
    }

    const tick = tickAt(world, Date.now() + INPUT_DELAY_MS) + 1;
    const seq = world.nextSeq;
    await ctx.db.patch('worlds', worldId, { nextSeq: seq + 1 });
    const stored = { ...cmd, player: player.seat } as Command;
    await ctx.db.insert('commands', { worldId, seq, tick, cmd: stored });
    return { seq, tick };
  },
});

export const PAGE = 256;

/** Commands at or after a tick, in replay order. Clients re-subscribe from a later tick when a page fills. */
export const fromTick = query({
  args: { worldId: v.id('worlds'), fromTick: v.number() },
  handler: async (ctx, { worldId, fromTick }) => {
    const rows = await ctx.db
      .query('commands')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).gte('tick', fromTick))
      .take(PAGE);
    return rows.map((r) => ({ tick: r.tick, seq: r.seq, cmd: r.cmd as Command }));
  },
});
