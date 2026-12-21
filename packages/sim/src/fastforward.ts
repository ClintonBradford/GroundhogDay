import { step } from './step.ts';
import { cycleLength, type World } from './world.ts';

/**
 * Advance a world with no commands to `toTick`, cheaply.
 *
 * With an unchanged layout every day repeats exactly (RULES §2), so after two stepped cycles the state at
 * each cycle boundary differs only in running totals (money, walker ids). Whole cycles beyond that are
 * applied arithmetically; the remainder is stepped. The result is identical to stepping every hop.
 */
export function fastForward(w: World, toTick: number) {
  const cycle = cycleLength(w);
  // Step to a cycle boundary, then two whole cycles so the per-cycle deltas are settled.
  while (w.tick < toTick && w.tick % cycle !== 0) step(w);
  for (let n = 0; n < 2 && w.tick + cycle <= toTick; n++) for (let i = 0; i < cycle; i++) step(w);

  const whole = Math.floor((toTick - w.tick) / cycle);
  if (whole > 0) {
    const before = { money: w.players.map((p) => p.money), nextWalkerId: w.nextWalkerId };
    for (let i = 0; i < cycle; i++) step(w);
    const k = whole - 1;
    w.players.forEach((p, i) => (p.money += (p.money - before.money[i]!) * k));
    const walkerDelta = w.nextWalkerId - before.nextWalkerId;
    w.nextWalkerId += walkerDelta * k;
    w.walkers = w.walkers.map((walker) => ({ ...walker, id: walker.id + walkerDelta * k }));
    w.tick += k * cycle;
  }
  while (w.tick < toTick) step(w);
}
