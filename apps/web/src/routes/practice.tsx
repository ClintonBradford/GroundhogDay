import { createFileRoute } from '@tanstack/react-router';
import { Game } from '#/components/Game.tsx';

export const Route = createFileRoute('/practice')({ component: Practice });

/** Single-player practice: a private world with a pausable, speedable clock. ?seed=N for a reproducible map. */
function Practice() {
  return (
    <Game
      load={async () => {
        const { LocalGame } = await import('#/game/local-game.ts');
        const seed = Number(new URLSearchParams(window.location.search).get('seed'));
        return new LocalGame(Number.isFinite(seed) && seed > 0 ? seed : undefined);
      }}
    />
  );
}
