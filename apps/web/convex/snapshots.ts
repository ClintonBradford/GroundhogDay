import { v } from 'convex/values';
import {
  fastForward,
  fromSnapshot,
  packSnapshot,
  replay,
  SIM_RULES,
  stateHash,
  toSnapshot,
  unpackSnapshot,
  type Command,
  type Scheduled,
  type World,
} from '@groundhog/sim';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalAction, internalMutation, internalQuery, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { commandsAfter, cursor } from './commands';
import { contentOf, cycleHops, snapshotTarget } from './game';
import { scheduleSnapshot } from './schedule';

/** Commands read per query while advancing. At a few KB each at most, a page stays well inside the read limit. */
const LOAD_PAGE = 500;
/** `save` recounts the commands in this much real time before the snapshot tick (see SNAPSHOT_MARGIN_MS). */
export const RECHECK_MS = 15_000;
/** Most commands that recount may read; a stretch busier than this is retried rather than trusted. */
export const RECHECK_LIMIT = 2000;
/** How far ahead a snapshot predicts completion, in cycles (game days); a year of them is about 10 real hours. */
const PREDICT_CYCLES = 365;
/** Snapshots kept per world. Commands older than the oldest of them are pruned. */
const KEEP_SNAPSHOTS = 3;
/** Commands deleted per mutation while pruning. */
const PRUNE_BATCH = 500;

/** The world's newest snapshot, without its state. */
async function newest(ctx: QueryCtx, worldId: Id<'worlds'>) {
  return await ctx.db
    .query('snapshots')
    .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
    .order('desc')
    .first();
}

/** The world's newest snapshot, with its state. */
async function newestWithData(ctx: QueryCtx, worldId: Id<'worlds'>) {
  const s = await newest(ctx, worldId);
  if (!s) return null;
  const data = s.dataId ? (await ctx.db.get('snapshotData', s.dataId))?.data : s.data;
  if (data === undefined) throw new Error(`snapshot ${s._id} has no data`);
  return { tick: s.tick, hash: s.hash, data };
}

/** A world's state as `insertSnapshot` takes it. */
export function pack(w: World) {
  return { tick: w.tick, hash: stateHash(w), data: packSnapshot(w.content.src, toSnapshot(w)) };
}

export async function insertSnapshot(ctx: MutationCtx, worldId: Id<'worlds'>, { tick, hash, data }: { tick: number; hash: number; data: string }) {
  const dataId = await ctx.db.insert('snapshotData', { data });
  await ctx.db.insert('snapshots', { worldId, tick, hash, dataId });
}

export async function deleteSnapshot(ctx: MutationCtx, s: Doc<'snapshots'>) {
  if (s.dataId) await ctx.db.delete('snapshotData', s.dataId);
  await ctx.db.delete('snapshots', s._id);
}

/** The newest snapshot in full, to load a world from. Too big to subscribe to: follow `latestHash` instead. */
export const latest = query({
  args: {
    worldId: v.id('worlds'),
    /** Whether the caller can read packed snapshots. Pages from before they existed don't say, and get plain ones. */
    packed: v.optional(v.boolean()),
  },
  handler: async (ctx, { worldId, packed }) => {
    const s = await newestWithData(ctx, worldId);
    if (!s || packed) return s;
    const world = await ctx.db.get('worlds', worldId);
    return world && { ...s, data: JSON.stringify(unpackSnapshot(contentOf(world), s.data)) };
  },
});

/**
 * The newest snapshot's tick and hash, for clients to check their own state against, and the simulation rules in
 * force: an open page has others once a deploy changes them, and then its state can't be expected to match.
 */
export const latestHash = query({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const s = await newest(ctx, worldId);
    return s && { tick: s.tick, hash: s.hash, rules: SIM_RULES };
  },
});

export const loadForAdvance = internalQuery({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const world = await ctx.db.get('worlds', worldId);
    const snapshot = await newestWithData(ctx, worldId);
    if (!world || !snapshot) return null;
    return { world, snapshot };
  },
});

export const commandPage = internalQuery({
  args: { worldId: v.id('worlds'), after: cursor, beforeTick: v.number() },
  handler: async (ctx, { worldId, after, beforeTick }) => {
    const rows = await commandsAfter(ctx, worldId, after, LOAD_PAGE, beforeTick);
    return rows.map((c) => ({ tick: c.tick, seq: c.seq, cmd: c.cmd as Command }));
  },
});

/**
 * Take an authoritative snapshot at the latest settled cycle boundary. Runs only when activity scheduled it
 * (schedule.ts): a quiet world needs none, because its latest snapshot plus a fast-forward gives its state
 * exactly. Commands are read a page at a time and applied as they arrive, so memory stays bounded, and the
 * gaps between them are fast-forwarded, so the first command after a long quiet spell is cheap too.
 */
