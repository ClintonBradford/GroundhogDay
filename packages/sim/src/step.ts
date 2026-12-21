import { ANY_SPECIAL } from '@groundhog/content';
import { applyCommand, type Command, type Scheduled } from './commands.ts';
import { back, DX, DY, left, right, type Dir } from './geom.ts';
import {
  cycleLength,
  inBounds,
  NONE,
  roleAt,
  slotAt,
  tileIndex,
  workshopAccepts,
  workshopInputs,
  type Entity,
  type Walker,
  type World,
} from './world.ts';

/**
 * Advance the world by one hop. Order within a hop (docs/RULES.md §5):
 *  1. dawn or dusk transitions;
 *  2. this hop's commands, in server order;
 *  3. walkers, in id order: move, then drop off or pick up one good;
 *  4. workshops with complete inputs consume them; products are available from the next hop.
 */
export function step(w: World, commands: readonly Command[] = []) {
  const rules = w.content.src.rules;
  const phase = w.tick % cycleLength(w);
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
  w.tick++;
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

function dawn(w: World) {
  for (const p of w.players) {
    if (w.tick > 0) p.lastDayIncome = p.dayIncome;
    p.dayIncome = 0;
  }
  w.walkers = [];
  const clear = w.content.src.rules.clearWorkshopsAtDawn;
  for (const e of w.entities) {
    if (!e) continue;
    if (e.kind === 'node') e.stock = w.content.nodes.get(e.def)!.yield;
    else if (e.kind === 'workshop' && clear) {
      e.slots.fill(NONE);
      e.output = NONE;
    } else if (e.kind === 'home') {
      const n = w.content.buildings.get(e.def)!.walkers;
      for (let k = 0; k < n; k++) w.walkers.push({ id: w.nextWalkerId++, x: e.x, y: e.y, dir: e.rot, cd: 0, carry: NONE, home: e.id });
    }
  }
}

function walkable(w: World, x: number, y: number) {
  if (!inBounds(w, x, y)) return false;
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
    // Straight, else right, else left; turn back only at a dead end.
    let d: Dir | null = null;
    for (const c of [k.dir, right(k.dir), left(k.dir), back(k.dir)] as Dir[]) {
      if (walkable(w, k.x + DX[c], k.y + DY[c])) {
        d = c;
        break;
      }
    }
    if (d !== null) {
      const from = tileIndex(w, k.x, k.y);
      const tx = k.x + DX[d];
      const ty = k.y + DY[d];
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
      }
    }
    interact(w, k);
  }
}

/** Neighbouring entity tiles in priority order: front, right, left. */
function* neighbours(w: World, k: Walker): Generator<{ e: Entity; x: number; y: number }> {
  for (const d of [k.dir, right(k.dir), left(k.dir)]) {
    const x = k.x + DX[d];
    const y = k.y + DY[d];
    if (!inBounds(w, x, y)) continue;
    const id = w.occ[tileIndex(w, x, y)]!;
    if (id === NONE) continue;
    yield { e: w.entities[id]!, x, y };
  }
}

/** One interaction per hop: drop the carried good if anything beside will take it, otherwise pick one up. */
function interact(w: World, k: Walker) {
  if (k.carry !== NONE) {
    for (const { e, x, y } of neighbours(w, k)) {
      const role = roleAt(e, x, y);
      if (role === 'sell') {
        const p = w.players[e.owner]!;
        const value = w.content.values[k.carry]!;
        p.money += value;
        p.dayIncome += value;
        k.carry = NONE;
        return;
      }
      if (role === 'in' && e.slots[slotAt(e, x, y)] === NONE && workshopAccepts(w, e, k.carry)) {
        e.slots[slotAt(e, x, y)] = k.carry;
        k.carry = NONE;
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
      return;
    }
    if (roleAt(e, x, y) === 'out' && e.output !== NONE) {
      k.carry = e.output;
      e.output = NONE;
      return;
    }
  }
}

function nodeGood(w: World, e: Entity): number {
  const def = w.content.nodes.get(e.def)!;
  if (def.good !== ANY_SPECIAL) return w.content.goodIndex.get(def.good)!;
  // Veins yield the special good of whoever's territory they are in; frozen veins yield nothing.
  const owner = w.owner[tileIndex(w, e.x, e.y)]!;
  return owner === NONE ? NONE : w.players[owner]!.special;
}

function craft(w: World) {
  for (const e of w.entities) {
    if (!e || e.kind !== 'workshop' || e.output !== NONE) continue;
    const inputs = workshopInputs(w, e);
    if (!inputs) continue;
    if (e.slots.filter((g) => g !== NONE).length !== inputs.length) continue;
    e.output = w.content.goodIndex.get(w.content.recipes.get(e.recipe!)!.output)!;
    e.slots.fill(NONE);
  }
}
