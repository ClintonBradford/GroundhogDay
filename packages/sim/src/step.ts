import { ANY_GEM } from '@groundhog/content';
import { applyCommand, type Command, type Scheduled } from './commands.ts';
import { projectDay } from './ledger.ts';
import { DX, DY, LOOK } from './geom.ts';
import {
  altarFilled,
  altarMelted,
  altarWant,
  bit,
  cycleLength,
  NONE,
  roleAt,
  slotAt,
  spawnWalkers,
  tileIndex,
  workshopAccepts,
  workshopInputs,
  type Entity,
  type Walker,
  type World,
} from './world.ts';

/**
 * Advance the world by one hop. Order within a hop (docs/RULES.md §5):
 *  1. income payout (every payoutHops), then dawn or dusk;
 *  2. this hop's commands, in server order;
 *  3. walkers, in id order: move; a walker that moved then drops off or picks up one good;
 *  4. workshops with complete inputs consume them; products are available from the next hop;
 *  5. altars catch up with the reconciled day (RULES §7).
 */
export function step(w: World, commands: readonly Command[] = []) {
  const rules = w.content.src.rules;
  const cycle = cycleLength(w);
  const phase = w.tick % cycle;
  if (phase > 0 && phase % rules.payoutHops === 0) pay(w, phase - rules.payoutHops, phase);
  if (phase === 0 && w.tick > 0) {
    // Settle the tail of the previous cycle, then roll the daily totals over.
    pay(w, Math.floor((cycle - 1) / rules.payoutHops) * rules.payoutHops, cycle);
    for (const p of w.players) {
      p.lastDayIncome = p.paidToday;
      p.paidToday = 0;
    }
  }
  if (phase === 0) dawn(w);
  if (phase === rules.hopsPerDay) w.walkers = [];

  for (const cmd of commands) {
    const r = applyCommand(w, cmd);
    if (!r.ok) w.events.push({ tick: w.tick, kind: 'rejected', player: cmd.player, command: cmd.type, reason: r.reason });
  }

  if (phase < rules.hopsPerDay) {
    moveWalkers(w);
    craft(w);
  }
  followAltars(w, phase);
  w.tick++;
}

/**
 * Altars in the visible world show the reconciled day's deliveries up to and including this hop, so with
 * the layout as it stands every altar is finished on the same hop each day. One that gets everything gives
 * its reward for the rest of the day. The world is complete once every altar is finished in the same day.
 */
function followAltars(w: World, phase: number) {
  if (w.ledger) return;
  let altars = 0;
  let done = 0;
  for (const e of w.entities) {
    if (e?.kind !== 'altar') continue;
    altars++;
    // A frozen altar gets nothing. While all are frozen, this saves working out the day after every command.
    const hops = altarMelted(w, e) ? projectDay(w).offerings[e.id] : undefined;
    const was = altarFilled(w, e);
    e.delivered = e.delivered.map((_, i) => (hops ? hops[i]!.filter((h) => h <= phase).length : 0));
    if (!altarFilled(w, e)) continue;
    done++;
    if (was) continue;
    reward(w, e);
    w.events.push({ tick: w.tick, kind: 'altar_filled', altar: e.id });
  }
  if (altars > 0 && done === altars && w.completedAt === null) {
    w.completedAt = w.tick;
    w.events.push({ tick: w.tick, kind: 'world_complete' });
  }
}

/** An altar has everything it wants today: its reward lasts until the day ends (RULES §7). */
function reward(w: World, e: Entity) {
  const r = w.content.buildings.get(e.def)!.reward;
  // Sales only pay in the reconciled day, so only there does the sale bonus count.
  if (w.ledger) w.saleBoost += r.salePct;
  if (r.restock > 0) for (const n of w.entities) if (n?.kind === 'node') n.stock += r.restock;
}

/** Run until `toTick`, applying scheduled commands from a log sorted by (tick, seq). */
export function advance(w: World, log: readonly Scheduled[], toTick: number) {
  let i = 0;
  while (i < log.length && log[i]!.tick < w.tick) i++;
  while (w.tick < toTick) {
    const cmds: Command[] = [];
    while (i < log.length && log[i]!.tick === w.tick) cmds.push(log[i++]!.cmd);
    step(w, cmds);
  }
}

