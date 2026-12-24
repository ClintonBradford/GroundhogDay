import { rebuildCommands, type Built, type Command } from '@groundhog/sim';

/** How many demolitions (single removals, drag strokes or clears) can be undone. */
const KEEP = 30;

/**
 * Recent demolitions, kept so they can be undone. Each group is one click, one drag stroke or one clear.
 * Undo rebuilds the group with `rebuild` commands (several, sent in order, for a large group): everything
 * is paid for again at today's prices (which, because demolishing refunds the latest price, comes to what
 * the demolition refunded), and anything whose spot has since been taken is skipped.
 */
export class DemolishHistory {
  private groups: Built[][] = [];
  private open: Built[] | null = null;
  private listeners = new Set<() => void>();

  /** Tells maypoles (and any other territory-claiming building) apart, from content. */
  constructor(private isTower: (building: string) => boolean) {}
  private version = 0;

  /** Start collecting a drag stroke. */
  begin() {
    this.open = [];
  }

  record(item: Built) {
    if (this.open) this.open.push(item);
    else this.push([item]);
  }

  /** Finish a drag stroke. */
  end() {
    const g = this.open;
    this.open = null;
    if (g?.length) this.push(g);
  }

  push(items: Built[]) {
    this.groups.push(items);
    if (this.groups.length > KEEP) this.groups.shift();
    this.emit();
  }

  get size() {
    return this.groups.length;
  }

  /** The commands that undo the most recent demolition, removing it from the history. */
  undo(player: number): Command[] {
    const g = this.groups.pop();
    if (!g) return [];
    this.emit();
    // Maypoles first (they melt the ground), then buildings, then paths.
    const rank = (b: Built) => (b.kind === 'path' ? 2 : this.isTower(b.building) ? 0 : 1);
    const items = [...g].sort((a, b) => rank(a) - rank(b));
    return rebuildCommands(player, items);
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
