import type { Dir } from '@groundhog/sim';
import { useEffect, useRef, useState } from 'react';
import { modelRailway } from '#/game/demo.ts';
import { LocalGame } from '#/game/local-game.ts';
import { Renderer } from '#/game/renderer.ts';
import { sameTool, type Tool } from '#/game/tools.ts';
import { content } from './pieces.ts';

const BRUSHES: ReadonlyArray<readonly [label: string, tool: Tool]> = [
  ['Look', { kind: 'inspect' }],
  ...content.paths.map((p) => [p.name, { kind: 'path', path: p.id }] as const),
  ...['home', 'home_twins', 'depot', 'depot_jump', 'depot_fast', 'crane', 'crane_right', 'crane_left'].map((id) => [content.buildings.find((b) => b.id === id)!.name, { kind: 'build', building: id }] as const),
  ['Remove', { kind: 'demolish' }],
];

/** A practice game on the model railway instead of a new world. */
class RailwayGame extends LocalGame {
  override readonly world = modelRailway();
  override readonly content = this.world.content.src;
}

/** The real renderer and the real simulation on a small demo map, to paint roads and rails on. */
export function ModelRailway() {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const [game, setGame] = useState<LocalGame | null>(null);
  const [tool, setTool] = useState<Tool>({ kind: 'inspect' });
  const [fast, setFast] = useState(false);
  useEffect(() => {
    let gone = false;
    const g = new RailwayGame();
    void Renderer.create(host.current!, g, { onSelect() {} }).then((r) => {
      if (gone) return r.destroy();
      renderer.current = r;
      setGame(g);
    });
    const onKey = (e: KeyboardEvent) => {
      const r = renderer.current;
      if (r && e.key.toLowerCase() === 'r' && !r.rotateMove(1)) r.rot = ((r.rot + 1) & 3) as Dir;
    };
    window.addEventListener('keydown', onKey);
    return () => {
      gone = true;
      window.removeEventListener('keydown', onKey);
      renderer.current?.destroy();
      renderer.current = null;
    };
  }, []);
  useEffect(() => {
    if (renderer.current) renderer.current.tool = tool;
  }, [tool, game]);
  return (
    <section className="railway">
      <p className="muted">
        Pick a brush and paint. Drag with the right button to look around, scroll to zoom, R turns what you build. Trains
        keep to rails and groundhogs to roads, and cranes pass goods from one to the other.
      </p>
      <div>
        {BRUSHES.map(([label, t]) => (
          <button key={label} className="button" aria-pressed={sameTool(t, tool)} onClick={() => setTool(t)}>
            {label}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={fast} onChange={(e) => { setFast(e.target.checked); game?.setSpeed(e.target.checked ? 4 : 1); }} /> 4× speed
        </label>
      </div>
      <div ref={host} className="map" />
    </section>
  );
}
