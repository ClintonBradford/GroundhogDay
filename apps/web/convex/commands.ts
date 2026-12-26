import { ConvexError, v, type Infer } from 'convex/values';
import { MAX_REBUILD, onMap, type Scheduled } from '@groundhog/sim';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type QueryCtx } from './_generated/server';
import { ACTIVITY_RESOLUTION_MS, COMMAND_PAGE, completionTick, contentOf, INPUT_DELAY_MS, seqFor, tickAt } from './game';
import { commandCost, spend } from './limits';
import { needsSnapshot, scheduleSnapshot } from './schedule';
import { commandArgs } from './validators';

type ClientCommand = Infer<typeof commandArgs>;

/**
 * Structural checks on a command before it enters the log. Every client replays the log, so anything that
 * could make the simulation misbehave (positions off the map, huge numbers, unknown or oversized names) is
 * refused here. Whether a well-formed command succeeds (territory, space, money) is still decided by the
 * simulation when it takes effect.
 */
function check(world: Doc<'worlds'>, cmd: ClientCommand) {
  const content = contentOf(world);
  const fail = (msg: string) => {
    throw new ConvexError(msg);
  };
  const tile = (x: number, y: number) => onMap(world, x, y) || fail('x and y must be a tile on the map');
  const rot = (r: number) => [0, 1, 2, 3].includes(r) || fail('rot must be 0–3');
  const id = (n: number) => (Number.isSafeInteger(n) && n >= 0) || fail('id must be a whole number');
  const building = (b: string) => content.buildings.some((d) => d.id === b) || fail('unknown building');
  const path = (p: string) => content.paths.some((d) => d.id === p) || fail('unknown path');
  const recipe = (r: string | null) => r === null || content.recipes.some((d) => d.id === r) || fail('unknown recipe');
  switch (cmd.type) {
    case 'build':
      return tile(cmd.x, cmd.y) && rot(cmd.rot) && building(cmd.building);
    case 'move':
      return id(cmd.id) && tile(cmd.x, cmd.y) && rot(cmd.rot);
    case 'path':
      return tile(cmd.x, cmd.y) && (cmd.path === null || path(cmd.path));
    case 'demolish':
      return id(cmd.id);
    case 'setRecipe':
      return id(cmd.id) && recipe(cmd.recipe);
    case 'clear':
      return true;
    case 'rebuild':
      if (cmd.items.length > MAX_REBUILD) fail(`at most ${MAX_REBUILD} items`);
      for (const i of cmd.items) {
        tile(i.x, i.y);
        if (i.kind === 'path') path(i.path);
        else {
          rot(i.rot);
          building(i.building);
          recipe(i.recipe);
        }
      }
      return true;
  }
}

/**
 * Accept a command into the world's log. The server only orders and schedules it: a tick slightly in the
 * future, and a seq from the player's own counter and the seats' rotating priority. Whether it succeeds
 * (territory, space, money) is decided by the simulation when it takes effect, identically on every client
 * (docs/PLAN.md, Conflict resolution).
 *
 * Only the player's own row is written on every command, so players never conflict with each other. It also
 * holds their command allowance (limits.ts). The world row is written only to schedule a snapshot when none
 * is pending, to drop a completion prediction the command may change, and hourly to record activity.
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
    check(world, cmd);

    const now = Date.now();
    const tick = tickAt(world, now + INPUT_DELAY_MS) + 1;
    // The simulation ignores commands once the world is complete, so don't store them or take snapshots for
    // them. A prediction still standing at its own tick has come true: nothing arrived in time to change it.
    const completedAt = completionTick(world);
    if (completedAt !== undefined && tick > completedAt) throw new ConvexError('This world is complete');
    const playerSeq = player.nextSeq ?? 0;
    await ctx.db.patch('players', player._id, { nextSeq: playerSeq + 1, ...spend(player, commandCost(cmd), now) });
    const seq = seqFor(world, player.seat, tick, playerSeq);
    await ctx.db.insert('commands', { worldId, seq, tick, cmd: { ...cmd, player: player.seat } });

    // Snapshots follow activity: the first command after one schedules the next (schedule.ts).
    const snapshotDue = needsSnapshot(world, now) ? await scheduleSnapshot(ctx, world, tick) : undefined;
    const lastActiveAt = now - (world.lastActiveAt ?? 0) > ACTIVITY_RESOLUTION_MS ? now : undefined;
    // This command may change when the world completes. The next snapshot predicts again.
    const mayChangeCompletion = world.completesAt !== undefined;
    if (snapshotDue !== undefined || lastActiveAt !== undefined || mayChangeCompletion)
      await ctx.db.patch('worlds', worldId, {
        ...(snapshotDue !== undefined && { snapshotDue }),
        ...(lastActiveAt !== undefined && { lastActiveAt }),
        ...(mayChangeCompletion && { completesAt: undefined }),
      });
    return { seq, tick };
  },
});

/** A position in replay order: commands sort by tick, then seq. */
export const cursor = v.object({ tick: v.number(), seq: v.number() });

/**
 * Up to `limit` commands after `after` in replay order, with ticks below `beforeTick`. Paging by (tick, seq)
 * rather than tick alone always makes progress, however many commands share a tick.
 */
export async function commandsAfter(
  ctx: QueryCtx,
  worldId: Id<'worlds'>,
  after: { tick: number; seq: number },
  limit: number,
  beforeTick = Infinity,
) {
  if (after.tick >= beforeTick) return [];
  const same = await ctx.db
    .query('commands')
    .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).eq('tick', after.tick).gt('seq', after.seq))
    .take(limit);
  if (same.length >= limit) return same;
  const later = await ctx.db
    .query('commands')
    .withIndex('by_world_tick', (q) => {
      const from = q.eq('worldId', worldId).gt('tick', after.tick);
      return beforeTick === Infinity ? from : from.lt('tick', beforeTick);
    })
    .take(limit - same.length);
  return [...same, ...later];
}

/** A stored command as the simulation takes it. */
export const scheduled = ({ tick, seq, cmd }: Doc<'commands'>): Scheduled => ({ tick, seq, cmd });

/**
 * Up to `limit` commands after a cursor, in replay order. Start from { tick: snapshot tick, seq: -1 }; when a
 * page fills, clients also subscribe from its last row (src/game/command-feed.ts).
 */
export const after = query({
  args: { worldId: v.id('worlds'), after: cursor, limit: v.optional(v.number()) },
  handler: async (ctx, { worldId, after, limit = COMMAND_PAGE }) => {
    if (!Number.isInteger(limit) || limit < 1 || limit > COMMAND_PAGE) throw new ConvexError(`limit must be 1–${COMMAND_PAGE}`);
    return (await commandsAfter(ctx, worldId, after, limit)).map(scheduled);
  },
});
