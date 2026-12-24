import type { Command, Scheduled } from './commands.ts';
import { step } from './step.ts';
import { cycleLength, type World } from './world.ts';

/** Running totals that grow by a fixed amount each day while the layout is unchanged. */
function totals(w: World) {
  return [...w.players.map((p) => p.money), w.nextWalkerId];
}

/**
 * Advance a world with no commands to `toTick`, cheaply.
 *
 * With an unchanged layout every day repeats exactly (RULES §2), so the state at each cycle boundary differs
 * only in running totals: money and walker ids. Altar progress follows the reconciled day and starts again
 * each dawn, so it repeats too. Once two
 * consecutive stepped cycles show the same totals delta with no layout change, further whole cycles are
 * applied arithmetically and the rest is stepped. The result is identical to stepping every hop.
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

    const k = Math.floor((toTick - w.tick) / cycle);
    w.players.forEach((p, i) => (p.money += delta[i]! * k));
    const walkerDelta = delta[w.players.length]!;
    w.nextWalkerId += walkerDelta * k;
    w.walkers = w.walkers.map((walker) => ({ ...walker, id: walker.id + walkerDelta * k }));
    w.tick += k * cycle;
  }
  while (w.tick < toTick) step(w);
}

/**
 * Run until `toTick`, applying scheduled commands from a log sorted by (tick, seq), and fast-forwarding
 * between them. Same result as `advance`, but a long quiet gap costs only a few days' stepping.
 */
export function replay(w: World, log: readonly Scheduled[], toTick: number) {
  let i = 0;
  while (i < log.length && log[i]!.tick < w.tick) i++;
  while (w.tick < toTick) {
    fastForward(w, Math.min(toTick, log[i]?.tick ?? toTick));
    if (w.tick >= toTick) return;
    const cmds: Command[] = [];
    while (i < log.length && log[i]!.tick === w.tick) cmds.push(log[i++]!.cmd);
    step(w, cmds);
  }
}