/** The share of a whole day's amount due for cycle phases [from, to); over a full cycle the shares sum to `day`. */
const share = (day: number, from: number, to: number, cycle: number) => Math.floor((day * to) / cycle) - Math.floor((day * from) / cycle);

/**
 * Pay each player the share of the reconciled day's income (ledger.ts) for cycle phases [from, to). Payouts
 * use the layout as it stands now, and a cycle with an unchanged layout pays exactly one day's income.
 */
function pay(w: World, from: number, to: number) {
  // The reconciled-day simulation itself only tallies; it never pays anyone.
  if (w.ledger) return;
  const cycle = cycleLength(w);
  const day = projectDay(w);
  for (const p of w.players) {
    const amount = share(day.income[p.id]!, from, to, cycle);
    p.money += amount;
    p.paidToday += amount;
  }
}

/** Every day starts afresh from the built layout alone (RULES §2): nothing carries over but buildings, roads and totals. */
function dawn(w: World) {
  w.walkers = [];
  w.saleBoost = 0;
  for (const e of w.entities) {
    if (!e) continue;
    if (e.kind === 'node') e.stock = w.content.nodes.get(e.def)!.yield;
    else if (e.kind === 'workshop') {
      e.slots.fill(NONE);
      e.slotBy.fill(0);
      e.output = NONE;
      e.outputBy = 0;
    } else if (e.kind === 'home') spawnWalkers(w, e);
  }
}

interface Grid {
  /** The tile one step away, wrapping at the edges, for every tile and direction (at tile × 4 + direction). */
  next: Int32Array;
  /** Walkers per tile, and per tile and direction, as `moveWalkers` counts them. It clears them first. */
  stack: Uint8Array;
  heading: Uint8Array;
}

/** By map size. Making these every hop would take most of the time a hop does. */
const grids = new Map<string, Grid>();

function gridFor(w: World): Grid {
  const key = `${w.width}×${w.height}`;
  let grid = grids.get(key);
  if (!grid) {
    const size = w.width * w.height;
    grid = { next: new Int32Array(size * 4), stack: new Uint8Array(size), heading: new Uint8Array(size * 4) };
    for (let i = 0; i < size; i++) for (let d = 0; d < 4; d++) grid.next[i * 4 + d] = tileIndex(w, (i % w.width) + DX[d]!, Math.floor(i / w.width) + DY[d]!);
    grids.set(key, grid);
  }
  return grid;
}

function moveWalkers(w: World) {
  const { path, occ, width } = w;
  const { paths, src } = w.content;
  const { maxStack, speedupPenaltyHops } = src.rules;
  const { next, stack, heading } = gridFor(w);
  stack.fill(0);
  heading.fill(0);
  for (const k of w.walkers) {
    const i = k.y * width + k.x;
    heading[i * 4 + k.dir]!++;
    stack[i]!++;
  }

  for (const k of w.walkers) {
    if (k.cd > 0) {
      k.cd--;
      continue;
    }
    const from = k.y * width + k.x;
    // Straight, else right, else left. Groundhogs never turn back: at a dead end they stop, so roads need loops.
    for (const d of LOOK[k.dir]) {
      const to = next[from * 4 + d]!;
      if (path[to] === 0 || occ[to] !== NONE) continue;
      // Up to maxStack walkers share a tile (they hop on each other), but never two heading the same way.
      if (stack[to]! >= maxStack || heading[to * 4 + d] !== 0) break;
      heading[from * 4 + k.dir]!--;
      stack[from]!--;
      heading[to * 4 + d]!++;
      stack[to]!++;
      const hops = paths[path[to]! - 1]!.hops;
      const speedup = path[from] !== 0 && hops < paths[path[from]! - 1]!.hops ? speedupPenaltyHops : 0;
      k.x = to % width;
      k.y = (to - k.x) / width;
      k.dir = d;
      k.cd = hops + speedup - 1;
      // Groundhogs only drop off or pick up on arriving at a tile, never while standing still.
      interact(w, k, to, next);
      break;
    }
  }
}

