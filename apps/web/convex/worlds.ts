import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import { createWorld, SIM_RULES } from '@groundhog/sim';
import type { Doc, Id } from './_generated/dataModel';
import { env, mutation, query, type QueryCtx } from './_generated/server';
import { ACTIVITY_RESOLUTION_MS, completionTick, contentId, contentOf, DEFAULT_HOP_MS, layoutFor, MAX_SEATS, NEW_WORLD_CONTENT } from './game';
import { MAX_SESSION_ID, UNUSED_SEAT_MS } from './limits';
import { insertSnapshot, pack } from './snapshots';

/** At most this many worlds may be created in any one minute, by everyone together: a backstop. */
const CREATE_PER_MINUTE = 60;
/** At most this many worlds may be created by one signed-in player in any one hour. */
const CREATE_PER_HOUR_EACH = 5;
/** Worlds shown in each of the lobby's lists. */
const LIST_LENGTH = 20;

export const create = mutation({
  args: {
    name: v.string(),
    seats: v.number(),
    /** Show it to everyone in the lobby. Unless this is set, only people given its link can find it. */
    listed: v.optional(v.boolean()),
    /**
     * Hop length in ms; shorter than normal is useful for testing. A fast world takes snapshots as many times
     * more often, so only test deployments (ANONYMOUS_WORLDS) accept it.
     */
    hopMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim().slice(0, 60) || 'Groundhog world';
    if (!Number.isInteger(args.seats) || args.seats < 1 || args.seats > MAX_SEATS) throw new ConvexError(`seats must be 1–${MAX_SEATS}`);
    if (args.hopMs !== undefined && !Number.isFinite(args.hopMs)) throw new ConvexError('hopMs must be a number');
    if (args.hopMs !== undefined && env.ANONYMOUS_WORLDS !== 'allow') throw new ConvexError('Fast clocks are only for testing');
    const hopMs = Math.min(2000, Math.max(50, args.hopMs ?? DEFAULT_HOP_MS));
    // Creating a world costs server time for as long as it is played, so it needs a Discord sign-in, which
    // makes each player's limit hold; deployments where that can't work may allow it anonymously.
    const userId = await getAuthUserId(ctx);
    if (userId === null && env.ANONYMOUS_WORLDS !== 'allow') throw new ConvexError('Sign in to create a world');
    if (userId !== null) {
      const mine = await ctx.db
        .query('worlds')
        .withIndex('by_creator', (q) => q.eq('createdBy', userId))
        .order('desc')
        .take(CREATE_PER_HOUR_EACH);
      if (mine.length >= CREATE_PER_HOUR_EACH && mine[mine.length - 1]!._creationTime > Date.now() - 3_600_000)
        throw new ConvexError(`You can create at most ${CREATE_PER_HOUR_EACH} worlds an hour`);
    }
    const recent = await ctx.db.query('worlds').order('desc').take(CREATE_PER_MINUTE);
    if (recent.length >= CREATE_PER_MINUTE && recent[recent.length - 1]!._creationTime > Date.now() - 60_000)
      throw new ConvexError('Too many new worlds just now; try again in a minute');
    const seed = Math.floor(Math.random() * 1_000_000) + 1;
    const layout = layoutFor(args.seats);
    const content = NEW_WORLD_CONTENT;
    const world = createWorld({ content: contentOf({ content }), width: layout.width, height: layout.height, seed, players: layout.seats, altars: layout.altars });
    const startedAt = Date.now();
    const worldId = await ctx.db.insert('worlds', {
      name,
      seed,
      width: layout.width,
      height: layout.height,
      seats: layout.seats,
      content,
      startedAt,
      hopMs,
      lastActiveAt: startedAt,
      createdBy: userId ?? undefined,
      listed: args.listed || undefined,
      playerNames: [],
    });
    // The only snapshot until someone acts: with no commands, it and a fast-forward give the world exactly.
    await insertSnapshot(ctx, worldId, pack(world));
    return worldId;
  },
});

/** Whether this is a test deployment, where worlds need no sign-in and may run fast (ANONYMOUS_WORLDS). */
export const anonymousCreate = query({
  args: {},
  handler: async () => env.ANONYMOUS_WORLDS === 'allow',
});

/** A world's players, in seat order. */
async function seated(ctx: QueryCtx, worldId: Id<'worlds'>) {
  return await ctx.db
    .query('players')
    .withIndex('by_world', (q) => q.eq('worldId', worldId))
    .take(MAX_SEATS);
}

