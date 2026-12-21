import { checkContent, starterContent, type CheckedContent } from '@groundhog/content';
import { createWorld, cycleLength, step, type Command, type Scheduled, type World } from '@groundhog/sim';

/** Real time for one in-game day plus night (RULES §2: about 100 s). */
const CYCLE_MS = 100_000;

/**
 * Single-player game: owns a World, steps it on a fixed clock and records every command in a log,
 * exactly as a multiplayer client will replay the server's log.
 */
export class LocalGame {
  readonly content: CheckedContent;
  readonly world: World;
  readonly log: Scheduled[] = [];
  readonly hopMs: number;
  /** 0 pauses; 1 is real time. */
  speed = 1;
  /** Commands waiting for the next hop, shown as ghosts until then. */
  pending: Command[] = [];
  /** performance.now() of the most recent hop. */
  lastHopAt = 0;
  /** Bumped on every change, for React subscriptions. */
  version = 0;
  /** Bumped when paths, territory or buildings change, so the renderer knows to redraw the ground. */
  structureVersion = 0;
  private seq = 0;
  private accumulated = 0;
  private lastFrameAt: number | null = null;
  private listeners = new Set<() => void>();

  constructor(seed = Date.now() % 100000) {
    this.content = checkContent(starterContent);
    this.world = createWorld({ content: this.content, width: 48, height: 48, seed, players: [{ x: 24, y: 24 }] });
    this.hopMs = CYCLE_MS / cycleLength(this.world);
  }

  readonly player = 0;

  setSpeed(speed: number) {
    this.speed = speed;
    this.emit();
  }

  submit(cmd: Command) {
    this.pending.push(cmd);
    this.emit();
  }

  /** Advance the clock; call once per animation frame. */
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

  /** Fraction of the current hop elapsed, for smooth animation. */
  hopProgress(now: number) {
    return this.speed === 0 ? 1 : Math.min(1, (now - this.lastHopAt) / (this.hopMs / this.speed));
  }

  private hop(now: number) {
    const cmds = this.pending;
    this.pending = [];
    for (const cmd of cmds) this.log.push({ tick: this.world.tick, seq: this.seq++, cmd });
    const eventsBefore = this.world.events.length;
    step(this.world, cmds);
    this.lastHopAt = now;
    if (cmds.length > this.world.events.length - eventsBefore) this.structureVersion++;
    this.emit();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
