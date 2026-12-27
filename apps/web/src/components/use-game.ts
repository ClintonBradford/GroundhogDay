import { useSyncExternalStore } from 'react';
import type { GameSource } from '#/game/source.ts';

/** Something the game knows, kept up to date. `read` must give the same thing for as long as nothing has changed. */
export function useGame<G extends GameSource, T>(game: G, read: (game: G) => T): T {
  const get = () => read(game);
  return useSyncExternalStore(game.subscribe, get, get);
}
