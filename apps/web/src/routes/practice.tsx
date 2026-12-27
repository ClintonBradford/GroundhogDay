import { createFileRoute } from '@tanstack/react-router';
import { Game } from '#/components/Game.tsx';
import { Guide } from '#/components/Guide.tsx';
import { GUIDE, guideSeen } from '#/game/guide.ts';

export const Route = createFileRoute('/practice')({ component: Practice });

/**
 * Single-player practice: a private world with a pausable, speedable clock. The first time, and with ?guide, it is the
 * guide's map. ?seed=N gives a reproducible one.
 */
function Practice() {
  return (
    <Game
      load={async () => {
        const { LocalGame } = await import('#/game/local-game.ts');
        const asked = new URLSearchParams(window.location.search);
        const seed = Number(asked.get('seed'));
        if (Number.isFinite(seed) && seed > 0) return new LocalGame(seed);
        return new LocalGame(asked.has('guide') || !guideSeen() ? GUIDE.seed : undefined);
      }}
      extras={(game, map) => ({ side: <Guide game={game} map={map} /> })}
    />
  );
}
