import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import { createWorld, stateHash, toSnapshot } from '@groundhog/sim';
import { env, mutation, query } from './_generated/server';
import { ACTIVITY_RESOLUTION_MS, content, DEFAULT_HOP_MS, layoutFor, MAX_SEATS } from './game';

/** At most this many worlds may be created in any one minute, by everyone together: a backstop. */
const CREATE_PER_MINUTE = 60;
/** At most this many worlds may be created by one signed-in player in any one hour. */
const CREATE_PER_HOUR_EACH = 5;

export const create = mutation({
  args: {
    name: v.string(),
    seats: v.number(),
    /** Hop length in ms; shorter than normal is useful for testing. */
    hopMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim().slice(0, 60) || 'Groundhog world';
    if (!Number.isInteger(args.seats) || args.seats < 1 || args.seats > MAX_SEATS) throw new ConvexError(`seats must be 1–${MAX_SEATS}`);
    if (args.hopMs !== undefined && !Number.isFinite(args.hopMs)) throw new ConvexError('hopMs must be a number');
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
    const world = createWorld({ content, width: layout.width, height: layout.height, seed, players: layout.seats, altars: layout.altars });
    const startedAt = Date.now();
    const worldId = await ctx.db.insert('worlds', {
      name,
      seed,
      width: layout.width,
      height: layout.height,
      seats: layout.seats,
      startedAt,
      hopMs,
      lastActiveAt: startedAt,
      createdBy: userId ?? undefined,
    });
    // The only snapshot until someone acts: with no commands, it and a fast-forward give the world exactly.
    await ctx.db.insert('snapshots', { worldId, tick: 0, hash: stateHash(world), data: JSON.stringify(toSnapshot(world)) });
    return worldId;
  },
});

/** Whether this deployment lets people create worlds without signing in (ANONYMOUS_WORLDS). */
export const anonymousCreate = query({
  args: {},
  handler: async () => env.ANONYMOUS_WORLDS === 'allow',
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const worlds = await ctx.db.query('worlds').order('desc').take(20);
    return Promise.all(
      worlds.map(async (w) => {
        const players = await ctx.db
          .query('players')
          .withIndex('by_world', (q) => q.eq('worldId', w._id))
          .take(MAX_SEATS);
        // A snapshot predicts completion, so a quiet world shows as complete without being simulated.
        const completeTick = w.completedAt ?? w.completesAt;
        return {
          _id: w._id,
          name: w.name,
          seats: w.seats.length,
          players: players.map((p) => p.name),
          startedAt: w.startedAt,
          // When it is (or will be) complete, in server time. Clients compare it with the clock themselves:
          // a subscribed query doesn't run again just because time passes.
          completeAt: completeTick === undefined ? null : w.startedAt + completeTick * w.hopMs,
        };
      }),
    );
  },
});

export const get = query({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) return null;
    const players = await ctx.db
      .query('players')
      .withIndex('by_world', (q) => q.eq('worldId', worldId))
      .take(MAX_SEATS);
    // Chosen fields only: the row also holds the creator's user id and bookkeeping, which aren't public.
    return {
      name: world.name,
      startedAt: world.startedAt,
      hopMs: world.hopMs,
      seats: world.seats,
      players: players.map((p) => ({ seat: p.seat, name: p.name })),
    };
  },
});

/** Take a free seat, or return the seat this session already has. */
export const join = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), name: v.string() },
  handler: async (ctx, { worldId, sessionId, name }) => {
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
    const taken = await ctx.db
      .query('players')
      .withIndex('by_world', (q) => q.eq('worldId', worldId))
      .take(MAX_SEATS);
    const seat = world.seats.findIndex((_, i) => !taken.some((p) => p.seat === i));
    if (seat < 0) throw new ConvexError('This world is full');
    await ctx.db.insert('players', { worldId, seat, sessionId, name: name.trim().slice(0, 30) || `Groundhog ${seat + 1}` });
    return seat;
  },
});

/** Server time, for clients to align their clocks with the world's. */
export const now = mutation({
  args: {},
  handler: async () => Date.now(),
});
