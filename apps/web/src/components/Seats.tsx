import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { useEffect, useState } from 'react';
import type { World } from '@groundhog/sim';
import { ownerColour } from '#/game/palette.ts';
import { playerName } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { UNUSED_SEAT_MS } from '../../convex/limits';
import { GoodIcon } from './Picture.tsx';
import { SignInWithDiscord } from './SignIn.tsx';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * The seats of a shared world. Whoever only watches gets a panel to take one from; a player, a way to leave theirs.
 * `onChange` is called when the seat this page plays is no longer the caller's, wherever that was changed.
 */
export function Seats({ worldId, sessionId, playing, world, onChange }: { worldId: Id<'worlds'>; sessionId: string; playing: number | null; world: World; onChange: () => void }) {
  const seats = useQuery(api.seats.of, { worldId, sessionId });
  const visit = useMutation(api.seats.visit);
  const changed = !!seats && seats.mine !== playing;
  useEffect(() => {
    if (changed) onChange();
  }, [changed, onChange]);
  // Being here keeps the seat, and keeps the world from being cleared. The server only notes it hourly.
  useEffect(() => {
    const here = () => {
      if (document.visibilityState === 'visible') visit({ worldId, sessionId }).catch(() => {});
    };
    here();
    const timer = setInterval(here, HOUR);
    document.addEventListener('visibilitychange', here);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', here);
    };
  }, [visit, worldId, sessionId]);

  if (!seats || changed) return null;
  return playing === null ? <Take worldId={worldId} sessionId={sessionId} seats={seats} world={world} /> : <Leave worldId={worldId} sessionId={sessionId} />;
}

/** The time, to the minute. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Runs one of the seat mutations, and keeps what it was refused with. */
function useAttempt() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = async (act: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await act();
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const alert = error && (
    <p role="alert" className="alert">
      {error}
    </p>
  );
  return { attempt, busy, alert };
}

function Take({ worldId, sessionId, seats, world }: { worldId: Id<'worlds'>; sessionId: string; seats: NonNullable<ReturnType<typeof useQuery<typeof api.seats.of>>>; world: World }) {
  const join = useMutation(api.worlds.join);
  const { attempt, busy, alert } = useAttempt();
  const sit = (seat: number) => void attempt(() => join({ worldId, sessionId, name: playerName(), seat }));
  const now = useNow();
  const { claim } = seats;
  const open = seats.seats.flatMap((s, seat) => (seat !== claim && (!s || s.seenAt < now - UNUSED_SEAT_MS) ? [{ seat, sitter: s }] : []));
  const complete = world.completedAt !== null || (seats.completeAt !== null && seats.completeAt <= now);

  return (
    <div className="panel seats" role="region" aria-label="Seats">
      <strong>You're watching</strong>
      {complete ? (
        <p>This world is complete. Have a look around.</p>
      ) : !seats.canSit ? (
        <>
          <p>{claim !== null ? `Sign in with Discord to keep seat ${claim + 1}, which was taken in this browser.` : open.length ? 'Sign in with Discord to take a seat and play.' : 'Every seat is taken.'}</p>
          {(claim !== null || open.length > 0) && <SignInWithDiscord />}
        </>
      ) : (
        <>
          {claim !== null && (
            <p>
              Seat {claim + 1} was taken in this browser before you signed in.{' '}
              <button className="button" disabled={busy} onClick={() => sit(claim)}>
                Keep it
              </button>
            </p>
          )}
          {open.length > 0 ? (
            <ul>
              {open.map(({ seat, sitter }) => (
                <li key={seat}>
                  <span className="swatch" style={{ background: `#${ownerColour(seat).toString(16).padStart(6, '0')}` }} />
                  <GoodIcon good={world.content.goodIds[world.players[seat]!.gem]!} size={26} />
                  <span>
                    Seat {seat + 1} <span className="muted">{state(world, seat, sitter, now)}</span>
                  </span>
                  <button className="button" disabled={busy} onClick={() => sit(seat)} aria-label={`Sit in seat ${seat + 1}`}>
                    Sit here
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            claim === null && <p>Every seat is taken. One comes free when its player leaves, or stays away for {UNUSED_SEAT_MS / DAY} days.</p>
          )}
        </>
      )}
      {alert}
    </div>
  );
}

/** What somebody taking a seat would get. */
function state(world: World, seat: number, sitter: { name: string; seenAt: number } | null, now: number) {
  const buildings = world.entities.filter((e) => e && e.owner === seat && e.kind !== 'burrow' && e.kind !== 'node' && e.kind !== 'altar').length;
  const left = sitter && `${sitter.name} hasn't been here for ${Math.floor((now - sitter.seenAt) / DAY)} days`;
  const built = buildings > 0 && `comes with ${buildings} building${buildings === 1 ? '' : 's'}`;
  return [left, built].filter(Boolean).join(' · ') || 'nothing built yet';
}

function Leave({ worldId, sessionId }: { worldId: Id<'worlds'>; sessionId: string }) {
  const leave = useMutation(api.seats.leave);
  const { attempt, busy, alert } = useAttempt();
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="panel leave" onClick={() => setAsking(true)}>
        Leave seat
      </button>
    );
  return (
    <div className="panel leave" role="region" aria-label="Leave seat">
      Leave for good? Your land, buildings and money go to whoever sits here next.{' '}
      <button className="button" disabled={busy} onClick={() => void attempt(() => leave({ worldId, sessionId }))}>
        Leave
      </button>{' '}
      <button className="link" onClick={() => setAsking(false)}>
        Stay
      </button>
      {alert}
    </div>
  );
}
