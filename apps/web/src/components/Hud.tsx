import { useState, useSyncExternalStore } from 'react';
import { ANY_GEM } from '@groundhog/content';
import { altarFilled, altarMelted, builtAt, builtBy, craneSides, dayOf, isMovable, NONE, phaseOf, priceOf, projectDay, type Dir, type Entity, type SimEvent, type World } from '@groundhog/sim';
import type { DemolishHistory } from '#/game/history.ts';
import type { GameSource } from '#/game/source.ts';
import { bookSprite } from '#/game/art/icons.ts';
import { statueSprite } from '#/game/art/buildings.ts';
import { altarState } from '#/game/scene.ts';
import { drawersOf, openWith, placeIn, type Tool } from '#/game/tools.ts';
import { Burrowpedia, Inputs } from './Burrowpedia.tsx';
import type { Extras } from './Game.tsx';
import { ToolIcon } from './Icons.tsx';
import { GoodIcon, Nut, Picture } from './Picture.tsx';
import { Results } from './Results.tsx';
import { SoundButton } from './SoundButton.tsx';
import { Swatch } from './Swatch.tsx';

const BOOK = [{ art: bookSprite, x: 0, y: 0 }];
const ARROWS = ['↑ north', '→ east', '↓ south', '← west'];
const SIDES = ['north', 'east', 'south', 'west'];
const SPEEDS = [
  { label: '⏸', value: 0 },
  { label: '1×', value: 1 },
  { label: '4×', value: 4 },
  { label: '16×', value: 16 },
];

interface Props {
  game: GameSource;
  history: DemolishHistory;
  /** The tool in hand, and after it those used before, the latest first. */
  used: readonly Tool[];
  onTool: (t: Tool) => void;
  rot: Dir;
  onRotate: (r: Dir) => void;
  selected: number | null;
  onSelect: (id: number | null) => void;
  /** Entity under the pointer, with screen position, for tooltips. */
  hover: { id: number; x: number; y: number } | null;
  /** The other players, in a shared world, or the guide in practice. */
  extras?: Extras;
}

export function Hud({ game, history, used, onTool, rot, onRotate, selected, onSelect, hover, extras }: Props) {
  useSyncExternalStore(game.subscribe, game.getVersion, () => 0);
  useSyncExternalStore(history.subscribe, history.getVersion, () => 0);
  /** The open book: to read, or to choose a recipe for a workshop from. */
  const [book, setBook] = useState<{ workshop: number | null } | null>(null);
  const w = game.world;
  const { player } = game;
  const rules = w.content.src.rules;
  const phase = phaseOf(w);
  const day = dayOf(w) + 1;
  const daylight = Math.min(1, phase / rules.hopsPerDay);
  const isNight = phase >= rules.hopsPerDay;
  const recent = w.events.filter((e) => e.tick > w.tick - 8).slice(-3);

  return (
    <>
      <div className="hud-top">
        <div className="panel sky" title={isNight ? 'Night' : `Day ${day}`}>
          <svg width="96" height="46" viewBox="0 0 96 46" aria-hidden="true">
            <path d="M10 43 A38 29 0 0 1 86 43" className="arc" />
            {isNight ? (
              <path d="M52 5 A10 10 0 1 0 58 20 A8.6 8.6 0 0 1 52 5 Z" className="moon" />
            ) : (
              <g transform={`translate(${48 - 38 * Math.cos(Math.PI * daylight)} ${43 - 29 * Math.sin(Math.PI * daylight)})`} className="sun">
                {Array.from({ length: 8 }, (_, i) => (
                  <path key={i} d="M9.4 0 L12.4 0" transform={`rotate(${i * 45})`} />
                ))}
                <circle r="6.6" />
              </g>
            )}
          </svg>
          <div>
            <strong>Day {day}</strong>
            <div className="muted">{isNight ? 'Night' : `${Math.round(daylight * 100)}% of daylight`}</div>
          </div>
        </div>
        {player !== null && <Money game={game} player={player} />}
        {game.canChangeSpeed && (
          <div className="panel speeds" role="radiogroup" aria-label="Speed">
            {SPEEDS.map((s) => (
              <label key={s.value} className={game.speed === s.value ? 'on' : ''}>
                <input type="radio" name="speed" checked={game.speed === s.value} onChange={() => game.setSpeed(s.value)} />
                {s.label}
              </label>
            ))}
          </div>
        )}
        <Altars w={w} />
        {extras?.top}
        {game.status && (
          <div className="panel status" role="status">
            {game.status}
          </div>
        )}
        <SoundButton game={game} />
        <button className="panel open-pedia" onClick={() => setBook({ workshop: null })}>
          <Picture parts={BOOK} width={36} height={28} /> Burrowpedia
        </button>
      </div>

      {extras && <div className="hud-side">{extras.side}</div>}

      {selected !== null && w.entities[selected] && <Inspector game={game} history={history} id={selected} onClose={() => onSelect(null)} onChoose={() => setBook({ workshop: selected })} />}

      {w.completedAt !== null && <Results game={game} />}

      <div className="hud-bottom">
        {recent.length > 0 && (
          <div className="toasts">
            {recent.map((e, i) => (
              <div key={`${e.tick}-${i}`} className={e.kind === 'rejected' ? 'toast' : 'toast good'}>
                {describe(w, e)}
              </div>
            ))}
          </div>
        )}
        <div className="help muted">
          <span className="for-mouse">
            Right-drag to pan · scroll to zoom{player !== null && ' · drag your buildings to move them · R rotates'}{game.canChangeSpeed ? ' · Space pauses' : ''}
          </span>
          <span className="for-touch">Drag to pan · pinch to zoom{player !== null && ' · tap a building, then drag it to move it'}</span>
        </div>
        {player !== null ? <Toolbar game={game} player={player} history={history} used={used} onTool={onTool} rot={rot} onRotate={onRotate} /> : extras?.bottom}
      </div>
      {hover && w.entities[hover.id]?.kind === 'node' && <NodeTip w={w} e={w.entities[hover.id]!} x={hover.x} y={hover.y} />}
      {book && <Burrowpedia key={book.workshop} game={game} workshop={book.workshop} onClose={() => setBook(null)} />}
    </>
  );
}

