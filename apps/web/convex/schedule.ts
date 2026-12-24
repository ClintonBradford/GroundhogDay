import type { Doc } from './_generated/dataModel';
import { internal } from './_generated/api';
import type { MutationCtx } from './_generated/server';
import { snapshotRunAt } from './game';

/**
 * A pending snapshot whose run time passed this long ago without it clearing `snapshotDue` has failed; the
 * next command schedules a fresh one.
 */
export const STALE_SNAPSHOT_MS = 5 * 60_000;

/**
 * Schedule the world's one pending snapshot, to cover `tick`, and return its due time. The caller stores it
 * as `snapshotDue` in the same transaction; a run whose `due` no longer matches does nothing, so a world
 * never has two live snapshot jobs.
 */
export async function scheduleSnapshot(ctx: MutationCtx, world: Doc<'worlds'>, tick: number, at = snapshotRunAt(world, tick)) {
  await ctx.scheduler.runAt(at, internal.snapshots.advance, { worldId: world._id, due: at });
  return at;
}

/** Whether a new command should schedule a snapshot: none is pending, or the pending one has failed. */
export function needsSnapshot(world: Doc<'worlds'>, now: number) {
  return world.snapshotDue === undefined || now > world.snapshotDue + STALE_SNAPSHOT_MS;
}
