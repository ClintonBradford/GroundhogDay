import { useState, useSyncExternalStore } from 'react';
import { ANY_GEM } from '@groundhog/content';
import { altarMelted, builtBy, NONE, projectedIncome, type Dir, type Entity, type SimEvent, type World } from '@groundhog/sim';
import type { DemolishHistory } from '#/game/history.ts';
import type { GameSource } from '#/game/source.ts';
import { goodColour } from '#/game/palette.ts';
import { sameTool, TOOLS, type Tool } from '#/game/tools.ts';
import { Burrowpedia } from './Burrowpedia.tsx';

const ARROWS = ['↑ north', '→ east', '↓ south', '← west'];
const SPEEDS = [
  { label: '⏸', value: 0 },
  { label: '1×', value: 1 },
  { label: '4×', value: 4 },
  { label: '16×', value: 16 },
];

interface Props {
  game: GameSource;
  history: DemolishHistory;
  tool: Tool;
  onTool: (t: Tool) => void;
  rot: Dir;
  onRotate: (r: Dir) => void;
  selected: number | null;
  onSelect: (id: number | null) => void;
}

export function Hud({ game, history, tool, onTool, rot, onRotate, selected, onSelect }: Props) {
  useSyncExternalStore(game.subscribe, game.getVersion, () => 0);
  useSyncExternalStore(history.subscribe, history.getVersion, () => 0);
  const [pedia, setPedia] = useState(false);
  const w = game.world;
  const rules = w.content.src.rules;
  const p = w.players[game.player]!;
  const cycle = rules.hopsPerDay + rules.nightHops;
  const phase = w.tick % cycle;
  const day = Math.floor(w.tick / cycle) + 1;
  const daylight = Math.min(1, phase / rules.hopsPerDay);
  const isNight = phase >= rules.hopsPerDay;
  const recent = w.events.filter((e) => e.tick > w.tick - 8).slice(-3);
  const fmt = (n: number) => n.toLocaleString();

  return (
    <>
      <div className="hud-top">
        <div className="panel sky" title={isNight ? 'Night' : `Day ${day}`}>
          <svg width="96" height="40" viewBox="0 0 96 40">
            <path d="M6 36 A42 30 0 0 1 90 36" fill="none" stroke="#ffffff88" strokeWidth="2" />
            {!isNight ? (
              <circle cx={48 - 42 * Math.cos(Math.PI * daylight)} cy={36 - 30 * Math.sin(Math.PI * daylight)} r="6" fill="#ffca28" />
            ) : (
              <circle cx="48" cy="12" r="6" fill="#e0e0ff" />
            )}
          </svg>
          <div>
            <strong>Day {day}</strong>
            <div className="muted">{isNight ? 'Night' : `${Math.round(daylight * 100)}% of daylight`}</div>
          </div>
        </div>
        <div className="panel">
          <strong>🌰 {fmt(p.money)}</strong>
          <div className="muted">
            +{fmt(projectedIncome(w)[game.player]!)} per day · yesterday +{fmt(p.lastDayIncome)}
          </div>
        </div>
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
        {game.status && <div className="panel status">{game.status}</div>}
        <button className="panel" onClick={() => setPedia(true)}>
          📖 Burrowpedia
        </button>
      </div>

      <div className="hud-tools panel" role="radiogroup" aria-label="Tool">
        {TOOLS.map((t) => (
          <label key={t.key} className={sameTool(t.tool, tool) ? 'on' : ''} title={t.hint}>
            <input type="radio" name="tool" checked={sameTool(t.tool, tool)} onChange={() => onTool(t.tool)} />
            <kbd>{t.key}</kbd> {t.label}
          </label>
        ))}
        {tool.kind === 'build' && (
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
                const cmd = history.undo(game.player);
                if (cmd) game.submit(cmd);
              }}
            >
              ↶ Undo{history.size ? ` (${history.size})` : ''}
            </button>
            <button
              className="danger"
              title="Remove all your holes, workshops, maypoles and paths, with every penny refunded"
              onClick={() => {
                const items = builtBy(w, game.player);
                if (!items.length) return;
                history.push(items);
                game.submit({ type: 'clear', player: game.player });
              }}
            >
              Clear everything
            </button>
          </>
        )}
      </div>

      {selected !== null && w.entities[selected] && <Inspector game={game} id={selected} onClose={() => onSelect(null)} />}

      {recent.length > 0 && (
        <div className="toasts">
          {recent.map((e, i) => (
            <div key={`${e.tick}-${i}`} className={e.kind === 'rejected' ? 'toast' : 'toast good'}>
              {describe(w, e)}
            </div>
          ))}
        </div>
      )}

      {w.completedAt !== null && (
        <div className="banner panel">
          <strong>🎉 Every altar is filled!</strong>
          <div>
            This world is complete after {Math.floor(w.completedAt / cycle) + 1} days. You can still look around, but nothing more can be built.
          </div>
        </div>
      )}

      <div className="help muted">
        Right-drag to pan · scroll to zoom · R rotates{game.canChangeSpeed ? ' · Space pauses' : ''}
      </div>
      {pedia && <Burrowpedia game={game} onClose={() => setPedia(false)} />}
    </>
  );
}

