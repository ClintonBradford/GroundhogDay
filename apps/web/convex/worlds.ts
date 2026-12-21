import { ConvexError, v } from 'convex/values';
import { createWorld, stateHash, toSnapshot } from '@groundhog/sim';
import { internal } from './_generated/api';
import { mutation, query } from './_generated/server';
import { content, cycleHops, DEFAULT_HOP_MS, layoutFor, MAX_SEATS, SNAPSHOT_EVERY_CYCLES } from './game';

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
    const hopMs = Math.min(2000, Math.max(50, args.hopMs ?? DEFAULT_HOP_MS));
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
      nextSeq: 0,
    });
    await ctx.db.insert('snapshots', { worldId, tick: 0, hash: stateHash(world), data: JSON.stringify(toSnapshot(world)) });
    await ctx.scheduler.runAfter(SNAPSHOT_EVERY_CYCLES * cycleHops * hopMs, internal.snapshots.advance, { worldId });
    return worldId;
  },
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
        return {
          _id: w._id,
          name: w.name,
          seats: w.seats.length,
          players: players.map((p) => p.name),
          startedAt: w.startedAt,
          complete: w.completedAt !== undefined,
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
    return { ...world, players: players.map((p) => ({ seat: p.seat, name: p.name })) };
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
