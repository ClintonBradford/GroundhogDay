import { step } from './step.ts';
import { cycleLength, NONE, type World } from './world.ts';

/** What one whole day earns and delivers with a given layout. */
export interface DayProjection {
  /** Income per player. */
  income: number[];
  /** What each player is credited for in a day: good index → number sold (including shared goods). */
  sales: Array<Record<number, number>>;
  /** Goods delivered per altar entity id, per want. */
  offerings: Record<number, number[]>;
}

const cache = new WeakMap<World, { version: number; day: number; result: DayProjection }>();

/**
 * Income per player and altar offerings for one full day with the world's current layout (RULES §2,
 * "reconciled day"). They are paid out and credited in small instalments through the day and night
 * (see `pay` in step.ts).
 *
 * The visible day is continuous: layout changes take effect immediately and the day carries on.
 * Income does not come from that partly-built visible day. Instead it is what a whole day, from dawn,
 * would earn with the layout as it stands. It is a pure function of the layout (including which altar
 * wants are already filled), so it is the same on every client, and offline catch-up can multiply it.
 */
export function projectDay(w: World): DayProjection {
  const day = Math.floor(w.tick / cycleLength(w));
  const hit = cache.get(w);
  if (hit && hit.version === w.layoutVersion && hit.day === day) return hit.result;

  const rules = w.content.src.rules;
  const entities = structuredClone(w.entities);
  for (const e of entities) {
    if (e?.kind === 'workshop') {
      e.slots.fill(NONE);
      e.slotBy.fill(0);
      e.output = NONE;
      e.outputBy = 0;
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
    sales: w.players.map(() => ({})),
    offerings: {},
  };
  for (let i = 0; i < rules.hopsPerDay; i++) step(sim);
  const result = { income: sim.ledger!, sales: sim.sales!, offerings: sim.offerings! };
  cache.set(w, { version: w.layoutVersion, day, result });
  return result;
}

/** Income per player for one full day with the current layout. */
export function projectedIncome(w: World): number[] {
  return projectDay(w).income;
}
