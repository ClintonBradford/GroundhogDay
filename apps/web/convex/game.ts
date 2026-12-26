import { ANY_GEM, chainsOf, checkContent, festivalContent, railwayContent, starterContent, treeContent, type CheckedContent } from '@groundhog/content';
import { createWorld, SIM_RULES, type CreateWorldOptions } from '@groundhog/sim';

/**
 * Every set of content that worlds run on, by id. A world keeps the one it started on, because its snapshots
 * and commands only make sense with it. So don't edit a set that has been released: add another, and start new
 * worlds on that (test/content.test.ts).
 */
export const CONTENT: Record<string, CheckedContent> = {
  starter: checkContent(starterContent),
  railway: checkContent(railwayContent),
  festival: checkContent(festivalContent),
  tree: checkContent(treeContent),
};
/** The content new worlds start on. */
export const NEW_WORLD_CONTENT = 'tree';
/** The content of worlds from before they recorded it. */
const FIRST_CONTENT = 'starter';

/** The parts of a world's row that say what rules it runs by. */
type RunsOn = { content?: string };

export const contentId = (world: RunsOn) => world.content ?? FIRST_CONTENT;

export function contentOf(world: RunsOn): CheckedContent {
  const content = CONTENT[contentId(world)];
  if (!content) throw new Error(`unknown content ${contentId(world)}`);
  return content;
}

/** Hops in one day and night. */
export function cycleHops(world: RunsOn) {
  const { hopsPerDay, nightHops } = contentOf(world).rules;
  return hopsPerDay + nightHops;
}

/** Real time for one day+night cycle at normal speed (RULES §2: about 100 s). */
const CYCLE_MS = 100_000;
/** Normal speed for a new world. */
export const DEFAULT_HOP_MS = CYCLE_MS / cycleHops({ content: NEW_WORLD_CONTENT });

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
export function snapshotTarget(world: RunsOn & { startedAt: number; hopMs: number }, now: number) {
  const cycle = cycleHops(world);
  return Math.floor(tickAt(world, now - SNAPSHOT_MARGIN_MS) / cycle) * cycle;
}

/** When to take a snapshot so that it covers `tick`: just after the next cycle boundary is settled. */
export function snapshotRunAt(world: RunsOn & { startedAt: number; hopMs: number }, tick: number) {
  const cycle = cycleHops(world);
  const boundary = (Math.floor(tick / cycle) + 1) * cycle;
  return world.startedAt + boundary * world.hopMs + SNAPSHOT_MARGIN_MS + 1000;
}

/**
 * The tick on which a world was completed, or will be if nothing changes; undefined if that isn't known. A
 * prediction made under other simulation rules no longer says anything. (Those not marked are from version 1.)
 */
export function completionTick(world: { completedAt?: number; completesAt?: number; predictedBy?: number }) {
  return world.completedAt ?? ((world.predictedBy ?? 1) === SIM_RULES ? world.completesAt : undefined);
}

/** Most commands `commands.after` returns at once. At a few KB each at most, a page stays well inside the read limit. */
export const COMMAND_PAGE = 256;
/** Commands in one of a client's live pages, which are sent again in full whenever a command lands in them. */
export const LIVE_COMMAND_PAGE = 16;

export const MAX_SEATS = 8;

type Layout = Pick<CreateWorldOptions, 'width' | 'height' | 'players'> & { altars: NonNullable<CreateWorldOptions['altars']> };

/**
 * Map size, and burrow and altar positions, for a world with `seats` players. The map wraps (a torus), so burrows
 * on a lattice of two rows are 26 tiles from each neighbour in every direction: close enough to trade. It is two
 * columns wide for up to four players, three for six and four for eight.
 */
export function layoutFor(seats: number): Layout {
  const columns = Math.max(2, Math.ceil(seats / 2));
  const all = [
    { x: 13, y: 13 },
    { x: 39, y: 13 },
    { x: 13, y: 39 },
    { x: 39, y: 39 },
    { x: 65, y: 13 },
    { x: 65, y: 39 },
    { x: 91, y: 13 },
    { x: 91, y: 39 },
  ];
  // Altars sit midway between neighbours (on the torus there are two such points per pair). With more than one
  // seat, the second altar needs several players' gems. From four, it wants the best good that so many can make;
  // five and seven can do without one of them (docs/GOODS.md).
  const best = seats === 8 ? 'eight_altar' : seats >= 6 ? 'aurora_altar' : 'thaw_altar';
  const altars =
    seats === 1
      ? [{ def: 'frost_altar', x: 13, y: 0 }]
      : seats === 2
        ? [
            { def: 'frost_altar', x: 26, y: 13 },
            { def: 'twin_altar', x: 0, y: 13 },
          ]
        : [
            { def: seats === 3 ? 'frost_altar' : 'jewel_altar', x: 26, y: 26 },
            { def: seats === 3 ? 'twin_altar' : best, x: columns === 4 ? 78 : 0, y: 0 },
          ];
  return { width: 26 * columns, height: 52, players: all.slice(0, seats), altars };
}

/** How much more a new map must grow in a day than its altars want of each raw good. */
const SPARE_HARVEST = 1.15;
/** Maps to try before making do with the most fertile of them. Nearly always one of the first few will do. */
const MAPS_TO_TRY = 100;

/**
 * A seed, `seed` or one soon after, whose map grows enough in a day for everything its altars want: maps differ,
 * and on a poor one a world could never be completed.
 */
export function fertileSeed(content: CheckedContent, layout: Layout, seed: number): number {
  const chains = chainsOf(content);
  const wanted: Record<string, number> = {};
  for (const { def } of layout.altars)
    for (const want of content.buildings.find((b) => b.id === def)!.wants)
      for (const [id, n] of Object.entries(chains.get(want.good)!.raw)) {
        const raw = content.goods.find((g) => g.id === id)?.kind === 'gem' ? ANY_GEM : id;
        wanted[raw] = (wanted[raw] ?? 0) + n * want.count;
      }
  const nodes = new Map(content.nodes.map((n) => [n.id, n]));
  let best = { seed, share: 0 };
  for (let s = seed; s < seed + MAPS_TO_TRY; s++) {
    const grows: Record<string, number> = {};
    for (const e of createWorld({ content, ...layout, seed: s }).entities) {
      const node = e && nodes.get(e.def);
      if (node) grows[node.good] = (grows[node.good] ?? 0) + node.yield;
    }
    const share = Math.min(...Object.entries(wanted).map(([id, n]) => (grows[id] ?? 0) / n));
    if (share >= SPARE_HARVEST) return s;
    if (share > best.share) best = { seed: s, share };
  }
  return best.seed;
}

export function tickAt(world: { startedAt: number; hopMs: number }, now: number) {
  return Math.floor((now - world.startedAt) / world.hopMs);
}
