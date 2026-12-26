import type { CheckedContent } from '@groundhog/content';
import {
  advance,
  cycleLength,
  fastForward,
  fromSnapshot,
  hashString,
  SIM_RULES,
  toSnapshot,
  unpackSnapshot,
  type Command,
  type Scheduled,
  type Snapshot,
  type World,
} from '@groundhog/sim';
import type { ConvexReactClient } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { COMMAND_PAGE, CONTENT, contentOf, LIVE_COMMAND_PAGE, SNAPSHOT_MARGIN_MS } from '../../convex/game';
import { CommandFeed } from './command-feed.ts';
import type { GameSource } from './source.ts';

/** What to tell a player whose page is older than the server. A new page can take a few minutes to arrive (docs/DEPLOY.md). */
export const OUTDATED = 'The game has been updated. Reload the page to go on playing; if this message stays, try again in a few minutes.';

/** Whether this page can play a world as the server does. */
export const canPlay = (world: { content: string; rules: number }) => world.rules === SIM_RULES && Object.hasOwn(CONTENT, world.content);

/** Local checkpoints for rollback: one every this many hops, and at every cycle boundary. */
const CHECKPOINT_EVERY = 16;
const KEEP_CHECKPOINTS = 80;
/** Most hops simulated in one frame before yielding (catching up after a background tab). */
const FRAME_BUDGET_HOPS = 20_000;

interface Checkpoint {
  tick: number;
  snap: Snapshot;
}

export interface NetGameInit {
  client: ConvexReactClient;
  worldId: Id<'worlds'>;
  sessionId: string;
  /** The caller's seat, or null to watch. */
  seat: number | null;
  world: { name: string; startedAt: number; hopMs: number; content: string };
  snapshot: { tick: number; hash: number; data: string };
  /** Server clock minus local clock, in ms. */
  clockOffset: number;
}

/**
 * Follows a shared world: replays the server's command log on the server's clock.
 *
 * - Commands are sent to the server, which gives each a tick slightly in the future and a sequence number.
 *   They show as ghosts until they come back in the log.
 * - A command that arrives for a tick already simulated triggers a rollback to the latest local checkpoint
 *   at or before it, then a replay.
 * - Each server snapshot's hash is compared with the local state at that tick; a mismatch resyncs from it.
 */
export class NetGame implements GameSource {
  readonly content: CheckedContent;
  world: World;
  readonly player: number | null;
  readonly hopMs: number;
  readonly speed = 1;
  readonly canChangeSpeed = false;
  lastHopAt = 0;
  private log: Scheduled[] = [];
  /** Commands already in the log, by `tick:seq` (unique per world). */
  private seen = new Set<string>();
  /** Sent commands not yet back in the log, shown as ghosts; `at` is their place once the server replies. */
  private submissions: Array<{ cmd: Command; at: string | null }> = [];
  private checkpoints: Checkpoint[] = [];
  private commands: CommandFeed;
  private stopSnapshots: (() => void) | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  private resyncs = 0;
  private rollbacks = 0;
  private notice: string | null = null;
  /** The server's newest snapshot, until `update` has compared it with local state. */
  private unchecked: { tick: number; hash: number; rules: number } | null = null;
  /** The server has moved on to other simulation rules, so this page no longer shows the world as it is. */
  private outdated = false;
  /** Waiting for a snapshot to catch up from, rather than simulating everything missed. */
  private waiting = false;
  /** Why the last command wasn't accepted, until one is. */
  private sendError: string | null = null;

  constructor(private init: NetGameInit) {
    this.content = contentOf(init.world);
    this.player = init.seat;
    this.hopMs = init.world.hopMs;
    this.world = this.load(init.snapshot.data);
    this.saveCheckpoint();
    this.commands = new CommandFeed({
      pageSize: { catchUp: COMMAND_PAGE, live: LIVE_COMMAND_PAGE },
      fetch: (after, limit) => init.client.query(api.commands.after, { worldId: init.worldId, after, limit }),
      watch: (after, limit) => init.client.watchQuery(api.commands.after, { worldId: init.worldId, after, limit }),
      // The server trusts commands this old to have committed when it takes a snapshot; so do we.
      settledTick: () => this.serverTick() - Math.ceil(SNAPSHOT_MARGIN_MS / this.hopMs),
      onRows: (rows) => this.receive(rows),
      onError: (e) => (this.notice = `commands: ${e instanceof Error ? e.message : String(e)}`),
    });
    this.commands.start({ tick: init.snapshot.tick, seq: -1 });
    this.watchSnapshots();
  }

