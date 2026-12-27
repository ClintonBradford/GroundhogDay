import type { Scheduled } from '@groundhog/sim';

/** A position in the command log, which sorts by tick, then seq. */
export interface Cursor {
  tick: number;
  seq: number;
}

/** A live query for one page of the log (the parts of Convex's Watch used here). */
export interface PageWatch {
  localQueryResult(): readonly Scheduled[] | undefined;
  onUpdate(callback: () => void): () => void;
}

export interface CommandFeedOptions {
  /** Rows in a full page, when catching up and when live. */
  pageSize: { catchUp: number; live: number };
  /** Read up to `limit` commands after a cursor, once. */
  fetch: (after: Cursor, limit: number) => Promise<readonly Scheduled[]>;
  /** Subscribe to the first `limit` commands after a cursor. */
  watch: (after: Cursor, limit: number) => PageWatch;
  /** Commands with ticks below this have all committed, so no more can appear there. */
  settledTick: () => number;
  /** Receives rows in no particular order between calls, often including ones passed before. */
  onRows: (rows: readonly Scheduled[]) => void;
  onError: (e: unknown) => void;
  /** Everything there was at the start has been read. */
  onLive?: () => void;
}

/**
 * Catches up on the command log in large pages read once, then follows it as a chain of small live pages,
 * each starting after the last row of the one before. The server sends a live page again in full whenever a
 * command lands in it, so its size is what each new command costs.
 *
 * Players don't share a counter, so a command can commit after others that sort later. A full page therefore
 * stays subscribed until its ticks have settled: a command that lands inside it still arrives. That pushes
 * the page's last row earlier, and the chain is then followed again from there, so nothing falls between pages.
 */
export class CommandFeed {
  private pages: Array<{ after: Cursor; watch: PageWatch; stop: () => void }> = [];
  /** Changes on every start and stop, so that a catch-up still under way knows to give up. */
  private run = 0;

  constructor(private options: CommandFeedOptions) {}

  start(after: Cursor) {
    this.stop();
    void this.catchUp(after, this.run);
  }

  stop() {
    this.run++;
    this.closeFrom(0);
  }

  /** Read what has settled, which can't change any more, then go live from there. */
  private async catchUp(after: Cursor, run: number) {
    const { fetch, settledTick, onRows, onError, pageSize } = this.options;
    try {
      for (let more = true; more; ) {
        // Asked before reading: by the time the rows arrive, commands they missed may count as settled.
        const settled = settledTick();
        const rows = await fetch(after, pageSize.catchUp);
        if (run !== this.run) return;
        onRows(rows);
        const last = rows.filter((r) => r.tick < settled).at(-1);
        if (last) after = { tick: last.tick, seq: last.seq };
        more = rows.length >= pageSize.catchUp && last === rows.at(-1);
      }
      this.options.onLive?.();
    } catch (e) {
      if (run !== this.run) return;
      onError(e);
    }
    this.open(after);
    this.pull();
  }

  private open(after: Cursor) {
    const watch = this.options.watch(after, this.options.pageSize.live);
    this.pages.push({ after, watch, stop: watch.onUpdate(() => this.pull()) });
  }

  private closeFrom(index: number) {
    for (const p of this.pages.splice(index)) p.stop();
  }

  /** Read every page, not just the one that changed, so none is dropped with rows still unread. */
  private pull() {
    for (let i = 0; i < this.pages.length; i++) {
      let rows;
      try {
        rows = this.pages[i]!.watch.localQueryResult();
      } catch (e) {
        this.options.onError(e);
        return;
      }
      // Still loading: keep the pages after it as they are.
      if (!rows) continue;
      this.options.onRows(rows);
      const last = rows[rows.length - 1];
      if (rows.length < this.options.pageSize.live || !last) continue;
      const next = this.pages[i + 1];
      if (next && next.after.tick === last.tick && next.after.seq === last.seq) continue;
      // Pruning old commands moves a page's end later, over rows the next page already follows.
      if (next && (next.after.tick - last.tick || next.after.seq - last.seq) < 0) continue;
      this.closeFrom(i + 1);
      this.open({ tick: last.tick, seq: last.seq });
    }
    // A page ends where the next begins; once that has settled, nothing more can appear in it.
    const settled = this.options.settledTick();
    while (this.pages.length > 1 && this.pages[1]!.after.tick < settled) this.pages.shift()!.stop();
  }
}