function describe(w: World, e: SimEvent) {
  switch (e.kind) {
    case 'rejected':
      if (e.reason === 'territory_in_use') return "Couldn't take the maypole down: your roads or buildings stand on its ground";
      return `Couldn't ${e.command}: ${e.reason.replaceAll('_', ' ')}`;
    case 'altar_filled':
      return `${w.content.buildings.get(w.entities[e.altar]!.def)!.name} is filled!`;
    case 'world_complete':
      return 'The last altar is filled!';
  }
}

/** One line per want: good name and delivered / count. */
function AltarWants({ w, e }: { w: World; e: Entity }) {
  const wants = w.content.buildings.get(e.def)!.wants;
  return (
    <ul className="wants">
      {wants.map((want, i) => (
        <li key={want.good} className={e.delivered[i]! >= want.count ? 'done' : ''}>
          <span className="dot" style={{ background: hex(goodColour(want.good)) }} /> {w.content.src.goods.find((g) => g.id === want.good)!.name}{' '}
          {e.delivered[i]}/{want.count}
        </li>
      ))}
    </ul>
  );
}

/** Overall progress towards finishing the world: every altar filled. */
function Altars({ w }: { w: World }) {
  const altars = w.entities.filter((e): e is Entity => e?.kind === 'altar');
  if (!altars.length) return null;
  let got = 0;
  let need = 0;
  for (const e of altars)
    w.content.buildings.get(e.def)!.wants.forEach((want, i) => {
      got += Math.min(want.count, e.delivered[i]!);
      need += want.count;
    });
  const melted = altars.filter((e) => altarMelted(w, e)).length;
  return (
    <div className="panel" title="Deliver what every altar wants to finish the world">
      <strong>
        🗿 {got}/{need} offerings
      </strong>
      <div className="muted">
        {melted}/{altars.length} altars melted
      </div>
    </div>
  );
}

function Inspector({ game, id, onClose }: { game: GameSource; id: number; onClose: () => void }) {
  const w = game.world;
  const e = w.entities[id]!;
  const c = w.content;
  const name = (goodIdx: number) => c.src.goods[goodIdx]!.name;
  const title = e.kind === 'node' ? c.nodes.get(e.def)!.name : c.buildings.get(e.def)!.name;
  const mine = e.owner === game.player;
  const recipes = c.src.recipes.filter((r) => r.inputs.length <= e.slots.length);
  const def = e.kind === 'node' ? null : c.buildings.get(e.def)!;

  return (
    <div className="inspector panel">
      <header>
        <strong>{title}</strong>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>
      {e.kind === 'node' && (
        <p>
          {e.stock} left today (restocks at dawn, {c.nodes.get(e.def)!.yield} a day).
        </p>
      )}
      {e.kind === 'home' && <p>{c.buildings.get(e.def)!.walkers} groundhog(s) come out of here each morning.</p>}
      {e.kind === 'burrow' && <p>Groundhogs sell any good they drop here.</p>}
      {e.kind === 'tower' && (
        <p>Keeps the snow melted for {def!.radius} tiles around. It can only come down once nothing of yours stands on the ground it melts.</p>
      )}
      {e.kind === 'altar' && (
        <>
          <p>
            {altarMelted(w, e)
              ? 'Groundhogs passing by leave anything it still wants.'
              : 'Frozen. Put up maypoles until their melted ground reaches it.'}
          </p>
          <AltarWants w={w} e={e} />
        </>
      )}
      {e.kind === 'workshop' && (
        <>
          <label className="field">
            Recipe{' '}
            <select
              value={e.recipe ?? ''}
              disabled={!mine}
              onChange={(ev) => game.submit({ type: 'setRecipe', player: game.player, id, recipe: ev.target.value || null })}
            >
              <option value="">— none —</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {c.src.goods.find((g) => g.id === r.output)!.name}
                </option>
              ))}
            </select>
          </label>
          {e.recipe && (
            <p className="muted">
              Needs:{' '}
              {c.recipes
                .get(e.recipe)!
                .inputs.map((i) => (i === ANY_GEM ? 'any gem' : c.src.goods.find((g) => g.id === i)!.name))
                .join(' + ')}
            </p>
          )}
          <div className="slots">
            {e.slots.map((g, i) => (
              <span key={i} className="slot" title={g === NONE ? 'empty' : name(g)} style={g === NONE ? {} : { background: hex(goodColour(c.goodIds[g]!)) }} />
            ))}
            <span className="arrow">→</span>
            <span
              className="slot out"
              title={e.output === NONE ? 'empty' : name(e.output)}
              style={e.output === NONE ? {} : { background: hex(goodColour(c.goodIds[e.output]!)) }}
            />
          </div>
          {e.output !== NONE && <p className="muted">{name(e.output)} is waiting; no inputs until it is collected.</p>}
        </>
      )}
      {mine && (e.kind === 'home' || e.kind === 'workshop' || e.kind === 'tower') && (
        <button
          className="danger"
          onClick={() => {
            game.submit({ type: 'demolish', player: game.player, id });
            onClose();
          }}
        >
          Demolish
        </button>
      )}
    </div>
  );
}

export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
