import type { CheckedContent } from '@groundhog/content';
import type { Command, World } from '@groundhog/sim';

/** Somebody with a seat in a shared world. */
export interface Person {
  name: string;
  /** Whether they have the world open now, and else when they last had. */
  online: boolean;
  seenAt: number;
}

/** A place that a player points at. */
export interface Ping {
  seat: number;
  x: number;
  y: number;
}

/** What the renderer and HUD need from a game, whether it runs locally or follows a shared world. */
export interface GameSource {
  readonly content: CheckedContent;
  /** The current world. A networked game may replace it (rollback, resync), so read it fresh each frame. */
  readonly world: World;
  /** The seat this page plays, or null if it only watches. */
  readonly player: number | null;
  readonly hopMs: number;
  /** Commands sent but not yet in effect, drawn as ghosts. */
  readonly pending: readonly Command[];
  readonly speed: number;
  readonly canChangeSpeed: boolean;
  /** performance.now() at which the current hop began, for animation. */
  readonly lastHopAt: number;
  /** What the world is called, or null for a private one. */
  readonly name: string | null;
  /** Who sits where, by seat (null: nobody), or null in a private world. */
  readonly people: ReadonlyArray<Person | null> | null;
  /** Where players are pointing just now. */
  readonly pings: readonly Ping[];
  /** What the players said last, in a shared world. */
  readonly messages?: ReadonlyArray<{ n: number; seat: number }>;
  /** What is wrong with the connection, or null. */
  readonly status: string | null;
  setSpeed(speed: number): void;
  submit(cmd: Command): void;
  /** Point at a tile for everybody to see. */
  point(x: number, y: number): void;
  /** Advance the clock; called once per animation frame. */
  update(now: number): void;
  subscribe: (fn: () => void) => () => void;
  getVersion: () => number;
  destroy(): void;
}
