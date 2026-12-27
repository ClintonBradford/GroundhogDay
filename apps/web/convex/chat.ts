import { ConvexError, v } from 'convex/values';
import { onMap } from '@groundhog/sim';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { MAX_SEATS } from './game';
import { KEEP_MESSAGES, MAX_MESSAGE, speak } from './limits';
import { callerIn } from './seats';

/** The world and the caller's seat in it, with one message or ping taken from their allowance. */
async function speaker(ctx: MutationCtx, worldId: Id<'worlds'>, sessionId: string) {
  const world = await ctx.db.get('worlds', worldId);
  if (!world) throw new ConvexError('No such world');
  const { player } = await callerIn(ctx, worldId, sessionId);
  if (!player) throw new ConvexError('You have no seat in this world');
  await ctx.db.patch('players', player._id, speak(player, Date.now()));
  return { world, player };
}

/** Say something to the world's other players. */
export const say = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), text: v.string() },
  handler: async (ctx, { worldId, sessionId, text }) => {
    // One line, whatever was pasted.
    const line = text.replace(/[\s\p{Cc}]+/gu, ' ').trim();
    if (!line) throw new ConvexError('Say something');
    if (line.length > MAX_MESSAGE) throw new ConvexError(`At most ${MAX_MESSAGE} characters`);
    const { world, player } = await speaker(ctx, worldId, sessionId);
    const chat = world.chatId && (await ctx.db.get('chats', world.chatId));
    const said = chat?.messages ?? [];
    const messages = [...said, { n: (said.at(-1)?.n ?? 0) + 1, seat: player.seat, name: player.name, text: line, at: Date.now() }].slice(-KEEP_MESSAGES);
    if (chat) await ctx.db.patch('chats', chat._id, { messages });
    else await ctx.db.patch('worlds', worldId, { chatId: await ctx.db.insert('chats', { messages }) });
  },
});

/**
 * What a world's players said last. Only they know its id (`of` in seats.ts), so this needn't look up who asks:
 * that would read the caller's own row, which every command writes, and send the whole chat again each time.
 */
export const log = query({
  args: { chatId: v.id('chats') },
  handler: async (ctx, { chatId }) => (await ctx.db.get('chats', chatId))?.messages ?? [],
});

/** Point at a tile, for everybody looking at the world to see. */
export const ping = mutation({
  args: { worldId: v.id('worlds'), sessionId: v.string(), x: v.number(), y: v.number() },
  handler: async (ctx, { worldId, sessionId, x, y }) => {
    const { world, player } = await speaker(ctx, worldId, sessionId);
    if (!onMap(world, x, y)) throw new ConvexError('x and y must be a tile on the map');
    const last = await ctx.db
      .query('pings')
      .withIndex('by_world', (q) => q.eq('worldId', worldId).eq('seat', player.seat))
      .unique();
    const at = Date.now();
    if (last) await ctx.db.patch('pings', last._id, { x, y, at });
    else await ctx.db.insert('pings', { worldId, seat: player.seat, x, y, at });
  },
});

/** Where each player last pointed. Pages show only what is recent. */
export const pings = query({
  args: { worldId: v.id('worlds') },
  handler: async (ctx, { worldId }) => {
    const rows = await ctx.db
      .query('pings')
      .withIndex('by_world', (q) => q.eq('worldId', worldId))
      .take(MAX_SEATS);
    return rows.map(({ seat, x, y, at }) => ({ seat, x, y, at }));
  },
});
