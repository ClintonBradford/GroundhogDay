import { dayOf, type Command } from '@groundhog/sim';
import type { GameSource } from './source.ts';

/** What there is to hear (sound.ts has how each sounds). */
export type Sound = 'road' | 'build' | 'demolish' | 'choose' | 'refused' | 'altar' | 'win' | 'ping' | 'message' | 'dawn';

/** Things that happened longer ago than this many hops aren't news, such as those a page catches up on. */
const NEWS_HOPS = 8;

function ofCommand(cmd: Command): Sound {
  switch (cmd.type) {
    case 'path':
      return cmd.path === null ? 'demolish' : 'road';
    case 'build':
    case 'move':
    case 'rebuild':
      return 'build';
    case 'demolish':
    case 'clear':
      return 'demolish';
    case 'setRecipe':
      return 'choose';
  }
}

/** Notices what happens in a game that should be heard: what the player does at once, and the rest as it takes effect. */
export class Ear {
  private commands = new WeakSet<Command>();
  /** Events heard already: a page that rewinds sees them happen again. */
  private events = new Map<string, number>();
  private pings = new Set<string>();
  private message: number | null;
  private day: number;

  constructor(private game: GameSource) {
    this.day = dayOf(game.world);
    this.message = game.messages?.at(-1)?.n ?? null;
    // Whatever was there before is old.
    this.hear();
  }

  /** What is new since it last listened. */
  hear(): Sound[] {
    const { game } = this;
    const w = game.world;
    const heard = new Set<Sound>();

    for (const cmd of game.pending)
      if (!this.commands.has(cmd)) {
        this.commands.add(cmd);
        heard.add(ofCommand(cmd));
      }

    for (const [key, tick] of this.events) if (tick <= w.tick - 2 * NEWS_HOPS) this.events.delete(key);
    for (let i = w.events.length - 1; i >= 0 && w.events[i]!.tick > w.tick - NEWS_HOPS; i--) {
      const e = w.events[i]!;
      const key = JSON.stringify(e);
      if (this.events.has(key)) continue;
      this.events.set(key, e.tick);
      if (e.kind === 'altar_filled') heard.add('altar');
      else if (e.kind === 'world_complete') heard.add('win');
      else if (e.player === game.player) heard.add('refused');
    }

    const pings = new Set(game.pings.filter((p) => p.seat !== game.player).map((p) => `${p.seat} ${p.x} ${p.y}`));
    for (const p of pings) if (!this.pings.has(p)) heard.add('ping');
    this.pings = pings;

    const said = game.messages?.at(-1);
    if (said && said.n !== this.message) {
      // The first there are to read may be old.
      if (this.message !== null && said.seat !== game.player) heard.add('message');
      this.message = said.n;
    }

    const day = dayOf(w);
    if (day === this.day + 1) heard.add('dawn');
    this.day = day;
    return [...heard];
  }
}