/** The bottom bar, and over it the open drawer: the one that the tool in hand is from. */
function Toolbar({ game, player, history, used, onTool, rot, onRotate }: Pick<Props, 'game' | 'history' | 'used' | 'onTool' | 'rot' | 'onRotate'> & { player: number }) {
  const w = game.world;
  const tool = used[0]!;
  const { money } = w.players[player]!;
  const drawers = drawersOf(w.content);
  const open = drawers.find((d) => placeIn(d, tool) >= 0);
  const item = open?.items[placeIn(open, tool)];
  return (
    <>
      {open && item && tool.kind !== 'inspect' && (
        <div className="panel drawer">
          <div className="hud-tools" role="radiogroup" aria-label={open.label}>
            {(tool.kind === 'demolish' ? [] : open.items).map((it, i) => {
              const price = it.tool.kind === 'build' ? priceOf(w, player, { building: it.tool.building }) : it.tool.kind === 'path' ? priceOf(w, player, { path: it.tool.path }) : null;
              return (
                <label key={it.label} className={`tool${it === item ? ' on' : ''}`} title={it.hint}>
                  <input type="radio" name={`tool-${open.key}`} checked={it === item} onChange={() => onTool(open.items[i]!.tool)} />
                  <ToolIcon tool={it.tool} w={w} player={player} />
                  <span className="tool-label">{it.label}</span>
                  {price !== null && (
                    <span className={`price${price > money ? ' short' : ''}`} title={price > money ? "You can't afford this yet" : 'Price of the next one'}>
                      <Nut size={18} /> {price.toLocaleString()}
                    </span>
                  )}
                </label>
              );
            })}
            {open.turns && (
              <button onClick={() => onRotate(((rot + 1) & 3) as Dir)} title="R">
                Facing {ARROWS[rot]}
              </button>
            )}
            {tool.kind === 'demolish' && (
              <>
                <button
                  disabled={history.size === 0}
                  title="Ctrl+Z: rebuild what was last demolished, paying for it again"
                  onClick={() => {
                    for (const cmd of history.undo(player)) game.submit(cmd);
                  }}
                >
                  ↶ Undo{history.size ? ` (${history.size})` : ''}
                </button>
                <button
                  className="danger"
                  title="Remove everything you have built, with every penny refunded"
                  onClick={() => {
                    const items = builtBy(w, player);
                    if (!items.length) return;
                    history.push(items);
                    game.submit({ type: 'clear', player });
                  }}
                >
                  Clear everything
                </button>
              </>
            )}
          </div>
          <div className="muted hint">{item.hint}</div>
        </div>
      )}
      <div className="panel hud-tools" role="radiogroup" aria-label="Tools">
        {drawers.map((d) => (
          <label key={d.key} className={`tool${d === open ? ' on' : ''}`} title={d.hint}>
            <input type="radio" name="tool" checked={d === open} onChange={() => onTool(openWith(d, used))} />
            <ToolIcon tool={openWith(d, used)} w={w} player={player} />
            <span className="tool-label">
              <kbd>{d.key}</kbd> {d.label}
            </span>
          </label>
        ))}
      </div>
    </>
  );
}

