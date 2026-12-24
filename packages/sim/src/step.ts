import { ANY_GEM } from '@groundhog/content';
import { applyCommand, type Command, type Scheduled } from './commands.ts';
import { projectDay } from './ledger.ts';
import { DX, DY, left, right, type Dir } from './geom.ts';
import {
  altarFilled,
  altarWant,
  bit,
  cycleLength,
  NONE,
  roleAt,
  slotAt,
  spawnWalkers,
  tileIndex,
  workshopAccepts,
  wrapX,
  wrapY,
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
  let day: ReturnType<typeof projectDay> | null = null;
  for (const e of w.entities) {
    if (e?.kind !== 'altar') continue;
    altars++;
    day ??= projectDay(w);
    const hops = day.offerings[e.id];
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

function walkable(w: World, x: number, y: number) {
  const i = tileIndex(w, x, y);
  return w.path[i] !== 0 && w.occ[i] === NONE;
}

function moveWalkers(w: World) {
  const rules = w.content.src.rules;
  const size = w.width * w.height;
  // Walkers per tile and direction, for the stacking and no-overtaking rules.
  const dirCount = new Uint8Array(size * 4);
  const stack = new Uint8Array(size);
  for (const k of w.walkers) {
    const i = tileIndex(w, k.x, k.y);
    dirCount[i * 4 + k.dir]!++;
    stack[i]!++;
  }

  for (const k of w.walkers) {
    if (k.cd > 0) {
      k.cd--;
      continue;
    }
    // Straight, else right, else left. Groundhogs never turn back: at a dead end they stop, so roads need loops.
    let d: Dir | null = null;
    for (const c of [k.dir, right(k.dir), left(k.dir)] as Dir[]) {
      if (walkable(w, k.x + DX[c], k.y + DY[c])) {
        d = c;
        break;
      }
    }
    if (d !== null) {
      const from = tileIndex(w, k.x, k.y);
      // Positions are kept normalised; walking off one edge comes back on the opposite one.
      const tx = wrapX(w, k.x + DX[d]);
      const ty = wrapY(w, k.y + DY[d]);
      const to = tileIndex(w, tx, ty);
      // Up to maxStack walkers share a tile (they hop on each other), but never two heading the same way.
      if (stack[to]! < rules.maxStack && dirCount[to * 4 + d] === 0) {
        dirCount[from * 4 + k.dir]!--;
        stack[from]!--;
        dirCount[to * 4 + d]!++;
        stack[to]!++;
        const hops = w.content.paths[w.path[to]! - 1]!.hops;
        const fromPath = w.path[from]!;
        const speedup = fromPath !== 0 && hops < w.content.paths[fromPath - 1]!.hops ? rules.speedupPenaltyHops : 0;
        k.x = tx;
        k.y = ty;
        k.dir = d;
        k.cd = hops + speedup - 1;
        // Groundhogs only drop off or pick up on arriving at a tile, never while standing still.
        interact(w, k);
      }
    }
  }
}

/** Neighbouring entity tiles in priority order: front, right, left. */
function* neighbours(w: World, k: Walker): Generator<{ e: Entity; x: number; y: number }> {
  for (const d of [k.dir, right(k.dir), left(k.dir)]) {
    const x = wrapX(w, k.x + DX[d]);
    const y = wrapY(w, k.y + DY[d]);
    const id = w.occ[tileIndex(w, x, y)]!;
    if (id === NONE) continue;
    yield { e: w.entities[id]!, x, y };
  }
}

/** One interaction per hop: drop the carried good if anything beside will take it, otherwise pick one up. */
function interact(w: World, k: Walker) {
  if (k.carry !== NONE) {
    for (const { e, x, y } of neighbours(w, k)) {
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
  for (const { e, x, y } of neighbours(w, k)) {
    if (e.kind === 'node' && e.stock > 0) {
      const good = nodeGood(w, e);
      if (good === NONE) continue;
      e.stock--;
      k.carry = good;
      k.carryBy = bit(w.owner[tileIndex(w, e.x, e.y)]!);
      return;
    }
    if (roleAt(w, e, x, y) === 'out' && e.output !== NONE) {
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
