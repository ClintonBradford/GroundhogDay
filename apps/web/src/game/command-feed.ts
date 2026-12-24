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
  /** Rows in a full page. */
  pageSize: number;
  /** Subscribe to the first page of commands after a cursor. */
  watch(after: Cursor): PageWatch;
  /** Commands with ticks below this have all committed, so no more can appear there. */
  settledTick(): number;
  /** Receives rows in no particular order between calls, often including ones passed before. */
  onRows(rows: readonly Scheduled[]): void;
  onError(e: unknown): void;
}

/**
 * Follows the command log as a chain of live pages, each starting after the last row of the one before.
 *
 * Players don't share a counter, so a command can commit after others that sort later. A full page therefore
 * stays subscribed until its ticks have settled: a command that lands inside it still arrives. That pushes
 * the page's last row earlier, and the chain is then followed again from there, so nothing falls between pages.
 */
export class CommandFeed {
  private pages: Array<{ after: Cursor; watch: PageWatch; stop: () => void }> = [];

  constructor(private options: CommandFeedOptions) {}

  start(after: Cursor) {
    this.stop();
    this.open(after);
    this.pull();
  }

  stop() {
    this.closeFrom(0);
  }

  private open(after: Cursor) {
    const watch = this.options.watch(after);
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
      if (rows.length < this.options.pageSize || !last) continue;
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
