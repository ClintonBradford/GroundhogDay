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
  const refilled = (Math.max(0, now - (player.tokensAt ?? now)) / 1000) * COMMAND_RATE;
  const tokens = Math.min(COMMAND_BURST, (player.tokens ?? COMMAND_BURST) + refilled);
  if (tokens < cost) throw new ConvexError('Too many commands at once; wait a moment');
  return { tokens: tokens - cost, tokensAt: now };
}

/** A seat whose player has built nothing this long after sitting down can be taken by someone else. */
export const UNUSED_SEAT_MS = 24 * 3600_000;

/** Longest session token accepted. The web app's are 36 characters. */
export const MAX_SESSION_ID = 64;
