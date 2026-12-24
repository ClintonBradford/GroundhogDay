import { checkContent, starterContent } from '@groundhog/content';

/** Content shared by the server and every client. Worlds will record a content version once there is more than one. */
export const content = checkContent(starterContent);

export const cycleHops = content.rules.hopsPerDay + content.rules.nightHops;

/** Real time for one day+night cycle at normal speed (RULES §2: about 100 s). */
export const DEFAULT_HOP_MS = 100_000 / cycleHops;

/** How far ahead of the server clock a command is scheduled, so clients usually receive it before it applies. */
export const INPUT_DELAY_MS = 300;

/**
 * A snapshot covers ticks up to a cycle boundary at least this long ago, so every command scheduled before
 * that boundary has long since committed. `save` also recounts the last stretch before it, to be sure.
 */
export const SNAPSHOT_MARGIN_MS = 10_000;

/** A world with no commands or visits for this long is deleted, finished or not (RULES §2). */
export const WORLD_TTL_MS = 7 * 24 * 3600_000;

/** How stale `lastActiveAt` may be before a command or visit refreshes it; keeps world writes rare. */
export const ACTIVITY_RESOLUTION_MS = 3600_000;

/**
 * Order within a tick: seq = rank × SEQ_SPAN + the player's own sequence number, where rank rotates the
 * seats' priority each tick. (tick, seq) is unique and needs no counter shared between players.
 */
export const SEQ_SPAN = 2 ** 40;

export function seqFor(world: { seats: unknown[] }, seat: number, tick: number, playerSeq: number) {
  const n = world.seats.length;
  const rank = (((seat - tick) % n) + n) % n;
  return rank * SEQ_SPAN + playerSeq;
}

/** The cycle boundary a snapshot taken at `now` runs to. */
export function snapshotTarget(world: { startedAt: number; hopMs: number }, now: number) {
  return Math.floor(tickAt(world, now - SNAPSHOT_MARGIN_MS) / cycleHops) * cycleHops;
}

/** When to take a snapshot so that it covers `tick`: just after the next cycle boundary is settled. */
export function snapshotRunAt(world: { startedAt: number; hopMs: number }, tick: number) {
  const boundary = (Math.floor(tick / cycleHops) + 1) * cycleHops;
  return world.startedAt + boundary * world.hopMs + SNAPSHOT_MARGIN_MS + 1000;
}

/** Most commands `commands.after` returns at once. At a few KB each at most, a page stays well inside the read limit. */
export const COMMAND_PAGE = 256;
/** Commands in one of a client's live pages, which are sent again in full whenever a command lands in them. */
export const LIVE_COMMAND_PAGE = 16;

export const MAX_SEATS = 4;

/**
 * Map size and burrow positions for a world with `seats` players. The map wraps (a torus), so burrows on a
 * 2×2 lattice are 26 tiles from each neighbour in every direction: close enough to trade.
 */
export function layoutFor(seats: number) {
  const all = [
    { x: 13, y: 13 },
    { x: 39, y: 13 },
    { x: 13, y: 39 },
    { x: 39, y: 39 },
  ];
  // Altars sit midway between neighbours (on the torus there are two such points per pair). With more than
  // one seat, the second altar needs two players' gems.
  const altars =
    seats === 1
      ? [{ def: 'frost_altar', x: 13, y: 0 }]
      : seats === 2
        ? [
            { def: 'frost_altar', x: 26, y: 13 },
            { def: 'twin_altar', x: 0, y: 13 },
          ]
        : [
            { def: 'frost_altar', x: 26, y: 26 },
            { def: 'twin_altar', x: 0, y: 0 },
          ];
  return { width: 52, height: 52, seats: all.slice(0, seats), altars };
}

export function tickAt(world: { startedAt: number; hopMs: number }, now: number) {
  return Math.floor((now - world.startedAt) / world.hopMs);
}
