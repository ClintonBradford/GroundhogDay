import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import { createWorld, SIM_RULES } from '@groundhog/sim';
import type { Doc } from './_generated/dataModel';
import { mutation, query, type QueryCtx } from './_generated/server';
import { completeAt, contentId, contentOf, DEFAULT_HOP_MS, layoutFor, MAX_SEATS, NEW_WORLD_CONTENT } from './game';
import { guestsAllowed, rosterOf, sit } from './seats';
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
    if (args.hopMs !== undefined && !guestsAllowed()) throw new ConvexError('Fast clocks are only for testing');
    const hopMs = Math.min(2000, Math.max(50, args.hopMs ?? DEFAULT_HOP_MS));
    // Creating a world costs server time for as long as it is played, so it needs a Discord sign-in, which
    // makes each player's limit hold; deployments where that can't work may allow it anonymously.
    const userId = await getAuthUserId(ctx);
    if (userId === null && !guestsAllowed()) throw new ConvexError('Sign in to create a world');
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
    const layout = layoutFor(args.seats);
    const content = NEW_WORLD_CONTENT;
    const seed = Math.floor(Math.random() * 1_000_000) + 1;
    const world = createWorld({ content: contentOf({ content }), ...layout, seed });
    const startedAt = Date.now();
    const worldId = await ctx.db.insert('worlds', {
      name,
      seed,
      width: layout.width,
      height: layout.height,
      seats: layout.players,
      content,
      startedAt,
      hopMs,
      lastActiveAt: startedAt,
      createdBy: userId ?? undefined,
      listed: args.listed || undefined,
      roster: [],
    });
    // The only snapshot until someone acts: with no commands, it and a fast-forward give the world exactly.
    await insertSnapshot(ctx, worldId, pack(world));
    return worldId;
  },
});

/** Whether this is a test deployment, where nothing needs a sign-in and worlds may run fast (ANONYMOUS_WORLDS). */
export const anonymousCreate = query({
  args: {},
  handler: async () => guestsAllowed(),
});

/** What the lobby shows of a world. */
async function summary(ctx: QueryCtx, w: Doc<'worlds'>) {
  return {
    _id: w._id,
    name: w.name,
    seats: w.seats.length,
    players: (await rosterOf(ctx, w)).map((s) => s.name),
    startedAt: w.startedAt,
    // A snapshot predicts completion, so a quiet world shows as complete without being simulated.
    completeAt: completeAt(w),
  };
}

/** The newest worlds whose creators chose to list them. A world's id is all it takes to find it, so no others. */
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

/** The caller's own worlds, newest first: those where they or this browser have a seat, and those they created. */
export const mine = query({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    // The index goes by world, not age, so read more than are shown; worlds last a week after their last
    // visit, so few people have this many.
    const seats = await ctx.db
      .query('players')
      .withIndex('by_session', (q) => q.eq('sessionId', sessionId))
      .take(5 * LIST_LENGTH);
    const userId = await getAuthUserId(ctx);
    if (userId !== null)
      seats.push(
        ...(await ctx.db
          .query('players')
          .withIndex('by_user', (q) => q.eq('userId', userId))
          .take(5 * LIST_LENGTH)),
      );
    const found = await Promise.all(seats.map((p) => ctx.db.get('worlds', p.worldId)));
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
    // Chosen fields only: the row also holds the creator's user id and bookkeeping, which aren't public.
    return {
      name: world.name,
      startedAt: world.startedAt,
      hopMs: world.hopMs,
      seats: world.seats,
      content: contentId(world),
      /** The simulation rules in force. A client with others would see a different world. */
      rules: SIM_RULES,
      players: (await rosterOf(ctx, world)).map(({ seat, name }) => ({ seat, name })),
    };
  },
});

/**
 * Take a seat, or return the one the caller already has: the one asked for if it is free or unused
 * (UNUSED_SEAT_MS), or any such seat. Needs a sign-in, except on test deployments, where `name` is what a guest is
 * called. A seat taken in this browser before accounts had seats goes to the caller's account.
 */
export const join = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), name: v.string(), seat: v.optional(v.number()) },
  handler: async (ctx, { worldId, ...args }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) throw new ConvexError('No such world');
    return await sit(ctx, world, args);
  },
});

/** Server time, for clients to align their clocks with the world's. */
export const now = mutation({
  args: {},
  handler: async () => Date.now(),
});
