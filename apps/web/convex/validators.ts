import { v } from 'convex/values';

/** One thing to rebuild (sim `Built`). */
const built = v.union(
  v.object({ kind: v.literal('building'), building: v.string(), x: v.number(), y: v.number(), rot: v.number(), recipe: v.union(v.string(), v.null()) }),
  v.object({ kind: v.literal('path'), x: v.number(), y: v.number(), path: v.string() }),
);

/** A player command as sent by a client. The server fills in `player` from the caller's seat. */
export const commandArgs = v.union(
  v.object({ type: v.literal('move'), id: v.number(), x: v.number(), y: v.number(), rot: v.number() }),
  v.object({ type: v.literal('clear') }),
  v.object({ type: v.literal('rebuild'), items: v.array(built) }),
  v.object({ type: v.literal('build'), building: v.string(), x: v.number(), y: v.number(), rot: v.number() }),
  v.object({ type: v.literal('path'), x: v.number(), y: v.number(), path: v.union(v.string(), v.null()) }),
  v.object({ type: v.literal('demolish'), id: v.number() }),
  v.object({ type: v.literal('setRecipe'), id: v.number(), recipe: v.union(v.string(), v.null()) }),
);

/** A command as stored and replayed: the same, plus the acting player's seat. */
export const storedCommand = v.union(
  v.object({ type: v.literal('move'), player: v.number(), id: v.number(), x: v.number(), y: v.number(), rot: v.number() }),
  v.object({ type: v.literal('clear'), player: v.number() }),
  v.object({ type: v.literal('rebuild'), player: v.number(), items: v.array(built) }),
  v.object({ type: v.literal('build'), player: v.number(), building: v.string(), x: v.number(), y: v.number(), rot: v.number() }),
  v.object({ type: v.literal('path'), player: v.number(), x: v.number(), y: v.number(), path: v.union(v.string(), v.null()) }),
  v.object({ type: v.literal('demolish'), player: v.number(), id: v.number() }),
  v.object({ type: v.literal('setRecipe'), player: v.number(), id: v.number(), recipe: v.union(v.string(), v.null()) }),
);
