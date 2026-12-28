import { useMutation } from 'convex/react';
import { ConvexError } from 'convex/values';
import { useEffect, useState } from 'react';
import { NONE, type World } from '@groundhog/sim';
import type { NetGame } from '#/game/net-game.ts';
import { playerName } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { HERE_EVERY_MS, UNUSED_SEAT_MS } from '../../convex/limits';
import type { MapControls } from './Game.tsx';
import { GoodIcon } from './Picture.tsx';
import { SignInWithDiscord } from './SignIn.tsx';
import { Swatch } from './Swatch.tsx';
import { useGame } from './use-game.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface Props {
  worldId: Id<'worlds'>;
  sessionId: string;
  game: NetGame;
}

/**
 * A shared world's name, which opens the list of its players, with a way for a player to leave.
 * `onChange` is called when the seat this page plays is no longer the caller's, wherever that was changed.
 */
export function Players({ worldId, sessionId, game, map, onChange }: Props & { map: MapControls; onChange: () => void }) {
  const { player: playing, world } = game;
  const [open, setOpen] = useState(false);
  const now = useNow();
  const seats = useGame(game, (g) => g.seats);
  const visit = useMutation(api.seats.visit);
  const changed = !!seats && seats.mine !== playing;
  useEffect(() => {
    if (changed) onChange();
  }, [changed, onChange]);
  // Being here keeps the seat, shows the others who is online, and keeps the world from being cleared.
  useEffect(() => {
    const here = () => {
      if (document.visibilityState === 'visible') visit({ worldId, sessionId }).catch(() => {});
    };
    here();
    const timer = setInterval(here, playing === null ? HOUR : HERE_EVERY_MS);
    document.addEventListener('visibilitychange', here);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', here);
    };
  }, [visit, worldId, sessionId, playing]);

  if (!seats || changed) return null;
  const here = seats.seats.filter((s, i) => s && (s.online || i === playing)).length;
  const taken = seats.seats.filter((s) => s).length;
  const burrow = (seat: number) => world.entities.find((e) => e?.kind === 'burrow' && e.owner === seat);
  return (
    <div className="players-wrap">
      <button className="panel who" aria-expanded={open} title="Players" onClick={() => setOpen((v) => !v)}>
        <strong>{game.name}</strong>
        <div className="muted">
          {playing === null ? 'watching' : `${taken} of ${seats.seats.length} seats taken`} · {here} here now
        </div>
      </button>
      {open && (
        <div className="panel players" role="region" aria-label="Players">
          <ul>
            {seats.seats.map((s, seat) => {
              const home = burrow(seat);
              return (
                <li key={seat} className={s ? '' : 'free'}>
                  <Swatch seat={seat} />
                  <Gem world={world} seat={seat} />
                  <span>
                    {s ? s.name : 'Free'}
                    {seat === playing && ' (you)'} <span className="muted">{s && (s.online || seat === playing ? <span className="online">here now</span> : ago(now - s.seenAt))}</span>
                  </span>
                  {home && (
                    <button className="link" aria-label={`Show ${s ? s.name : `seat ${seat + 1}`} on the map`} onClick={() => map.lookAt(home.x + (home.w - 1) / 2, home.y + (home.h - 1) / 2)}>
                      Show
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {playing !== null && <Leave worldId={worldId} sessionId={sessionId} />}
        </div>
      )}
    </div>
  );
}

/** The gem of a seat, which only its player can dig up. */
function Gem({ world, seat }: { world: World; seat: number }) {
  const { gem } = world.players[seat]!;
  if (gem === NONE) return <span />;
  return (
    <span title={world.content.src.goods[gem]!.name}>
      <GoodIcon good={world.content.goodIds[gem]!} size={26} />
    </span>
  );
}

/** How long ago somebody was here. It is known to the hour. */
function ago(ms: number) {
  const hours = Math.floor(ms / HOUR);
  if (hours < 1) return 'here within the hour';
  return hours < 48 ? `here ${hours} hour${hours === 1 ? '' : 's'} ago` : `here ${Math.floor(hours / 24)} days ago`;
}

/** For whoever only watches: a panel to take a seat from. */
export function Take(props: Props) {
  const seats = useGame(props.game, (g) => g.seats);
  return seats && seats.mine === null ? <Offer {...props} seats={seats} /> : null;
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
export function useAttempt() {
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

function Offer({ worldId, sessionId, game, seats }: Props & { seats: NonNullable<NetGame['seats']> }) {
  const { world } = game;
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
                  <Swatch seat={seat} />
                  <Gem world={world} seat={seat} />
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

function Leave({ worldId, sessionId }: Omit<Props, 'game'>) {
  const leave = useMutation(api.seats.leave);
  const { attempt, busy, alert } = useAttempt();
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="link leave" onClick={() => setAsking(true)}>
        Leave seat
      </button>
    );
  return (
    <div className="leave" role="region" aria-label="Leave seat">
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