  get pending(): readonly Command[] {
    return this.submissions.map((s) => s.cmd);
  }

  get status() {
    const parts = [`${this.init.world.name} · ${this.player === null ? 'watching' : `seat ${this.player + 1}`}`];
    if (this.rollbacks) parts.push(`${this.rollbacks} rollback${this.rollbacks > 1 ? 's' : ''}`);
    if (this.resyncs) parts.push(`${this.resyncs} resync${this.resyncs > 1 ? 's' : ''}`);
    if (this.outdated) parts.push(OUTDATED);
    if (this.sendError) parts.push(this.sendError);
    if (this.notice) parts.push(this.notice);
    return parts.join(' · ');
  }

  /** The world tick the server clock says it is now. */
  private serverTick() {
    return Math.floor((Date.now() + this.init.clockOffset - this.init.world.startedAt) / this.hopMs);
  }

  setSpeed() {}

  submit(cmd: Command) {
    // It was meant for the world this page shows.
    if (this.outdated || this.player === null) return;
    const entry = { cmd, at: null as string | null };
    this.submissions.push(entry);
    this.emit();
    const { player: _player, ...args } = cmd;
    const send = () => this.init.client.mutation(api.commands.submit, { worldId: this.init.worldId, sessionId: this.init.sessionId, cmd: args });
    // A refusal (ConvexError) is final; anything else (a dropped connection, a write conflict) is tried once more.
    send()
      .catch((e: unknown) => {
        if (e instanceof ConvexError) throw e;
        return send();
      })
      .then(({ tick, seq }) => {
        this.sendError = null;
        entry.at = `${tick}:${seq}`;
        if (this.seen.has(entry.at)) this.dropSubmission(entry);
      })
      .catch((e: unknown) => {
        this.sendError = `send failed: ${e instanceof ConvexError ? String(e.data) : e instanceof Error ? e.message : String(e)}`;
        this.dropSubmission(entry);
      });
  }

  private dropSubmission(entry: { at: string | null }) {
    this.submissions = this.submissions.filter((s) => s !== entry);
    this.emit();
  }

  update(now: number) {
    this.check();
    const target = this.serverTick();
    if (this.waiting || target <= this.world.tick) return;
    this.advanceTo(target);
    const intoHop = (Date.now() + this.init.clockOffset - this.init.world.startedAt) % this.hopMs;
    this.lastHopAt = now - intoHop;
    this.emit();
  }

  private advanceTo(target: number) {
    const w0 = this.world.tick;
    const cycle = cycleLength(this.world);
    while (this.world.tick < target && this.world.tick - w0 < FRAME_BUDGET_HOPS) {
      const t = this.world.tick;
      // Long quiet stretches (rejoining, a backgrounded tab) are fast-forwarded by whole days.
      const quietUntil = this.nextCommandTick(t);
      if (target - t > 2 * cycle && quietUntil > t + 2 * cycle) {
        const to = Math.min(target, quietUntil);
        fastForward(this.world, to - (to % cycle));
        this.saveCheckpoint();
        continue;
      }
      const nextCheckpoint = Math.min((Math.floor(t / CHECKPOINT_EVERY) + 1) * CHECKPOINT_EVERY, (Math.floor(t / cycle) + 1) * cycle);
      advance(this.world, this.log, Math.min(target, nextCheckpoint));
      if (this.world.tick % CHECKPOINT_EVERY === 0 || this.world.tick % cycle === 0) this.saveCheckpoint();
    }
  }

  private nextCommandTick(from: number) {
    for (const c of this.log) if (c.tick >= from) return c.tick;
    return Infinity;
  }

  private saveCheckpoint() {
    const tick = this.world.tick;
    if (this.checkpoints.at(-1)?.tick === tick) return;
    this.checkpoints.push({ tick, snap: toSnapshot(this.world) });
    if (this.checkpoints.length > KEEP_CHECKPOINTS) this.checkpoints.shift();
  }