/** One interaction per hop: drop the carried good if anything beside will take it, otherwise pick one up. */
function interact(w: World, k: Walker, at: number, next: Int32Array) {
  if (k.carry !== NONE) {
    for (const d of LOOK[k.dir]) {
      const tile = next[at * 4 + d]!;
      const id = w.occ[tile]!;
      if (id === NONE) continue;
      const e = w.entities[id]!;
      const x = tile % w.width;
      const y = (tile - x) / w.width;
      const role = roleAt(w, e, x, y);
      if (role === 'sell') {
        // Every contributor, and the burrow's owner, earns the good's full value (RULES §1).
        // Visible sales are for show; money comes from the reconciled day (see pay).
        if (w.ledger) {
          const by = k.carryBy | bit(e.owner);
          const base = w.content.values[k.carry]!;
          // Altars finished earlier today add their sale bonus (RULES §7).
          const extra = Math.floor((base * w.saleBoost) / 100);
          for (let p = 0; p < w.ledger.length; p++)
            if (by & bit(p)) {
              w.ledger[p]! += base + extra;
              if (w.saleBonus) w.saleBonus[p]! += extra;
              if (w.sales) w.sales[p]![k.carry] = (w.sales[p]![k.carry] ?? 0) + 1;
            }
        }
        k.carry = NONE;
        k.carryBy = 0;
        return;
      }
      if (role === 'in' && e.slots[slotAt(w, e, x, y)] === NONE && workshopAccepts(w, e, k.carry)) {
        const slot = slotAt(w, e, x, y);
        e.slots[slot] = k.carry;
        e.slotBy[slot] = k.carryBy;
        k.carry = NONE;
        k.carryBy = 0;
        return;
      }
      if (role === 'offer') {
        const want = altarWant(w, e, k.carry);
        if (want < 0) continue;
        // Like sales, offerings and their pay count from the reconciled day (see pay); this tallies them.
        if (w.offerings && w.ledger) {
          const phase = w.tick % cycleLength(w);
          (w.offerings[e.id] ??= w.content.buildings.get(e.def)!.wants.map(() => []))[want]!.push(phase);
          // The reconciled day's copy of the altar counts up, so it takes only what it wants in a day.
          e.delivered[want]!++;
          if (altarFilled(w, e)) {
            if (w.finished) w.finished[e.id] = phase;
            reward(w, e);
          }
          // A wanted good pays its value plus the altar bonus to everyone whose resources went into it.
          const value = Math.floor((w.content.values[k.carry]! * (100 + w.content.src.rules.altarBonusPct)) / 100);
          for (let p = 0; p < w.ledger.length; p++)
            if (k.carryBy & bit(p)) {
              w.ledger[p]! += value;
              if (w.altarSales) w.altarSales[p]![k.carry] = (w.altarSales[p]![k.carry] ?? 0) + 1;
            }
        }
        k.carry = NONE;
        k.carryBy = 0;
        return;
      }
    }
    return;
  }
  for (const d of LOOK[k.dir]) {
    const tile = next[at * 4 + d]!;
    const id = w.occ[tile]!;
    if (id === NONE) continue;
    const e = w.entities[id]!;
    if (e.kind === 'node' && e.stock > 0) {
      const good = nodeGood(w, e);
      if (good === NONE) continue;
      e.stock--;
      k.carry = good;
      k.carryBy = bit(w.owner[tileIndex(w, e.x, e.y)]!);
      return;
    }
    if (e.output !== NONE && roleAt(w, e, tile % w.width, Math.floor(tile / w.width)) === 'out') {
      k.carry = e.output;
      k.carryBy = e.outputBy;
      e.output = NONE;
      e.outputBy = 0;
      return;
    }
  }
}

function nodeGood(w: World, e: Entity): number {
  // Frozen nodes yield nothing. Veins yield the gem of whoever's territory they are in.
  const owner = w.owner[tileIndex(w, e.x, e.y)]!;
  if (owner === NONE) return NONE;
  const def = w.content.nodes.get(e.def)!;
  if (def.good !== ANY_GEM) return w.content.goodIndex.get(def.good)!;
  return w.players[owner]!.gem;
}

function craft(w: World) {
  for (const e of w.entities) {
    if (!e || e.kind !== 'workshop' || e.output !== NONE) continue;
    const inputs = workshopInputs(w, e);
    if (!inputs) continue;
    if (e.slots.filter((g) => g !== NONE).length !== inputs.length) continue;
    e.output = w.content.goodIndex.get(w.content.recipes.get(e.recipe!)!.output)!;
    // The product belongs to everyone whose goods went in, and to the workshop's owner.
    e.outputBy = e.slotBy.reduce((a, b) => a | b, bit(e.owner));
    e.slots.fill(NONE);
    e.slotBy.fill(0);
  }
}
