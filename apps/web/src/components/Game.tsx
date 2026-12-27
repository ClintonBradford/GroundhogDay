import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { isMovable, type Dir } from '@groundhog/sim';
import type { Renderer } from '#/game/renderer.ts';
import { DemolishHistory } from '#/game/history.ts';
import type { GameSource } from '#/game/source.ts';
import { drawersOf, pressed, sameTool, type Tool } from '#/game/tools.ts';
import { Hud } from './Hud.tsx';

/** Takes a tool in hand. */
const use = (used: readonly Tool[], tool: Tool): readonly Tool[] => [tool, ...used.filter((t) => !sameTool(t, tool))];

/** What the interface can do with the map. */
export interface MapControls {
  /** Move the camera to a tile. */
  lookAt: (x: number, y: number) => void;
  /** Whether the next click on the map points at a place for the other players. */
  pointing: boolean;
  setPointing: (on: boolean) => void;
  /** Mark tiles as where to build. */
  setHints: (tiles: ReadonlyArray<readonly [x: number, y: number]>) => void;
  /** Turn what is built next. */
  setFacing: (rot: Dir) => void;
}

/** What a shared world, or the guide in practice, adds to the interface. */
export interface Extras {
  /** In the top bar. */
  top?: ReactNode;
  /** Over the left of the map. */
  side: ReactNode;
  /** In place of the tools, for somebody who only watches. */
  bottom?: ReactNode;
}

/** The playable game: a Pixi canvas with a React HUD over it. Client-only. */
export function Game<G extends GameSource>({ load, extras }: { load: () => Promise<G>; extras?: (game: G, map: MapControls) => Extras }) {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const [game, setGame] = useState<G | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The tool in hand, and before it all that were used, the latest first. */
  const [used, setUsed] = useState<readonly Tool[]>([{ kind: 'inspect' }]);
  const tool = used[0]!;
  const [rot, setRot] = useState<Dir>(1);
  const [pointing, setPointing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [history, setHistory] = useState<DemolishHistory | null>(null);
  // The key handler reads these without re-registering.
  const selectedRef = useRef<number | null>(null);
  const usedRef = useRef(used);
  selectedRef.current = selected;
  usedRef.current = used;
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let g: G | null = null;
    (async () => {
      const { Renderer } = await import('#/game/renderer.ts');
      g = await load();
      if (cancelled) return g.destroy();
      const r = await Renderer.create(host.current!, g, { onSelect: setSelected, onHover: setHover, onPointed: () => setPointing(false) });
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
    if (renderer.current) renderer.current.pointing = pointing;
  }, [pointing, game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Leave keys alone while typing or choosing from a list; radio buttons (tools, speed) don't count.
      const t0 = e.target;
      if (t0 instanceof HTMLSelectElement || t0 instanceof HTMLTextAreaElement) return;
      if (t0 instanceof HTMLInputElement && t0.type !== 'radio' && t0.type !== 'checkbox') return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (game && game.player !== null && history) for (const cmd of history.undo(game.player)) game.submit(cmd);
        return;
      }
      const drawer = game && game.player !== null && drawersOf(game.world.content).find((d) => d.key === e.key);
      if (drawer) setUsed((all) => use(all, pressed(drawer, all[0]!, all)));
      else if (e.key === 'r' || e.key === 'R') {
        const delta = e.shiftKey ? 3 : 1;
        // Turning a building that is being dragged, then the selected building, then the build tool's facing.
        if (renderer.current?.rotateMove(delta)) return;
        const sel = selectedRef.current;
        const ent = sel !== null && game ? game.world.entities[sel] : undefined;
        if (game && game.player !== null && ent && ent.owner === game.player && isMovable(ent.kind) && usedRef.current[0]!.kind === 'inspect') {
          game.submit({ type: 'move', player: game.player, id: ent.id, x: ent.x, y: ent.y, rot: ((ent.rot + delta) & 3) as Dir });
          return;
        }
        setRot((r) => ((r + delta) & 3) as Dir);
      }
      else if ((e.key === 'p' || e.key === 'P') && game?.people && game.player !== null) setPointing((on) => !on);
      else if (e.key === 'Escape') {
        setPointing(false);
        setUsed((all) => use(all, { kind: 'inspect' }));
      }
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

  const lookAt = (x: number, y: number) => renderer.current?.lookAt(x, y);
  const setHints = useCallback<MapControls['setHints']>((tiles) => {
    if (renderer.current) renderer.current.hints = tiles;
  }, []);

  return (
    <div className="game">
      <div ref={host} className={`canvas-host${pointing ? ' pointing' : ''}`} onMouseLeave={() => setHover(null)} />
      {game && history ? (
        <Hud game={game} history={history} used={used} onTool={(t) => {
            setPointing(false);
            setUsed((all) => use(all, t));
          }} rot={rot} onRotate={setRot} selected={selected} onSelect={select} hover={hover} extras={extras?.(game, { lookAt, pointing, setPointing, setHints, setFacing: setRot })} />
      ) : (
        <div className="loading">{error ? `Couldn't start: ${error}` : 'Waking the groundhogs…'}</div>
      )}
    </div>
  );
}
