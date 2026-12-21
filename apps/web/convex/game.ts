import { checkContent, starterContent } from '@groundhog/content';

/** Content shared by the server and every client. Worlds will record a content version once there is more than one. */
export const content = checkContent(starterContent);

export const cycleHops = content.rules.hopsPerDay + content.rules.nightHops;

/** Real time for one day+night cycle at normal speed (RULES §2: about 100 s). */
export const DEFAULT_HOP_MS = 100_000 / cycleHops;

/** How far ahead of the server clock a command is scheduled, so clients usually receive it before it applies. */
export const INPUT_DELAY_MS = 300;

/** Authoritative snapshots are taken every this many cycles. */
export const SNAPSHOT_EVERY_CYCLES = 5;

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
