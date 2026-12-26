import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { env, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { ACTIVITY_RESOLUTION_MS, completeAt, MAX_SEATS } from './game';
import { MAX_SESSION_ID, UNUSED_SEAT_MS } from './limits';

/** Whether people may play without signing in. Only test deployments allow it, where Discord may not work. */
export const guestsAllowed = () => env.ANONYMOUS_WORLDS === 'allow';

/** What the world calls whoever sits there. */
export const seatName = (name: string, seat: number) => name.trim().slice(0, 30) || `Groundhog ${seat + 1}`;

type Sitter = NonNullable<Doc<'worlds'>['roster']>[number];

/** Who sits in a world, in seat order. */
export async function rosterOf(ctx: QueryCtx, world: Doc<'worlds'>): Promise<Sitter[]> {
  if (world.roster) return world.roster;
  // From before worlds kept it. The last command is the latest sign of life there is.
  const rows = await ctx.db
    .query('players')
    .withIndex('by_world', (q) => q.eq('worldId', world._id))
    .take(MAX_SEATS);
  return rows.map((p) => ({ seat: p.seat, name: p.name, seenAt: p.tokensAt ?? p._creationTime }));
}

/** The caller's place in a world. */
export async function callerIn(ctx: QueryCtx, worldId: Id<'worlds'>, sessionId: string | undefined) {
  const userId = await getAuthUserId(ctx);
  const own =
    userId &&
    (await ctx.db
      .query('players')
      .withIndex('by_user', (q) => q.eq('userId', userId).eq('worldId', worldId))
      .unique());
  // A seat taken without an account belongs to whoever has the browser's token, until an account claims it.
  const guest =
    own || !sessionId
      ? null
      : await ctx.db
          .query('players')
          .withIndex('by_session', (q) => q.eq('sessionId', sessionId).eq('worldId', worldId))
          .unique();
  return {
    userId,
    /** The seat they can play. */
    player: own || (userId === null && guestsAllowed() ? guest : null),
    /** One they can have by claiming it, signed in. */
    claim: userId !== null || !guestsAllowed() ? guest : null,
  };
}

/** What to write to the world's row to record that `seat` (or, if null, somebody watching) is here. Rarely anything, as it is only kept to the hour. */
export function seen(world: Doc<'worlds'>, roster: Sitter[], seat: number | null, now: number): Partial<Doc<'worlds'>> {
  const stale = (at: number | undefined) => now - (at ?? 0) > ACTIVITY_RESOLUTION_MS;
  return {
    ...(stale(world.lastActiveAt) && { lastActiveAt: now }),
    ...(roster.some((s) => s.seat === seat && stale(s.seenAt)) && { roster: roster.map((s) => (s.seat === seat ? { ...s, seenAt: now } : s)) }),
  };
}

/** Put the caller in a free or unused seat, with all that stands on its land. */
export async function sit(ctx: MutationCtx, world: Doc<'worlds'>, { sessionId, name, seat: wanted }: { sessionId: string; name: string; seat?: number }) {
  if (!sessionId || sessionId.length > MAX_SESSION_ID) throw new ConvexError('Bad session');
  const now = Date.now();
  const roster = await rosterOf(ctx, world);
  const { userId, player, claim } = await callerIn(ctx, world._id, sessionId);
  if (player) {
    await ctx.db.patch('worlds', world._id, seen(world, roster, player.seat, now));
    return player.seat;
  }
  if (userId === null && !guestsAllowed()) throw new ConvexError('Sign in to play');
  const done = completeAt(world);
  if (done !== null && done <= now) throw new ConvexError('This world is complete');

  const claimed = claim && (wanted ?? claim.seat) === claim.seat;
  const open = (seat: number) => {
    const sitter = roster.find((s) => s.seat === seat);
    return !sitter || sitter.seenAt < now - UNUSED_SEAT_MS;
  };
  const seats = world.seats.map((_, i) => i);
  // Without a wish: an empty seat, or else an unused one.
  const seat = claimed ? claim.seat : (wanted ?? seats.find((i) => !roster.some((s) => s.seat === i)) ?? seats.find(open));
  if (seat === undefined) throw new ConvexError('This world is full');
  if (!claimed && !(seats.includes(seat) && open(seat))) throw new ConvexError('That seat is taken');

  const user = userId && (await ctx.db.get('users', userId));
  const who = {
    name: seatName(user ? user.name : name, seat),
    userId: userId ?? undefined,
    sessionId: userId ? undefined : sessionId,
  };
  // The row goes with the seat: its command counter must go on, and so must its allowance.
  const row = await ctx.db
    .query('players')
    .withIndex('by_world', (q) => q.eq('worldId', world._id).eq('seat', seat))
    .unique();
  if (row) await ctx.db.patch('players', row._id, who);
  else await ctx.db.insert('players', { worldId: world._id, seat, ...who });
  await ctx.db.patch('worlds', world._id, {
    lastActiveAt: now,
    roster: [...roster.filter((s) => s.seat !== seat), { seat, name: who.name, seenAt: now }].sort((a, b) => a.seat - b.seat),
  });
  return seat;
}

/** Give up the caller's seat. Its land and buildings stay for whoever takes it next. */
export const leave = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string() },
  handler: async (ctx, { worldId, sessionId }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) throw new ConvexError('No such world');
    const { player } = await callerIn(ctx, worldId, sessionId);
    if (!player) throw new ConvexError('You have no seat in this world');
    const roster = await rosterOf(ctx, world);
    await ctx.db.patch('players', player._id, { userId: undefined, sessionId: undefined, name: '' });
    await ctx.db.patch('worlds', worldId, { roster: roster.filter((s) => s.seat !== player.seat) });
  },
});

/** Record that the caller has the world open: watching keeps it from being cleared, and playing keeps their seat too. */
export const visit = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string() },
  handler: async (ctx, { worldId, sessionId }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) return;
    const { player } = await callerIn(ctx, worldId, sessionId);
    const changes = seen(world, await rosterOf(ctx, world), player?.seat ?? null, Date.now());
    if (Object.keys(changes).length) await ctx.db.patch('worlds', worldId, changes);
  },
});

/**
 * A world's seats and which of them is the caller's. Pages subscribe to it, so it reads the world's row rather than
 * every player's, which change with each command.
 */
export const of = query({
  args: { worldId: v.id('worlds'), sessionId: v.string() },
  handler: async (ctx, { worldId, sessionId }) => {
    const world = await ctx.db.get('worlds', worldId);
    if (!world) return null;
    const roster = await rosterOf(ctx, world);
    const { userId, player, claim } = await callerIn(ctx, worldId, sessionId);
    return {
      mine: player?.seat ?? null,
      /** A seat taken in this browser without an account, which signing in lets them keep. */
      claim: claim?.seat ?? null,
      /** By seat: who has it and when they were last here (to the hour), or null if it is free. */
      seats: world.seats.map((_, i) => {
        const s = roster.find((r) => r.seat === i);
        return s ? { name: s.name, seenAt: s.seenAt } : null;
      }),
      canSit: userId !== null || guestsAllowed(),
      completeAt: completeAt(world),
    };
  },
});
