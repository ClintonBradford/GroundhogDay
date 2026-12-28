import { ConvexError } from 'convex/values';
import type { Doc } from './_generated/dataModel';

/**
 * Commands each player may send: a full allowance of COMMAND_BURST, refilled at COMMAND_RATE a second. Far
 * more than building by hand needs (the longest drag across the map is about 50), but it keeps one player
 * from flooding the log that everyone in the world replays.
 *
 * Together a world's players must stay below what `save` can recount (RECHECK_LIMIT in snapshots.ts), or
 * they could stop its snapshots; test/convex/limits.test.ts checks that.
 */
export const COMMAND_BURST = 200;
export const COMMAND_RATE = 10;
/** A rebuild counts once more for every this many things in it, since it is stored and replayed whole. */
const ITEMS_PER_TOKEN = 20;

export function commandCost(cmd: { type: string; items?: unknown[] }) {
  return 1 + Math.floor((cmd.items?.length ?? 0) / ITEMS_PER_TOKEN);
}

/**
 * Take `cost` from a player's allowance, or refuse. Returns the fields to store on the player's row, which a
 * command writes anyway, so the limit costs no reads or writes of its own.
 */
export function spend(player: Pick<Doc<'players'>, 'tokens' | 'tokensAt'>, cost: number, now: number) {
  const tokens = refilled(player.tokens, player.tokensAt, now, COMMAND_BURST, COMMAND_RATE);
  if (tokens < cost) throw new ConvexError('Too many commands at once; wait a moment');
  return { tokens: tokens - cost, tokensAt: now };
}

/** What an allowance has grown to since it was stored. */
function refilled(left: number | undefined, at: number | undefined, now: number, most: number, perSecond: number) {
  return Math.min(most, (left ?? most) + (Math.max(0, now - (at ?? now)) / 1000) * perSecond);
}

/** Messages and pings each player may send, counted together: a few at once, then one every two seconds. */
export const SPEAK_BURST = 6;
export const SPEAK_RATE = 0.5;
/** Longest message, in characters. */
export const MAX_MESSAGE = 200;
/** Messages a world keeps. */
export const KEEP_MESSAGES = 60;

/** Like `spend`, for one message or ping. */
export function speak(player: Pick<Doc<'players'>, 'words' | 'wordsAt'>, now: number) {
  const words = refilled(player.words, player.wordsAt, now, SPEAK_BURST, SPEAK_RATE);
  if (words < 1) throw new ConvexError('Not so fast; wait a moment');
  return { words: words - 1, wordsAt: now };
}

/** A seat whose player hasn't been in the world for this long can be taken by someone else. */
export const UNUSED_SEAT_MS = 3 * 24 * 3600_000;

/** How often an open page says that its player is here, and how long after the last time they count as away. */
export const HERE_EVERY_MS = 30_000;
export const AWAY_AFTER_MS = 75_000;

/** Longest session token accepted. The web app's are 36 characters. */
export const MAX_SESSION_ID = 64;
