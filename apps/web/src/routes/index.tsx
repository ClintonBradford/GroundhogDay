import { convexQuery } from '@convex-dev/react-query';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useConvexAuth, useMutation, useQuery as useConvexQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { useEffect, useState } from 'react';
import { SignedInAs, SignInWithDiscord } from '#/components/SignIn.tsx';
import { playerName, setPlayerName } from '#/game/session.ts';
import { api } from '../../convex/_generated/api';

export const Route = createFileRoute('/')({ component: Lobby });

function Lobby() {
  const worlds = useQuery(convexQuery(api.worlds.list, {}));
  const create = useMutation(api.worlds.create);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [worldName, setWorldName] = useState('');
  const [seats, setSeats] = useState(2);
  const [fast, setFast] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const auth = useConvexAuth();
  const anonymousCreate = useConvexQuery(api.worlds.anonymousCreate);
  const canCreate = auth.isAuthenticated || anonymousCreate === true;
  useEffect(() => setName(playerName()), []);
  const now = useNowAt(worlds.data?.map((w) => w.completeAt) ?? []);

  return (
    <main className="lobby">
      <h1>🦫 GroundhogDay</h1>
      <p className="muted">A co-op burrow-building game. Lay paths, and the groundhogs do the rest.</p>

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

      <section className="panel">
        <h2>Practice</h2>
        <p>A private world to try things out, with pause and fast-forward.</p>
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
            <p>Sign in with Discord to start a world. Anyone with its link can join and play without signing in.</p>
            <SignInWithDiscord />
          </>
        ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setCreateError(null);
            try {
              const worldId = await create({ name: worldName, seats, hopMs: fast ? 100 : undefined });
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
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>{' '}
          <label className="field">
            <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> fast clock (testing)
          </label>{' '}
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

      <section className="panel">
        <h2>Shared worlds</h2>
        {worlds.isPending ? (
          <p className="muted">Loading…</p>
        ) : worlds.error ? (
          <p className="muted">Can't reach the server: {worlds.error.message}</p>
        ) : worlds.data.length === 0 ? (
          <p className="muted">None yet.</p>
        ) : (
          <ul className="worlds">
            {worlds.data.map((w) => (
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
        )}
      </section>
    </main>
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
