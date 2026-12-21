import { ANY_SPECIAL } from '@groundhog/content';
import type { LocalGame } from '#/game/local-game.ts';
import { goodColour } from '#/game/palette.ts';
import { hex } from './Hud.tsx';

/** The recipe browser, generated from the content data. */
export function Burrowpedia({ game, onClose }: { game: LocalGame; onClose: () => void }) {
  const c = game.content;
  const goodName = (id: string) => (id === ANY_SPECIAL ? 'any special*' : c.goods.find((g) => g.id === id)!.name);
  const sources = (id: string) =>
    c.nodes
      .filter((n) => n.good === id || (n.good === ANY_SPECIAL && c.goods.find((g) => g.id === id)?.kind === 'special'))
      .map((n) => n.name)
      .join(', ');
  const goods = [...c.goods].sort((a, b) => c.depth[a.id]! - c.depth[b.id]! || c.values[a.id]! - c.values[b.id]!);
  const mySpecial = c.goods[game.world.players[game.player]!.special];

  return (
    <div className="modal" role="dialog" aria-label="Burrowpedia" onClick={onClose}>
      <div className="panel pedia" onClick={(e) => e.stopPropagation()}>
        <header>
          <strong>📖 Burrowpedia</strong>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <table>
          <thead>
            <tr>
              <th>Good</th>
              <th>Made from</th>
              <th>Value</th>
              <th>Steps</th>
            </tr>
          </thead>
          <tbody>
            {goods.map((g) => {
              const recipe = c.recipes.find((r) => r.output === g.id);
              return (
                <tr key={g.id}>
                  <td>
                    <span className="dot" style={{ background: hex(goodColour(g.id)) }} /> {g.name}
                    {g.id === mySpecial?.id && <em> (yours)</em>}
                  </td>
                  <td>
                    {recipe
                      ? recipe.variants.map((v) => (
                          <div key={v.minLevel}>
                            {v.minLevel > 0 && <span className="muted">Lv {v.minLevel}+: </span>}
                            {v.inputs.map(goodName).join(' + ')} <span className="muted">×{(v.multiplierPct / 100).toFixed(2)}</span>
                          </div>
                        ))
                      : <span className="muted">harvest: {sources(g.id)}</span>}
                  </td>
                  <td>{c.values[g.id]}</td>
                  <td>{c.depth[g.id]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted">* Each player harvests one special good. A recipe needing several specials needs different ones, so trade with your neighbours.</p>
      </div>
    </div>
  );
}
