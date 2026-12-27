import { useState } from 'react';
import { duration, results } from '#/game/results.ts';
import type { GameSource } from '#/game/source.ts';
import { GoodIcon, Nut } from './Picture.tsx';
import { Swatch } from './Swatch.tsx';

/** Once every altar was finished in one day: how long that took, and what each player did for it. */
export function Results({ game }: { game: GameSource }) {
  const [open, setOpen] = useState(true);
  const w = game.world;
  const r = results(w);
  if (!r) return null;
  if (!open)
    return (
      <div className="banner">
        <button className="button" onClick={() => setOpen(true)}>
          Results
        </button>
      </div>
    );
  const nameOf = (seat: number) => (seat === game.player ? 'You' : (game.people?.[seat]?.name ?? `Seat ${seat + 1}`));
  return (
    <div className="banner panel results" role="region" aria-label="Results">
      <strong>🎉 Every altar was finished in one day!</strong>
      <p>
        This world is complete, on day {r.days.toLocaleString()}
        {/* Practice has a clock of its own. */}
        {game.people && <>, after {duration(w.completedAt! * game.hopMs)}</>}. {r.wanted} goods went to the altars.
      </p>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>Had a part in</th>
            <th className="num">Buildings</th>
            <th className="num">Earned a day</th>
          </tr>
        </thead>
        <tbody>
          {r.shares.map((s) => (
            <tr key={s.seat}>
              <td>
                <Swatch seat={s.seat} /> {nameOf(s.seat)}
              </td>
              <td>
                {s.given} of {r.wanted}
                <span className="gave">
                  {s.gave.map((g) => (
                    <span key={g.good} title={`${g.n} ${w.content.src.goods[g.good]!.name}`}>
                      <GoodIcon good={w.content.goodIds[g.good]!} size={24} />
                    </span>
                  ))}
                </span>
              </td>
              <td className="num">{s.buildings}</td>
              <td className="num">
                <Nut size={18} /> {s.income.toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Goods made together count for everyone whose land or workshops they came through. Nothing more can be built here, but you can still look around.</p>
      <button className="button" onClick={() => setOpen(false)}>
        Look around
      </button>
    </div>
  );
}
