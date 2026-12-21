import { useEffect, useRef, useState } from 'react';
import type { Dir } from '@groundhog/sim';
import type { LocalGame } from '#/game/local-game.ts';
import type { Renderer } from '#/game/renderer.ts';
import { TOOLS, type Tool } from '#/game/tools.ts';
import { Hud } from './Hud.tsx';

/** The playable game: a Pixi canvas with a React HUD over it. Client-only. */
export function Game() {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const [game, setGame] = useState<LocalGame | null>(null);
  const [tool, setTool] = useState<Tool>({ kind: 'inspect' });
  const [rot, setRot] = useState<Dir>(1);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ LocalGame }, { Renderer }] = await Promise.all([import('#/game/local-game.ts'), import('#/game/renderer.ts')]);
      // ?seed=N gives a reproducible map (used by the smoke test).
      const seed = Number(new URLSearchParams(window.location.search).get('seed'));
      const g = new LocalGame(Number.isFinite(seed) && seed > 0 ? seed : undefined);
      const r = await Renderer.create(host.current!, g, { onSelect: setSelected });
      if (cancelled) {
        r.destroy();
        return;
      }
      renderer.current = r;
      setGame(g);
    })();
    return () => {
      cancelled = true;
      renderer.current?.destroy();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    if (renderer.current) renderer.current.tool = tool;
  }, [tool, game]);
  useEffect(() => {
    if (renderer.current) renderer.current.rot = rot;
  }, [rot, game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      const t = TOOLS.find((t) => t.key === e.key);
      if (t) setTool(t.tool);
      else if (e.key === 'r' || e.key === 'R') setRot((r) => ((r + (e.shiftKey ? 3 : 1)) & 3) as Dir);
      else if (e.key === 'Escape') setTool({ kind: 'inspect' });
      else if (e.key === ' ' && game) {
        e.preventDefault();
        game.setSpeed(game.speed === 0 ? 1 : 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  const select = (id: number | null) => {
    setSelected(id);
    renderer.current?.select(id);
  };

  return (
    <div className="game">
      <div ref={host} className="canvas-host" />
      {game ? (
        <Hud game={game} tool={tool} onTool={setTool} rot={rot} onRotate={setRot} selected={selected} onSelect={select} />
      ) : (
        <div className="loading">Waking the groundhogs…</div>
      )}
    </div>
  );
}
