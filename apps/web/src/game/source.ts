import type { CheckedContent } from '@groundhog/content';
import type { Command, World } from '@groundhog/sim';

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
  /** Short status line for the HUD (connection, players), or null. */
  readonly status: string | null;
  setSpeed(speed: number): void;
  submit(cmd: Command): void;
  /** Advance the clock; called once per animation frame. */
  update(now: number): void;
  subscribe: (fn: () => void) => () => void;
  getVersion: () => number;
  destroy(): void;
}
