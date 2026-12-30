import { useEffect, useState } from 'react';
import { look, missed, type Missed, type Seen } from '#/game/away.ts';
import type { NetGame } from '#/game/net-game.ts';
import { duration } from '#/game/results.ts';
import { Nut } from './Picture.tsx';
import { Swatch } from './Swatch.tsx';

/** How often to note what the player has seen. */
const LOOK_EVERY_MS = 2000;

/** For a player who comes back after a while: what happened meanwhile. */
export function Away({ worldId, game, player }: { worldId: string; game: NetGame; player: number }) {
  const [news, setNews] = useState<Missed | null>(null);
  useEffect(() => {
    const key = `groundhog.seen.${worldId}.${player}`;
    const timer = setInterval(() => {
      // They can't have seen it before it is all there, or while the page is in the background.
      if (document.visibilityState !== 'visible' || !game.upToDate) return;
      const w = game.world;
      const now = look(w, player, Date.now());
      const then = localStorage.getItem(key);
      const m = then && w.completedAt === null ? missed(JSON.parse(then) as Seen, now, player, w) : null;
      if (m) setNews(m);
      localStorage.setItem(key, JSON.stringify(now));
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [worldId, game, player]);

  if (!news) return null;
  const altar = (id: number) => game.world.content.buildings.get(game.world.entities[id]!.def)!.name;
  const count = (n: number, thing: string) => (n ? [`${n.toLocaleString()} ${thing}${n === 1 ? '' : 's'}`] : []);
  return (
    <div className="panel away-news" role="region" aria-label="While you were away">
      <strong>While you were away</strong>
      <div className="muted">
        {duration(news.gone)}, or {news.days.toLocaleString()} days here
      </div>
      <ul>
        {news.earned > 0 && (
          <li>
            You earned <Nut size={18} /> {news.earned.toLocaleString()}.
          </li>
        )}
        {news.built.map((b) => (
          <li key={b.seat}>
            <Swatch seat={b.seat} /> {game.people?.[b.seat]?.name ?? `Seat ${b.seat + 1}`} added {[...count(b.buildings, 'building'), ...count(b.roads, 'road tile')].join(' and ')}.
          </li>
        ))}
        {news.melted.map((id) => (
          <li key={id}>The {altar(id)} has melted.</li>
        ))}
        {news.filled.map((id) => (
          <li key={`filled ${id}`}>The {altar(id)} now gets all it wants every day!</li>
        ))}
        {news.earned === 0 && !news.built.length && !news.melted.length && !news.filled.length && <li>All is as you left it.</li>}
      </ul>
      <button className="button" onClick={() => setNews(null)}>
        Carry on
      </button>
    </div>
  );
}
