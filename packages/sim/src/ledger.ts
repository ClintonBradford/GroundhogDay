import { step } from './step.ts';
import { cycleLength, NONE, type World } from './world.ts';

const cache = new WeakMap<World, { version: number; day: number; income: number[] }>();

/**
 * Income per player for one full day with the world's current layout (RULES §2, "reconciled day").
 * It is paid out in small instalments through the day and night (see `pay` in step.ts).
 *
 * The visible day is continuous: layout changes take effect immediately and the day carries on.
 * Income does not come from that partly-built visible day. Instead it is what a whole day, from dawn,
 * would earn with the layout as it stands. It is a pure function of the layout, so it is the same on
 * every client, and offline catch-up can multiply it.
 */
export function projectedIncome(w: World): number[] {
  const day = Math.floor(w.tick / cycleLength(w));
  const hit = cache.get(w);
  if (hit && hit.version === w.layoutVersion && hit.day === day) return hit.income;

  const rules = w.content.src.rules;
  const entities = structuredClone(w.entities);
  for (const e of entities) {
    if (e?.kind === 'workshop') {
      e.slots.fill(NONE);
      e.output = NONE;
    }
  }
  const sim: World = {
    ...w,
    tick: day * cycleLength(w),
    // Layout arrays are only read during a command-free day, so they can be shared.
    entities,
    players: structuredClone(w.players),
    walkers: [],
    events: [],
    ledger: w.players.map(() => 0),
  };
  for (let i = 0; i < rules.hopsPerDay; i++) step(sim);
  const income = sim.ledger!;
  cache.set(w, { version: w.layoutVersion, day, income });
  return income;
}
