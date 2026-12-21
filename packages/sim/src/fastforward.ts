import { step } from './step.ts';
import { cycleLength, type World } from './world.ts';

/** Running totals that grow by a fixed amount each day while the layout is unchanged. */
function totals(w: World) {
  return [
    ...w.players.map((p) => p.money),
    w.nextWalkerId,
    ...w.entities.flatMap((e) => (e?.kind === 'altar' ? e.delivered : [])),
  ];
}

/**
 * Advance a world with no commands to `toTick`, cheaply.
 *
 * With an unchanged layout every day repeats exactly (RULES §2), so the state at each cycle boundary differs
 * only in running totals: money, walker ids and altar progress. Once two consecutive stepped cycles show
 * the same totals delta with no layout change, further whole cycles are applied arithmetically, stopping
 * short of any altar want filling (which changes the layout). The rest is stepped. The result is identical
 * to stepping every hop.
 */
export function fastForward(w: World, toTick: number) {
  const cycle = cycleLength(w);
  while (w.tick < toTick && w.tick % cycle !== 0) step(w);
  let last: number[] | null = null;
  while (toTick - w.tick >= cycle) {
    const version = w.layoutVersion;
    const before = totals(w);
    for (let i = 0; i < cycle; i++) step(w);
    const after = totals(w);
    const delta = after.map((v, i) => v - before[i]!);
    const steady = w.layoutVersion === version && last !== null && delta.every((d, i) => d === last![i]);
    last = w.layoutVersion === version ? delta : null;
    if (!steady) continue;

    let k = Math.floor((toTick - w.tick) / cycle);
    // Altar progress: stop while every want is still at least one short of full.
    let a = 0;
    for (const e of w.entities) {
      if (e?.kind !== 'altar') continue;
      const wants = w.content.buildings.get(e.def)!.wants;
      wants.forEach((want, i) => {
        const d = delta[w.players.length + 1 + a + i]!;
        if (d > 0) k = Math.min(k, Math.floor((want.count - 1 - e.delivered[i]!) / d));
      });
      a += wants.length;
    }
    if (k <= 0) continue;

    w.players.forEach((p, i) => (p.money += delta[i]! * k));
    const walkerDelta = delta[w.players.length]!;
    w.nextWalkerId += walkerDelta * k;
    w.walkers = w.walkers.map((walker) => ({ ...walker, id: walker.id + walkerDelta * k }));
    a = 0;
    for (const e of w.entities) {
      if (e?.kind !== 'altar') continue;
      e.delivered = e.delivered.map((v, i) => v + delta[w.players.length + 1 + a + i]! * k);
      a += e.delivered.length;
    }
    w.tick += k * cycle;
  }
  while (w.tick < toTick) step(w);
}