/** What the lobby shows of a world. */
async function summary(ctx: QueryCtx, w: Doc<'worlds'>) {
  const names = w.playerNames ?? (await seated(ctx, w._id)).map((p) => p.name);
  // A snapshot predicts completion, so a quiet world shows as complete without being simulated.
  const completeTick = completionTick(w);
  return {
    _id: w._id,
    name: w.name,
    seats: w.seats.length,
    players: names,
    startedAt: w.startedAt,
    // When it is (or will be) complete, in server time. Clients compare it with the clock themselves:
    // a subscribed query doesn't run again just because time passes.
    completeAt: completeTick === undefined ? null : w.startedAt + completeTick * w.hopMs,
  };
}

/** The newest worlds whose creators chose to list them. A world's id is all it takes to join, so no others. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const worlds = await ctx.db
      .query('worlds')
      .withIndex('by_listed', (q) => q.eq('listed', true))
      .order('desc')
      .take(LIST_LENGTH);
    return Promise.all(worlds.map((w) => summary(ctx, w)));
  },
});

/** The caller's own worlds, newest first: those this session has a seat in, and those they created signed in. */
export const mine = query({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    // The index goes by world, not age, so read more than are shown; worlds last a week after their last
    // visit, so few people have this many.
    const seats = await ctx.db
      .query('players')
      .withIndex('by_session', (q) => q.eq('sessionId', sessionId))
      .take(5 * LIST_LENGTH);
    const found = await Promise.all(seats.map((p) => ctx.db.get('worlds', p.worldId)));
    const userId = await getAuthUserId(ctx);
    if (userId !== null)
      found.push(
        ...(await ctx.db
          .query('worlds')
          .withIndex('by_creator', (q) => q.eq('createdBy', userId))
          .order('desc')
          .take(LIST_LENGTH)),
      );
    const worlds = [...new Map(found.filter((w) => w !== null).map((w) => [w._id, w])).values()];
    worlds.sort((a, b) => b._creationTime - a._creationTime);
    return Promise.all(worlds.slice(0, LIST_LENGTH).map((w) => summary(ctx, w)));
  },
});

export const get = query({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) return null;
    const players = await seated(ctx, worldId);
    // Chosen fields only: the row also holds the creator's user id and bookkeeping, which aren't public.
    return {
      name: world.name,
      startedAt: world.startedAt,
      hopMs: world.hopMs,
      seats: world.seats,
      content: contentId(world),
      /** The simulation rules in force. A client with others would see a different world. */
      rules: SIM_RULES,
      players: players.map((p) => ({ seat: p.seat, name: p.name })),
    };
  },
});

/**
 * Take a free seat, or return the seat this session already has. When every seat is taken, one whose player
 * never built anything (UNUSED_SEAT_MS) goes to the newcomer, so that nobody can fill a world just by visiting.
 */
export const join = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), name: v.string() },
  handler: async (ctx, { worldId, sessionId, name }) => {
    if (!sessionId || sessionId.length > MAX_SESSION_ID) throw new ConvexError('Bad session');
    const world = await ctx.db.get('worlds', worldId);
    if (!world) throw new ConvexError('No such world');
    const mine = await ctx.db
      .query('players')
      .withIndex('by_session', (q) => q.eq('sessionId', sessionId).eq('worldId', worldId))
      .unique();
    // A visit counts as activity, keeping the world from being cleared.
    const now = Date.now();
    if (now - (world.lastActiveAt ?? 0) > ACTIVITY_RESOLUTION_MS) await ctx.db.patch('worlds', worldId, { lastActiveAt: now });
    if (mine) return mine.seat;
    const taken = await seated(ctx, worldId);
    let seat = world.seats.findIndex((_, i) => !taken.some((p) => p.seat === i));
    if (seat < 0) {
      // Worlds with the old shared counter have players who built before rows recorded it: leave them be.
      const recorded = world.nextSeq === undefined;
      const unused = taken.find((p) => recorded && p.nextSeq === undefined && p._creationTime < now - UNUSED_SEAT_MS);
      if (!unused) throw new ConvexError('This world is full');
      await ctx.db.delete('players', unused._id);
      seat = unused.seat;
    }
    await ctx.db.insert('players', { worldId, seat, sessionId, name: name.trim().slice(0, 30) || `Groundhog ${seat + 1}` });
    await ctx.db.patch('worlds', worldId, { playerNames: (await seated(ctx, worldId)).map((p) => p.name) });
    return seat;
  },
});

/** Server time, for clients to align their clocks with the world's. */
export const now = mutation({
  args: {},
  handler: async () => Date.now(),
});
