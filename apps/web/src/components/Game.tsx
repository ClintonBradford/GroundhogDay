import { useEffect, useRef, useState } from 'react';
import type { Dir } from '@groundhog/sim';
import type { Renderer } from '#/game/renderer.ts';
import { DemolishHistory } from '#/game/history.ts';
import type { GameSource } from '#/game/source.ts';
import { TOOLS, type Tool } from '#/game/tools.ts';
import { Hud } from './Hud.tsx';

/** The playable game: a Pixi canvas with a React HUD over it. Client-only. */
export function Game({ load }: { load: () => Promise<GameSource> }) {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const [game, setGame] = useState<GameSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>({ kind: 'inspect' });
  const [rot, setRot] = useState<Dir>(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [history, setHistory] = useState<DemolishHistory | null>(null);
  // The key handler reads these without re-registering.
  const selectedRef = useRef<number | null>(null);
  const toolRef = useRef<Tool>({ kind: 'inspect' });
  selectedRef.current = selected;
  toolRef.current = tool;
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let g: GameSource | null = null;
    (async () => {
      const { Renderer } = await import('#/game/renderer.ts');
      g = await load();
      if (cancelled) return g.destroy();
      const r = await Renderer.create(host.current!, g, { onSelect: setSelected, onHover: setHover });
      if (cancelled) {
        r.destroy();
        g.destroy();
        return;
      }
      const h = new DemolishHistory((b) => g!.world.content.buildings.get(b)?.kind === 'tower');
      r.history = h;
      renderer.current = r;
      setHistory(h);
      setGame(g);
      // Exposed for the browser smoke tests.
      (window as unknown as { __game?: GameSource }).__game = g;
    })().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      renderer.current?.destroy();
      renderer.current = null;
      g?.destroy();
    };
    // `load` is expected to be stable for the life of the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (renderer.current) renderer.current.tool = tool;
  }, [tool, game]);
  useEffect(() => {
    if (renderer.current) renderer.current.rot = rot;
  }, [rot, game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Leave keys alone while typing or choosing from a list; radio buttons (tools, speed) don't count.
      const t0 = e.target;
      if (t0 instanceof HTMLSelectElement || t0 instanceof HTMLTextAreaElement) return;
      if (t0 instanceof HTMLInputElement && t0.type !== 'radio' && t0.type !== 'checkbox') return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        const cmd = game && history?.undo(game.player);
        if (cmd) game.submit(cmd);
        return;
      }
      const t = TOOLS.find((t) => t.key === e.key);
      if (t) setTool(t.tool);
      else if (e.key === 'r' || e.key === 'R') {
        const delta = e.shiftKey ? 3 : 1;
        // Turning a building that is being dragged, then the selected building, then the build tool's facing.
        if (renderer.current?.rotateMove(delta)) return;
        const sel = selectedRef.current;
        const ent = sel !== null && game ? game.world.entities[sel] : undefined;
        if (game && ent && ent.owner === game.player && (ent.kind === 'home' || ent.kind === 'workshop' || ent.kind === 'tower') && toolRef.current.kind === 'inspect') {
          game.submit({ type: 'move', player: game.player, id: ent.id, x: ent.x, y: ent.y, rot: ((ent.rot + delta) & 3) as Dir });
          return;
        }
        setRot((r) => ((r + delta) & 3) as Dir);
      }
      else if (e.key === 'Escape') setTool({ kind: 'inspect' });
      else if (e.key === ' ' && game?.canChangeSpeed) {
        e.preventDefault();
        game.setSpeed(game.speed === 0 ? 1 : 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, history]);

  const select = (id: number | null) => {
    setSelected(id);
    renderer.current?.select(id);
  };

  return (
    <div className="game">
      <div ref={host} className="canvas-host" onMouseLeave={() => setHover(null)} />
      {game && history ? (
        <Hud game={game} history={history} tool={tool} onTool={setTool} rot={rot} onRotate={setRot} selected={selected} onSelect={select} hover={hover} />
      ) : (
        <div className="loading">{error ? `Couldn't start: ${error}` : 'Waking the groundhogs…'}</div>
      )}
    </div>
  );
}