export const advance = internalAction({
  // `due` is absent only on jobs scheduled by older code, which are dropped.
  args: { worldId: v.id('worlds'), due: v.optional(v.number()) },
  handler: async (ctx, { worldId, due }) => {
    const loaded = await ctx.runQuery(internal.snapshots.loadForAdvance, { worldId });
    if (!loaded || due === undefined || loaded.world.snapshotDue !== due) return;
    const { world, snapshot } = loaded;
    const target = snapshotTarget(world, Date.now());
    if (target <= snapshot.tick) {
      await ctx.runMutation(internal.snapshots.save, { worldId, due, snapshot: null });
      return;
    }

    const content = contentOf(world);
    const w = fromSnapshot(content, unpackSnapshot(content, snapshot.data));
    const recheckFrom = Math.max(snapshot.tick, target - Math.ceil(RECHECK_MS / world.hopMs));
    let recent = 0;
    let after = { tick: snapshot.tick, seq: -1 };
    // Commands for the tick the last page ended on: the next page may hold more for the same tick.
    let carry: Scheduled[] = [];
    for (;;) {
      const page = await ctx.runQuery(internal.snapshots.commandPage, { worldId, after, beforeTick: target });
      for (const c of page) if (c.tick >= recheckFrom) recent++;
      const batch = [...carry, ...page];
      if (page.length < LOAD_PAGE) {
        replay(w, batch, target);
        break;
      }
      const last = page[page.length - 1]!;
      replay(w, batch, last.tick);
      carry = batch.filter((c) => c.tick === last.tick);
      after = { tick: last.tick, seq: last.seq };
    }

    // With no further commands the world is fully determined, so completion can be predicted now.
    let completesAt = w.completedAt;
    if (completesAt === null) {
      const ahead = fromSnapshot(content, toSnapshot(w));
      fastForward(ahead, target + PREDICT_CYCLES * cycleHops(world));
      completesAt = ahead.completedAt;
    }

    await ctx.runMutation(internal.snapshots.save, {
      worldId,
      due,
      snapshot: {
        ...pack(w),
        completedAt: w.completedAt,
        completesAt,
        predictedBy: SIM_RULES,
        recheckFrom,
        recent,
      },
    });
  },
});

/**
 * Store a snapshot (if any) and settle what happens next: another snapshot if commands kept coming,
 * otherwise none until the next command. Refuses the snapshot if the recount of its last stretch disagrees
 * with what advance replayed, which would mean a command committed late; it then tries again shortly.
 */
export const save = internalMutation({
  args: {
    worldId: v.id('worlds'),
    due: v.number(),
    snapshot: v.union(
      v.null(),
      v.object({
        tick: v.number(),
        hash: v.number(),
        data: v.string(),
        completedAt: v.union(v.number(), v.null()),
        completesAt: v.union(v.number(), v.null()),
        // Absent from an `advance` that a deploy caught halfway.
        predictedBy: v.optional(v.number()),
        recheckFrom: v.number(),
        recent: v.number(),
      }),
    ),
  },
  handler: async (ctx, { worldId, due, snapshot }) => {
    const world = await ctx.db.get('worlds', worldId);
    // Deleted meanwhile, or superseded by a fresh job after this one was presumed failed.
    if (!world || world.snapshotDue !== due) return;

    if (snapshot) {
      const { tick, recheckFrom, recent } = snapshot;
      const again = await ctx.db
        .query('commands')
        .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).gte('tick', recheckFrom).lt('tick', tick))
        .take(RECHECK_LIMIT);
      if (again.length >= RECHECK_LIMIT || again.length !== recent) {
        console.warn(`snapshot at tick ${tick} refused: its last stretch had ${again.length} commands, not ${recent}`);
        const retry = await scheduleSnapshot(ctx, world, tick, Date.now() + 5000);
        await ctx.db.patch('worlds', worldId, { snapshotDue: retry });
        return;
      }
      await insertSnapshot(ctx, worldId, snapshot);
      const kept = await ctx.db
        .query('snapshots')
        .withIndex('by_world_tick', (q) => q.eq('worldId', worldId))
        .order('desc')
        .take(KEEP_SNAPSHOTS + 10);
      for (const s of kept.slice(KEEP_SNAPSHOTS)) await deleteSnapshot(ctx, s);
      await pruneBefore(ctx, worldId, kept[Math.min(KEEP_SNAPSHOTS, kept.length) - 1]!.tick);
    }

    // Commands still to be covered (submitted while this ran) keep snapshots coming; otherwise stop.
    const covered = snapshot?.tick ?? (await latestTick(ctx, worldId));
    // Look only at the first of them. Reading as far as the newest would conflict with every command sent
    // meanwhile, and while someone is building that is enough to fail this mutation on every retry.
    const next = await ctx.db
      .query('commands')
      .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).gte('tick', covered))
      .first();
    const snapshotDue = next ? await scheduleSnapshot(ctx, world, next.tick) : undefined;
    // The prediction assumed no more commands, so it only stands if none takes effect in time to change it.
    const completesAt = snapshot?.completesAt ?? undefined;
    const stands = completesAt !== undefined && (!next || next.tick > completesAt);
    await ctx.db.patch('worlds', worldId, {
      snapshotDue,
      ...(snapshot && {
        completedAt: snapshot.completedAt ?? undefined,
        completesAt: stands ? completesAt : undefined,
        predictedBy: stands ? snapshot.predictedBy : undefined,
      }),
    });
  },
});

async function latestTick(ctx: MutationCtx, worldId: Id<'worlds'>) {
  return (await newest(ctx, worldId))?.tick ?? 0;
}

/** Delete commands before `tick` (no kept snapshot needs them), a batch now and the rest in follow-ups. */
async function pruneBefore(ctx: MutationCtx, worldId: Id<'worlds'>, tick: number) {
  const old = await ctx.db
    .query('commands')
    .withIndex('by_world_tick', (q) => q.eq('worldId', worldId).lt('tick', tick))
    .take(PRUNE_BATCH);
  for (const c of old) await ctx.db.delete('commands', c._id);
  if (old.length >= PRUNE_BATCH) await ctx.scheduler.runAfter(0, internal.snapshots.prune, { worldId, beforeTick: tick });
}

export const prune = internalMutation({
  args: { worldId: v.id('worlds'), beforeTick: v.number() },
  handler: async (ctx, { worldId, beforeTick }) => pruneBefore(ctx, worldId, beforeTick),
});
