import { createFileRoute } from '@tanstack/react-router';
import { useConvex } from 'convex/react';
import { Game } from '#/components/Game.tsx';
import { playerName, sessionId } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

export const Route = createFileRoute('/w/$worldId')({ component: SharedWorld });

const GONE = "This world isn't here. Worlds are cleared after a week with no one playing or visiting.";

/** A shared world: take (or retake) a seat, load the latest snapshot and follow the command log. */
function SharedWorld() {
  const { worldId } = Route.useParams();
  const convex = useConvex();
  return (
    <Game
      load={async () => {
        const id = worldId as Id<'worlds'>;
        const session = sessionId();
        if (!(await convex.query(api.worlds.get, { worldId: id }))) throw new Error(GONE);
        const seat = await convex.mutation(api.worlds.join, { worldId: id, sessionId: session, name: playerName() });
        const world = await convex.query(api.worlds.get, { worldId: id });
        const snapshot = await convex.query(api.snapshots.latest, { worldId: id, packed: true });
        if (!world || !snapshot) throw new Error(GONE);
        const { canPlay, NetGame, measureClockOffset, OUTDATED } = await import('#/game/net-game.ts');
        if (!canPlay(world)) throw new Error(OUTDATED);
        const clockOffset = await measureClockOffset(convex);
        return new NetGame({ client: convex, worldId: id, sessionId: session, seat, world, snapshot, clockOffset });
      }}
    />
  );
}