  /** Add rows of the command log, most of which may be here already. */
  private receive(rows: readonly Scheduled[]) {
    let earliestLate = Infinity;
    let added = false;
    for (const r of rows) {
      const at = `${r.tick}:${r.seq}`;
      if (this.seen.has(at)) continue;
      this.seen.add(at);
      this.log.push(r);
      added = true;
      if (r.tick < this.world.tick) earliestLate = Math.min(earliestLate, r.tick);
      const mine = this.submissions.find((s) => s.at === at);
      if (mine) this.dropSubmission(mine);
    }
    if (added) {
      this.log.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
      if (earliestLate < Infinity) this.rollback(earliestLate);
    }
    if (added) this.emit();
  }

  /** Rewind to the latest checkpoint at or before `tick` and replay to where we were. */
  private rollback(tick: number) {
    const cp = [...this.checkpoints].reverse().find((c) => c.tick <= tick);
    if (!cp) {
      // Older than any local checkpoint: start again from the server's latest snapshot, as a reload would.
      void this.resync();
      return;
    }
    const resumeAt = this.world.tick;
    this.world = fromSnapshot(this.content, cp.snap);
    this.checkpoints = this.checkpoints.filter((c) => c.tick <= cp.tick);
    this.rollbacks++;
    this.advanceTo(resumeAt);
  }

  private watchSnapshots() {
    const watch = this.init.client.watchQuery(api.snapshots.latestHash, { worldId: this.init.worldId });
    this.stopSnapshots = watch.onUpdate(() => {
      try {
        this.unchecked = watch.localQueryResult() ?? null;
      } catch {
        // Try again when it next changes.
      }
    });
  }

  /**
   * Compare the server's newest snapshot with local state at the same tick, and resync if they differ. Runs
   * from `update`, not as the hash arrives: commands that came with it are in the log by then, and a
   * backgrounded tab, which gets no updates, downloads one snapshot on its return rather than every one.
   */
  private check() {
    const snap = this.unchecked;
    if (!snap) return;
    this.unchecked = null;
    this.outdated = snap.rules !== SIM_RULES;
    // Reported by `status`. Starting again from the snapshot wouldn't help: we would only drift from it again.
    if (this.outdated) return this.emit();
    const cp = this.checkpoints.find((c) => c.tick === snap.tick);
    if (cp && hashString(JSON.stringify(cp.snap)) === snap.hash) return;
    this.waiting = snap.tick > this.world.tick;
    void this.resync();
  }

  /** Start again from the server's latest snapshot. If it can't be had, carry on from local state. */
  private async resync() {
    try {
      const snap = await this.init.client.query(api.snapshots.latest, { worldId: this.init.worldId, packed: true });
      if (snap) this.restart(snap);
      else this.notice = 'this world is gone';
    } catch (e) {
      this.notice = `resync failed: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      this.waiting = false;
    }
  }

  private load(data: string) {
    return fromSnapshot(this.content, unpackSnapshot(this.content, data));
  }

  private restart(snap: { tick: number; data: string }) {
    const resumeAt = Math.max(this.world.tick, snap.tick);
    this.world = this.load(snap.data);
    this.checkpoints = [];
    this.saveCheckpoint();
    this.resyncs++;
    this.advanceTo(resumeAt);
    this.emit();
  }

  /** Hash of local state at a checkpoint tick, for tests. */
  hashAt(tick: number) {
    const cp = this.checkpoints.find((c) => c.tick === tick);
    return cp ? hashString(JSON.stringify(cp.snap)) : null;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  destroy() {
    this.commands.stop();
    this.stopSnapshots?.();
    this.listeners.clear();
  }

  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}

/** Estimate server clock minus local clock from a few round trips. */
export async function measureClockOffset(client: ConvexReactClient) {
  let best = { rtt: Infinity, offset: 0 };
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const server = await client.mutation(api.worlds.now, {});
    const t1 = Date.now();
    if (t1 - t0 < best.rtt) best = { rtt: t1 - t0, offset: server - (t0 + t1) / 2 };
  }
  return best.offset;
}
