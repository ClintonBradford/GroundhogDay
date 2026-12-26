import { getAuthUserId } from '@convex-dev/auth/server';
import { vDiscordProfile } from '@convex-dev/auth/methods/discord/server';
import { v } from 'convex/values';
import { internalMutation, query } from './_generated/server';
import { rosterOf, seatName } from './seats';

const method = v.object({ name: v.literal('discord'), profile: vDiscordProfile });
const nameOf = (profile: { name: string }) => profile.name.slice(0, 60);

/** Create the user row for a new Discord account, keeping only the display name the lobby shows. */
export const createUser = internalMutation({
  args: { method },
  returns: v.id('users'),
  handler: async (ctx, { method }) => {
    return await ctx.db.insert('users', { name: nameOf(method.profile) });
  },
});

/** On every sign-in: follow a changed Discord name, here and in the seats they have. */
export const onSignIn = internalMutation({
  args: { userId: v.id('users'), method },
  returns: v.null(),
  handler: async (ctx, { userId, method }) => {
    const name = nameOf(method.profile);
    const user = await ctx.db.get('users', userId);
    if (!user || user.name === name) return null;
    await ctx.db.patch('users', userId, { name });
    const seats = await ctx.db
      .query('players')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(100);
    for (const { _id, worldId, seat } of seats) {
      const shown = seatName(name, seat);
      await ctx.db.patch('players', _id, { name: shown });
      const world = await ctx.db.get('worlds', worldId);
      if (world) await ctx.db.patch('worlds', worldId, { roster: (await rosterOf(ctx, world)).map((s) => (s.seat === seat ? { ...s, name: shown } : s)) });
    }
    return null;
  },
});

/** The signed-in user, or null. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get('users', userId);
    return user && { id: user._id, name: user.name };
  },
});
