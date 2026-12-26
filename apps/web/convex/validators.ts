import { v, type VFloat64 } from 'convex/values';
import type { Dir } from '@groundhog/sim';

/**
 * A direction, 0–3. The validator accepts any number: `check` in commands.ts, which every command goes
 * through before it is stored, is what makes the type true.
 */
const rot = v.number() as VFloat64<Dir>;
const tile = { x: v.number(), y: v.number() };
const recipe = v.union(v.string(), v.null());

/** One thing to rebuild (sim `Built`). */
const built = v.union(
  v.object({ kind: v.literal('building'), building: v.string(), ...tile, rot, recipe }),
  v.object({ kind: v.literal('path'), ...tile, path: v.string() }),
);

// Each kind of command, as sent by a client. Together they must match the simulation's `Command`, less the
// player: `submit` and the client's own call to it don't typecheck otherwise.
const move = v.object({ type: v.literal('move'), id: v.number(), ...tile, rot });
const clear = v.object({ type: v.literal('clear') });
const rebuild = v.object({ type: v.literal('rebuild'), items: v.array(built) });
const build = v.object({ type: v.literal('build'), building: v.string(), ...tile, rot });
const path = v.object({ type: v.literal('path'), ...tile, path: v.union(v.string(), v.null()) });
const demolish = v.object({ type: v.literal('demolish'), id: v.number() });
const setRecipe = v.object({ type: v.literal('setRecipe'), id: v.number(), recipe });

/** A player command as sent by a client. The server fills in `player` from the caller's seat. */
export const commandArgs = v.union(move, clear, rebuild, build, path, demolish, setRecipe);

const by = { player: v.number() };

/** A command as stored and replayed: the same, plus the acting player's seat. */
export const storedCommand = v.union(
  move.extend(by),
  clear.extend(by),
  rebuild.extend(by),
  build.extend(by),
  path.extend(by),
  demolish.extend(by),
  setRecipe.extend(by),
);
