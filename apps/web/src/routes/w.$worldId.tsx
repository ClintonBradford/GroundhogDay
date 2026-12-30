import { createFileRoute } from '@tanstack/react-router';
import { useConvex, useConvexAuth } from 'convex/react';
import { useCallback, useEffect, useState } from 'react';
import { Game } from '#/components/Game.tsx';
import { Away } from '#/components/Away.tsx';
import { Chat } from '#/components/Chat.tsx';
import { Players, Take } from '#/components/Seats.tsx';
import { sessionId } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

export const Route = createFileRoute('/w/$worldId')({ component: SharedWorld });

const GONE = "This world isn't here. Worlds are cleared after a week with no one playing or visiting.";

/** A shared world: load the latest snapshot and follow the command log, playing the caller's seat or, without one, watching. */
function SharedWorld() {
  const worldId = Route.useParams().worldId as Id<'worlds'>;
  const convex = useConvex();
  const auth = useConvexAuth();
  // The session lives in localStorage, which only the browser has.
  const [session, setSession] = useState<string | null>(null);
  useEffect(() => setSession(sessionId()), []);
  // Taking or losing a seat starts the page's game again, as whoever the caller is now.
  const [round, setRound] = useState(0);
  const restart = useCallback(() => setRound((r) => r + 1), []);
  if (!session || auth.isLoading) return <div className="loading">Waking the groundhogs…</div>;
  return (
    <Game
      key={`${worldId} ${round}`}
      load={async () => {
        const [world, seats, snapshot] = await Promise.all([
          convex.query(api.worlds.get, { worldId }),
          convex.query(api.seats.of, { worldId, sessionId: session }),
          convex.query(api.snapshots.latest, { worldId, packed: true }),
        ]);
        if (!world || !seats || !snapshot) throw new Error(GONE);
        const { canPlay, NetGame, measureClockOffset, OUTDATED } = await import('#/game/net-game.ts');
        if (!canPlay(world)) throw new Error(OUTDATED);
        const clockOffset = await measureClockOffset(convex);
        return new NetGame({ client: convex, worldId, sessionId: session, seat: seats.mine, world, snapshot, clockOffset });
      }}
      extras={(game, map) => ({
        top: <Players worldId={worldId} sessionId={session} game={game} map={map} onChange={restart} />,
        side: game.player !== null && (
          <>
            <Chat worldId={worldId} sessionId={session} game={game} map={map} />
            <Away worldId={worldId} game={game} player={game.player} />
          </>
        ),
        bottom: game.player === null && <Take worldId={worldId} sessionId={session} game={game} />,
      })}
    />
  );
}
