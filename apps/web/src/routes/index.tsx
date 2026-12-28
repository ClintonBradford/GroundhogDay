import { convexQuery } from '@convex-dev/react-query';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useConvexAuth, useMutation, useQuery as useConvexQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { ConvexError } from 'convex/values';
import { useEffect, useState } from 'react';
import { SignedInAs, SignInWithDiscord } from '#/components/SignIn.tsx';
import { playerName, sessionId, setPlayerName } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';
import icon from '../icon.png?url';

export const Route = createFileRoute('/')({ component: Lobby });

function Lobby() {
  const worlds = useQuery(convexQuery(api.worlds.list, {}));
  const create = useMutation(api.worlds.create);
  const join = useMutation(api.worlds.join);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [worldName, setWorldName] = useState('');
  const [seats, setSeats] = useState(2);
  const [listed, setListed] = useState(false);
  const [fast, setFast] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const auth = useConvexAuth();
  const anonymousCreate = useConvexQuery(api.worlds.anonymousCreate);
  const canCreate = auth.isAuthenticated || anonymousCreate === true;
  // The session lives in localStorage, which only the browser has.
  const [session, setSession] = useState<string | null>(null);
  const mine = useConvexQuery(api.worlds.mine, session ? { sessionId: session } : 'skip');
  useEffect(() => {
    setName(playerName());
    setSession(sessionId());
  }, []);
  const now = useNowAt([...(worlds.data ?? []), ...(mine ?? [])].map((w) => w.completeAt));

  return (
    <main className="lobby">
      <h1>
        <img src={icon} width={60} height={60} alt="" /> GroundhogDay
      </h1>
      <p className="muted">A co-op burrow-building game. Lay paths, and the groundhogs do the rest.</p>

      {anonymousCreate && !auth.isAuthenticated && (
        <section className="panel">
          <label className="field">
            Your name{' '}
            <input
              value={name}
              maxLength={30}
              onChange={(e) => {
                setName(e.target.value);
                setPlayerName(e.target.value);
              }}
            />
          </label>
        </section>
      )}

      <section className="panel">
        <h2>Practice</h2>
        <p>A private world to try things out, with pause and fast-forward. New here? It starts with a short guide.</p>
        <Link to="/practice" className="button">
          Start practising
        </Link>
      </section>

      <section className="panel">
        <h2>Start a shared world</h2>
        {auth.isAuthenticated && <SignedInAs />}
        {auth.isLoading || anonymousCreate === undefined ? (
          <p className="muted">Checking sign-in…</p>
        ) : !canCreate ? (
          <>
            <p>Sign in with Discord to start a world, or to play in one. Anyone with a world's link can watch.</p>
            <SignInWithDiscord />
          </>
        ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setCreateError(null);
            try {
              const worldId = await create({ name: worldName, seats, listed, hopMs: fast ? 100 : undefined });
              // Whoever makes a world plays in it. If this fails, its page offers them a seat.
              await join({ worldId, sessionId: sessionId(), name, seat: 0 }).catch(() => {});
              await navigate({ to: '/w/$worldId', params: { worldId } });
            } catch (err) {
              setCreateError(err instanceof ConvexError ? String(err.data) : "Couldn't create the world. Please try again.");
            }
          }}
        >
          <label className="field">
            Name <input value={worldName} placeholder="Groundhog world" maxLength={60} onChange={(e) => setWorldName(e.target.value)} />
          </label>{' '}
          <label className="field">
            Seats{' '}
            <select value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>{' '}
          <label className="field">
            <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} /> open to everyone (listed below)
          </label>{' '}
          {anonymousCreate && (
            <label className="field">
              <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> fast clock (testing)
            </label>
          )}{' '}
          <button className="button" type="submit">
            Create
          </button>
          {createError && (
            <p role="alert" className="alert">
              {createError}
            </p>
          )}
        </form>
        )}
      </section>

      {mine && mine.length > 0 && (
        <section className="panel">
          <h2>Your worlds</h2>
          <p className="muted">Send a world's link to the people you want to play with.</p>
          <WorldList worlds={mine} now={now} />
        </section>
      )}

      <section className="panel">
        <h2>Open worlds</h2>
        {worlds.isPending ? (
          <p className="muted">Loading…</p>
        ) : worlds.error ? (
          <p className="muted">Can't reach the server: {worlds.error.message}</p>
        ) : worlds.data.length === 0 ? (
          <p className="muted">None yet.</p>
        ) : (
          <WorldList worlds={worlds.data} now={now} />
        )}
      </section>
    </main>
  );
}

function WorldList({ worlds, now }: { worlds: FunctionReturnType<typeof api.worlds.list>; now: number }) {
  return (
    <ul className="worlds">
      {worlds.map((w) => (
        <li key={w._id}>
          <Link to="/w/$worldId" params={{ worldId: w._id }}>
            {w.name}
          </Link>{' '}
          <span className="muted">
            {w.completeAt !== null && w.completeAt <= now ? '✔ complete · ' : ''}
            {w.players.length}/{w.seats} · {w.players.join(', ') || 'empty'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The current time, re-rendering as each of `times` passes. */
function useNowAt(times: Array<number | null>) {
  const [now, setNow] = useState(() => Date.now());
  const next = Math.min(...times.map((t) => (t !== null && t > now ? t : Infinity)));
  useEffect(() => {
    if (next === Infinity) return;
    // Timers can't run longer than 2^31 - 1 ms; one that ends early just sets the next.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2 ** 31 - 1, Math.max(0, next - Date.now())));
    return () => clearTimeout(timer);
  }, [next, now]);
  return now;
}
