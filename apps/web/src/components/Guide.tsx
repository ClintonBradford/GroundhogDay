import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { GUIDE, guideSteps, rememberGuide, stillFree } from '#/game/guide.ts';
import type { LocalGame } from '#/game/local-game.ts';
import type { MapControls } from './Game.tsx';
import { useGame } from './use-game.ts';

const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

/** The guided start of practice: one thing to do at a time, marked on the map. */
export function Guide({ game, map }: { game: LocalGame; map: MapControls }) {
  const guided = game.seed === GUIDE.seed;
  const [open, setOpen] = useState(guided);
  const [at, setAt] = useState(0);
  // The game steps the same world on and on, so follow what is said about it rather than the world itself.
  const step = guideSteps[at]!;
  const done = useGame(game, (g) => step.done(g.world));
  const text = useGame(game, (g) => step.text(g.world).join('\n')).split('\n');
  const free = useGame(game, (g) => (open ? stillFree(g.world, step.where) : []).map((t) => t.join()).join(' '));
  const { setHints } = map;
  useEffect(() => setHints(free ? free.split(' ').map((t) => t.split(',').map(Number) as [number, number]) : []), [free, setHints]);

  const go = () => {
    const { where, facing } = guideSteps[at + 1]!;
    setAt(at + 1);
    if (facing !== undefined) map.setFacing(facing);
    // Wherever they had moved the map, or whatever is open over it.
    if (where.length) map.lookAt(mean(where.map(([x]) => x)), mean(where.map(([, y]) => y)));
  };
  const close = () => {
    rememberGuide();
    setOpen(false);
  };
  if (!open)
    return guided ? (
      <button className="button plain" onClick={() => setOpen(true)}>
        Guide
      </button>
    ) : (
      // Its map is one of its own, so begin again there.
      <a className="button plain" href="/practice?guide">
        Guide
      </a>
    );
  const last = at === guideSteps.length - 1;
  return (
    <div className="panel guide" role="region" aria-label="Guide">
      <header>
        <strong>{step.title}</strong>
        <button onClick={close} aria-label="Close the guide">
          ✕
        </button>
      </header>
      <div className="muted">
        {at + 1} of {guideSteps.length}
      </div>
      {text.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <footer>
        {last ? (
          <>
            <button className="button" onClick={close}>
              Play on here
            </button>
            <Link to="/" className="button plain" onClick={rememberGuide}>
              Start a world
            </Link>
          </>
        ) : (
          <>
            {done && <span className="online">Done!</span>}
            <button className={`button${done ? '' : ' plain'}`} onClick={go}>
              {done ? 'Next' : 'Skip'}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