/**
 * Money, the day's income, and (on hover, or pinned by clicking) a breakdown of what one day sells:
 * each good, how many, and its value. Goods made with other players count in full for everyone involved.
 */
function Money({ game, player }: { game: GameSource; player: number }) {
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const w = game.world;
  const p = w.players[player]!;
  const day = projectDay(w);
  const open = pinned || hover;
  const bonus = w.content.src.rules.altarBonusPct;
  const rows = [
    ...Object.entries(day.sales[player] ?? {}).map(([g, n]) => ({ good: Number(g), n, value: w.content.values[Number(g)]!, altar: false })),
    ...Object.entries(day.altarSales[player] ?? {}).map(([g, n]) => ({
      good: Number(g),
      n,
      value: Math.floor((w.content.values[Number(g)]! * (100 + bonus)) / 100),
      altar: true,
    })),
  ].sort((a, b) => b.n * b.value - a.n * a.value);
  const fmt = (n: number) => n.toLocaleString();
  return (
    <div className="money-wrap" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button className={`panel money${pinned ? ' pinned' : ''}`} onClick={() => setPinned((v) => !v)} aria-expanded={open} title="Click to keep the breakdown open">
        <strong>
          <Nut size={28} /> {fmt(p.money)}
        </strong>
        <div className="muted">
          +{fmt(day.income[player]!)} per day · yesterday +{fmt(p.lastDayIncome)}
        </div>
      </button>
      {open && (
        <div className="panel breakdown" role="region" aria-label="Income breakdown">
          <strong>Sold each day</strong>
          {rows.length === 0 ? (
            <p className="muted">Nothing yet. Groundhogs earn by carrying goods to a burrow.</p>
          ) : (
            <table>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.altar ? 'a' : 's'}${r.good}`}>
                    <td>
                      <GoodIcon good={w.content.goodIds[r.good]!} /> {w.content.src.goods[r.good]!.name}
                      {r.altar && <span className="muted"> to altars, +{bonus}%</span>}
                    </td>
                    <td className="num">{r.n} ×</td>
                    <td className="num">{fmt(r.value)}</td>
                    <td className="num">{fmt(r.n * r.value)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {day.saleBonus[player]! > 0 && (
                  <tr>
                    <td colSpan={3}>Altar rewards on sales</td>
                    <td className="num">{fmt(day.saleBonus[player]!)}</td>
                  </tr>
                )}
                <tr>
                  <td colSpan={3}>Per day</td>
                  <td className="num">{fmt(day.income[player]!)}</td>
                </tr>
              </tfoot>
            </table>
          )}
          <p className="muted small">
            Paid out a little every few seconds. Goods made with other players' resources pay everyone involved in full, goods an altar wants pay {bonus}% more, and a
            finished altar's reward lasts the rest of the day.
          </p>
        </div>
      )}
    </div>
  );
}

/** What a resource node gives: its good and value, today's stock, and whether it is frozen. */
function NodeTip({ w, e, x, y }: { w: World; e: Entity; x: number; y: number }) {
  const def = w.content.nodes.get(e.def)!;
  const owner = w.owner[e.y * w.width + e.x]!;
  const frozen = owner === NONE;
  // Veins give the gem of whoever's territory they are in.
  const good = def.good === ANY_GEM ? (frozen ? null : w.players[owner]!.gem) : w.content.goodIndex.get(def.good)!;
  const goodName = good === null || good === NONE ? 'a gem' : w.content.src.goods[good]!.name;
  return (
    <div className="panel tooltip" style={{ left: x + 16, top: y + 16 }} role="tooltip">
      <strong>{def.name}</strong>
      <div>
        {good !== null && good !== NONE && <GoodIcon good={w.content.goodIds[good]!} />} {goodName}
        {good !== null && good !== NONE && (
          <>
            {' '}
            · <Nut size={18} /> {w.content.values[good]} each
          </>
        )}
      </div>
      <div className="muted">
        {frozen
          ? def.good === ANY_GEM
            ? 'Frozen. Melt it to dig up gems: each player gets their own kind.'
            : 'Frozen. Melt it with a maypole to harvest it.'
          : `${e.stock} of ${def.yield} left today`}
      </div>
    </div>
  );
}

function describe(w: World, e: SimEvent) {
  switch (e.kind) {
    case 'rejected':
      if (e.reason === 'territory_in_use') return "Couldn't take the maypole down: your roads or buildings stand on its ground";
      return `Couldn't ${e.command}: ${e.reason.replaceAll('_', ' ')}`;
    case 'altar_filled':
      return `${w.content.buildings.get(w.entities[e.altar]!.def)!.name} has everything it wants today!`;
    case 'world_complete':
      return 'Every altar is finished today!';
  }
}

/** One line per want (good name and delivered today / count), then when today's layout finishes it, and its reward. */
function AltarWants({ w, e }: { w: World; e: Entity }) {
  const def = w.content.buildings.get(e.def)!;
  const rules = w.content.src.rules;
  const finishedAt = projectDay(w).finished[e.id];
  const phase = phaseOf(w);
  const reward = [
    def.reward.salePct > 0 && `+${def.reward.salePct}% on every sale`,
    def.reward.restock > 0 && `+${def.reward.restock} goods on every resource`,
  ].filter(Boolean);
  return (
    <>
      <ul className="wants" title="Delivered today; it starts again at dawn">
        {def.wants.map((want, i) => (
          <li key={want.good} className={e.delivered[i]! >= want.count ? 'done' : ''}>
            <GoodIcon good={want.good} /> {w.content.src.goods.find((g) => g.id === want.good)!.name}{' '}
            {e.delivered[i]}/{want.count}
          </li>
        ))}
      </ul>
      <p className="muted">
        {finishedAt === undefined
          ? "Today's layout won't get it everything in a day."
          : finishedAt < phase
            ? 'Finished today.'
            : `Today's layout finishes it ${Math.round((100 * finishedAt) / rules.hopsPerDay)}% of the way through the day.`}
      </p>
      {reward.length > 0 && <p>Reward, from finishing until the day ends: {reward.join(', ')}.</p>}
    </>
  );
}

/** Overall progress towards finishing the world: every altar finished in the same day. */
function Altars({ w }: { w: World }) {
  const altars = w.entities.filter((e): e is Entity => e?.kind === 'altar');
  if (!altars.length) return null;
  const finished = altars.filter((e) => altarFilled(w, e)).length;
  const melted = altars.filter((e) => altarMelted(w, e)).length;
  return (
    <div className="panel altars" title="Finish every altar in the same day to finish the world">
      <Picture parts={[{ art: statueSprite(altarState(w, altars[0]!)), x: 0, y: 0 }]} width={34} height={46} />
      <div>
        <strong>
          {finished}/{altars.length} altars finished today
        </strong>
        <div className="muted">
          {melted}/{altars.length} altars melted
        </div>
      </div>
    </div>
  );
}

/** Where a crane takes and gives, and what it has in its hand. */
function CraneNote({ w, e }: { w: World; e: Entity }) {
  const { from, to } = craneSides(w, e);
  const held = e.output === NONE ? null : w.content.src.goods[e.output]!;
  return (
    <>
      <p>
        Takes goods from groundhogs and trains on its {SIDES[from]} side, and gives them to those on its {SIDES[to]} side. It can't reach into buildings.
      </p>
      <p className="muted">
        {held ? (
          <>
            Holding <GoodIcon good={held.id} /> {held.name} until somebody takes it.
          </>
        ) : (
          'Its hand is empty.'
        )}
      </p>
    </>
  );
}

/** Whose it is or, for something that stands there by itself, on whose land. */
function Owner({ game, e }: { game: GameSource; e: Entity }) {
  const w = game.world;
  const wild = e.kind === 'node';
  const seat = wild ? w.owner[e.y * w.width + e.x]! : e.owner;
  if (!game.people || seat === NONE) return null;
  const whose = seat === game.player ? (wild ? 'your' : 'Yours') : game.people[seat] ? `${game.people[seat].name}'s` : `Seat ${seat + 1}'s`;
  return (
    <p className="owner">
      <Swatch seat={seat} /> {wild ? `On ${whose} land` : whose}
    </p>
  );
}

function Inspector({ game, history, id, onClose, onChoose }: { game: GameSource; history: DemolishHistory; id: number; onClose: () => void; onChoose: () => void }) {
  const w = game.world;
  const e = w.entities[id]!;
  const c = w.content;
  const name = (goodIdx: number) => c.src.goods[goodIdx]!.name;
  const title = e.kind === 'node' ? c.nodes.get(e.def)!.name : c.buildings.get(e.def)!.name;
  const mine = e.owner === game.player;
  /** What demolishing it would remove; null if it isn't the player's to demolish. */
  const built = game.player === null ? null : builtAt(w, game.player, e.x, e.y);
  const recipe = e.recipe ? c.recipes.get(e.recipe) : undefined;
  const def = e.kind === 'node' ? null : c.buildings.get(e.def)!;

  return (
    <div className="inspector panel">
      <header>
        <strong>{title}</strong>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>
      <Owner game={game} e={e} />
      {e.kind === 'node' && (
        <p>
          {e.stock} left today (restocks at dawn, {c.nodes.get(e.def)!.yield} a day).
        </p>
      )}
      {e.kind === 'home' && !def!.train && <p>{def!.walkers} groundhog(s) come out of here each morning.</p>}
      {e.kind === 'home' && def!.train && (
        <p>
          A train comes out of here each morning. It keeps to rails, crosses {def!.train.speed} tiles a hop, and{' '}
          {def!.train.jumps ? 'jumps over trains that come towards it.' : 'waits while another train is in its way.'} It takes
          goods from cranes and workshops, but can't harvest resources.
        </p>
      )}
      {e.kind === 'crane' && <CraneNote w={w} e={e} />}
      {e.kind === 'burrow' && <p>Groundhogs sell any good they drop here.</p>}
      {e.kind === 'tower' && (
        <p>Keeps the snow melted for {def!.radius} tiles around. It can only come down once nothing of yours stands on the ground it melts.</p>
      )}
      {e.kind === 'altar' && (
        <>
          <p>
            {altarMelted(w, e)
              ? `Groundhogs passing by leave anything it still wants today, for its value +${c.src.rules.altarBonusPct}%. Get it everything within a day for its reward; it starts again each dawn.`
              : 'Frozen. Put up maypoles until their melted ground reaches it.'}
          </p>
          <AltarWants w={w} e={e} />
        </>
      )}
      {e.kind === 'workshop' && (
        <>
          {recipe ? (
            <>
              <p className="makes">
                Makes <GoodIcon good={recipe.output} size={30} /> <strong>{name(c.goodIndex.get(recipe.output)!)}</strong> · <Nut size={18} /> {c.src.values[recipe.output]!.toLocaleString()} each
              </p>
              <Inputs inputs={recipe.inputs} content={c.src} />
            </>
          ) : (
            <p className="muted">It makes nothing yet.</p>
          )}
          {mine && (
            <button className="button" onClick={onChoose}>
              {recipe ? 'Change recipe' : 'Choose a recipe'}
            </button>
          )}
          <div className="slots">
            {e.slots.map((g, i) => (
              <span key={i} className="slot" title={g === NONE ? 'empty' : name(g)}>
                {g !== NONE && <GoodIcon good={c.goodIds[g]!} size={30} />}
              </span>
            ))}
            <span className="arrow">→</span>
            <span className="slot out" title={e.output === NONE ? 'empty' : name(e.output)}>
              {e.output !== NONE ? (
                <GoodIcon good={c.goodIds[e.output]!} size={30} />
              ) : (
                // What it will be, still to be coloured in.
                recipe && <GoodIcon good={recipe.output} size={30} faded />
              )}
            </span>
          </div>
          {e.output !== NONE && <p className="muted">{name(e.output)} is waiting; no inputs until it is collected.</p>}
        </>
      )}
      {game.player !== null && e.owner === game.player && isMovable(e.kind) && (
        <button className="button" title="R" onClick={() => game.submit({ type: 'move', player: game.player!, id, x: e.x, y: e.y, rot: ((e.rot + 1) & 3) as Dir })}>
          Turn
        </button>
      )}
      {built && (
        <button
          className="danger"
          onClick={() => {
            if (game.player !== null) game.submit({ type: 'demolish', player: game.player, id });
            history.record(built);
            onClose();
          }}
        >
          Demolish
        </button>
      )}
    </div>
  );
}
