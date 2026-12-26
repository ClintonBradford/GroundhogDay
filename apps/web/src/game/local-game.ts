import type { CheckedContent } from '@groundhog/content';
import { createWorld, cycleLength, step, type Command, type Scheduled, type World } from '@groundhog/sim';
import { contentOf, fertileSeed, NEW_WORLD_CONTENT } from '../../convex/game';
import type { GameSource } from './source.ts';

/** Real time for one in-game day plus night (RULES §2: about 100 s). */
const CYCLE_MS = 100_000;

/** One altar 18 tiles north of the burrow: two maypoles' worth of melting away. */
const LAYOUT = { width: 48, height: 48, players: [{ x: 24, y: 24 }], altars: [{ def: 'frost_altar', x: 24, y: 6 }] };

/**
 * Single-player practice game: owns a World, steps it on a local clock (which can be paused or sped up)
 * and records every command in a log, exactly as a multiplayer client replays the server's log.
 */
export class LocalGame implements GameSource {
  readonly content: CheckedContent;
  readonly world: World;
  readonly log: Scheduled[] = [];
  readonly hopMs: number;
  readonly player = 0;
  readonly canChangeSpeed = true;
  readonly status = null;
  /** 0 pauses; 1 is real time. */
  speed = 1;
  /** Commands waiting for the next hop, shown as ghosts until then. */
  pending: Command[] = [];
  lastHopAt = 0;
  private version = 0;
  private seq = 0;
  private accumulated = 0;
  private lastFrameAt: number | null = null;
  private listeners = new Set<() => void>();

  /** On the map of a given seed, or else on any that grows enough. */
  constructor(seed?: number) {
    this.content = contentOf({ content: NEW_WORLD_CONTENT });
    this.world = createWorld({ content: this.content, ...LAYOUT, seed: seed ?? fertileSeed(this.content, LAYOUT, Date.now() % 100000) });
    this.hopMs = CYCLE_MS / cycleLength(this.world);
  }

  setSpeed(speed: number) {
    this.speed = speed;
    this.emit();
  }

  submit(cmd: Command) {
    this.pending.push(cmd);
    this.emit();
  }

  update(now: number) {
    if (this.lastFrameAt === null) {
      this.lastFrameAt = now;
      this.lastHopAt = now;
    }
    this.accumulated += (now - this.lastFrameAt) * this.speed;
    this.lastFrameAt = now;
    let steps = 0;
    while (this.accumulated >= this.hopMs && steps < 8) {
      this.accumulated -= this.hopMs;
      this.hop(now);
      steps++;
    }
    if (steps === 8) this.accumulated = 0;
    // Pending commands should not wait out a pause.
    if (this.speed === 0 && this.pending.length) this.hop(now);
  }

  private hop(now: number) {
    const cmds = this.pending;
    this.pending = [];
    for (const cmd of cmds) this.log.push({ tick: this.world.tick, seq: this.seq++, cmd });
    step(this.world, cmds);
    this.lastHopAt = now;
    this.emit();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  destroy() {
    this.listeners.clear();
  }

  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
