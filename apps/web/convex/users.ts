import { getAuthUserId } from '@convex-dev/auth/server';
import { vDiscordProfile } from '@convex-dev/auth/methods/discord/server';
import { v } from 'convex/values';
import { internalMutation, query } from './_generated/server';

/** Create the user row for a new Discord account, keeping only the display name the lobby shows. */
export const createUser = internalMutation({
  args: {
    method: v.object({ name: v.literal('discord'), profile: vDiscordProfile }),
  },
  returns: v.id('users'),
  handler: async (ctx, { method }) => {
    return await ctx.db.insert('users', { name: method.profile.name.slice(0, 60) });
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
