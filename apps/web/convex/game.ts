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

/** Map size and burrow positions for a world with `seats` players: neighbours close enough to trade. */
export function layoutFor(seats: number) {
  const all = [
    { x: 18, y: 18 },
    { x: 34, y: 18 },
    { x: 18, y: 34 },
    { x: 34, y: 34 },
  ];
  return { width: 52, height: 52, seats: all.slice(0, seats) };
}

export function tickAt(world: { startedAt: number; hopMs: number }, now: number) {
  return Math.floor((now - world.startedAt) / world.hopMs);
}
