import { useEffect, useMemo, useRef, useState } from 'react';
import { ANY_GEM, canMake, chainsOf, type BuildingDef, type CheckedContent } from '@groundhog/content';
import { findGoods, gemsOf, nameOf, tally } from '#/game/goods.ts';
import type { GameSource } from '#/game/source.ts';
import { bookSprite } from '#/game/art/icons.ts';
import { GoodIcon, Nut, Picture } from './Picture.tsx';

const BOOK = [{ art: bookSprite, x: 0, y: 0 }];
const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;

interface GoodsProps {
  counts: ReadonlyArray<readonly [id: string, count: number]>;
  content: CheckedContent;
  /** What several of ANY_GEM are. */
  gems?: string;
  /** Clicking a good turns to its page. */
  onPick?: (good: string) => void;
}

/** Goods and how many of each. */
function Goods({ counts, content, gems, onPick }: GoodsProps) {
  return (
    <ul className="goods">
      {counts.map(([id, n]) => {
        const label = (
          <>
            {n > 1 && <span className="count">{n} ×</span>}
            {id !== ANY_GEM && <GoodIcon good={id} size={26} />} {id === ANY_GEM && n > 1 ? gems : nameOf(content, id)}
          </>
        );
        return <li key={id}>{onPick && id !== ANY_GEM ? <button onClick={() => onPick(id)}>{label}</button> : <span>{label}</span>}</li>;
      })}
    </ul>
  );
}

/** What a recipe asks for. */
export const Inputs = ({ inputs, ...rest }: { inputs: readonly string[] } & Pick<GoodsProps, 'content' | 'onPick'>) => <Goods counts={tally(inputs)} gems="different gems" {...rest} />;

/** Every good there is and how to make it, generated from the content data. Opened from a workshop, it sets what that makes. */
export function Burrowpedia({ game, workshop, onClose }: { game: GameSource; workshop: number | null; onClose: () => void }) {
  const c = game.content;
  const w = game.world;
  const entity = workshop === null ? undefined : w.entities[workshop];
  const slots = entity?.slots.length;
  const recipe = entity?.recipe ?? null;
  const [text, setText] = useState('');
  const [all, setAll] = useState(workshop === null);
  const [picked, setPicked] = useState(() => c.recipes.find((r) => r.id === recipe)?.output ?? null);
  const page = useRef<HTMLDivElement>(null);
  // Every seat has its gem from the start, so these never change.
  const gems = useMemo(() => gemsOf(w), [w]);
  const found = useMemo(() => findGoods(c, { text, slots, gems: all ? undefined : gems }), [c, text, slots, all, gems]);
  const listed = found.flatMap(([, ids]) => ids);
  // What was picked stays open while it is out of the list: a good's ingredients needn't be in it.
  const open = picked ?? listed[0] ?? null;
  const chains = chainsOf(c);
  const altars = w.entities.flatMap((e) => (e?.kind === 'altar' ? [w.content.buildings.get(e.def)!] : []));
  const mine = game.player === null ? null : w.content.goodIds[w.players[game.player]!.gem];

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    // Wherever the focus is, the game gets no keys while the book is open.
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const turnTo = (good: string) => {
    setPicked(good);
    page.current?.scrollTo(0, 0);
  };
  const choose = (id: string | null) => {
    if (game.player !== null) game.submit({ type: 'setRecipe', player: game.player, id: workshop!, recipe: id });
    onClose();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Burrowpedia" onClick={onClose}>
      <div className="panel pedia" onClick={(e) => e.stopPropagation()}>
        <header>
          <strong>
            <Picture parts={BOOK} width={36} height={28} /> {workshop === null ? 'Burrowpedia' : 'What should it make?'}
          </strong>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="finder">
          <input
            type="search"
            autoFocus
            value={text}
            placeholder="A good, or what it's made from"
            aria-label="Find a good"
            onChange={(e) => {
              setText(e.target.value);
              setPicked(null);
            }}
          />
          <label>
            <input type="checkbox" checked={!all} onChange={(e) => setAll(!e.target.checked)} /> only what this world's gems can make
          </label>
        </div>
        <div className="book">
          <div className="index">
            {found.map(([steps, ids]) => (
              <section key={steps} aria-label={steps ? plural(steps, 'step') : 'Harvested'}>
                <h3>{steps ? plural(steps, 'step') : 'Harvested'}</h3>
                {ids.map((id) => {
                  const makeable = canMake(chains.get(id)!, gems);
                  return (
                    <button key={id} className={`entry${id === open ? ' on' : ''}${makeable ? '' : ' beyond'}`} aria-current={id === open} onClick={() => turnTo(id)}>
                      <GoodIcon good={id} size={28} lazy />
                      <span className="name">
                        {nameOf(c, id)}
                        {id === mine && <em> (yours)</em>}
                      </span>
                      <span className="worth">
                        <Nut size={16} lazy /> {c.values[id]!.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </section>
            ))}
            {!listed.length && <p className="muted">Nothing like that{all ? '' : ' that this world can make'}.</p>}
          </div>
          <div className="page" ref={page}>
            {open && <Page key={open} c={c} good={open} gems={gems} altars={altars} onPick={turnTo} choosing={slots === undefined ? null : { slots, recipe, choose }} />}
          </div>
        </div>
        {recipe && (
          <button className="link" onClick={() => choose(null)}>
            Make nothing here for now
          </button>
        )}
      </div>
    </div>
  );
}

interface PageProps {
  c: CheckedContent;
  good: string;
  gems: ReadonlySet<string>;
  /** The altars of this world. */
  altars: readonly BuildingDef[];
  onPick: (good: string) => void;
  /** For a workshop: how many goods it has room for, and what it makes now. */
  choosing: { slots: number; recipe: string | null; choose: (recipe: string) => void } | null;
}

/** All there is to know about one good. */
function Page({ c, good, gems, altars, onPick, choosing }: PageProps) {
  const g = c.goods.find((x) => x.id === good)!;
  const recipe = c.recipes.find((r) => r.output === good);
  const chain = chainsOf(c).get(good)!;
  const uses = c.recipes.filter((r) => r.inputs.includes(good) || (g.kind === 'gem' && r.inputs.includes(ANY_GEM))).map((r) => r.output);
  const wantedBy = altars.filter((b) => b.wants.some((want) => want.good === good));
  const sources = c.nodes.filter((n) => n.good === good || (n.good === ANY_GEM && g.kind === 'gem')).map((n) => n.name);
  const small = Math.min(...c.buildings.filter((b) => b.kind === 'workshop').map((b) => b.roles.filter((r) => r === 'in').length));
  const missing = [...chain.named].filter((id) => !gems.has(id));
  return (
    <>
      <h2>
        <GoodIcon good={good} size={64} /> {g.name}
      </h2>
      {g.description && <p>{g.description}</p>}
      <p>
        Sells for <Nut size={18} /> <strong>{c.values[good]!.toLocaleString()}</strong>
      </p>
      {!canMake(chain, gems) && (
        <p className="alert">
          {missing.length
            ? `Nobody in this world digs up ${missing.map((id) => nameOf(c, id)).join(', ')}.`
            : `It takes ${chain.gems} different gems, and this world has ${gems.size}.`}
        </p>
      )}
      {recipe ? (
        <>
          <h3>Made from</h3>
          <Inputs inputs={recipe.inputs} content={c} onPick={onPick} />
          {choosing &&
            (recipe.id === choosing.recipe ? (
              <p className="muted">This workshop makes it already.</p>
            ) : recipe.inputs.length > choosing.slots ? (
              <p className="muted">This workshop is too small for it.</p>
            ) : (
              <button className="button" onClick={() => choosing.choose(recipe.id)}>
                Make this here
              </button>
            ))}
          <p className="muted">
            {recipe.inputs.length > small ? 'Needs a large workshop' : 'Fits in any workshop'} · worth {(recipe.multiplierPct / 100).toFixed(2)} × its parts
          </p>
          {c.depth[good]! > 1 && (
            <>
              <h3>From scratch</h3>
              <Goods counts={[...c.goods.map((x) => x.id), ANY_GEM].flatMap((id) => (chain.raw[id] ? [[id, chain.raw[id]] as const] : []))} content={c} gems="gems" />
            </>
          )}
          {chain.gems > 0 && (
            <p className="muted">
              {chain.gems === 1 ? 'Any one gem will do.' : `Needs ${chain.gems} different gems, so ${chain.gems} players.`}
            </p>
          )}
        </>
      ) : (
        <p>
          Harvested from: {sources.join(', ')}.{g.kind === 'gem' && ' Each player digs up one kind of gem, so trade with your neighbours for theirs.'}
        </p>
      )}
      {wantedBy.length > 0 && <p>Wanted by the {wantedBy.map((a) => a.name).join(' and the ')}.</p>}
      {uses.length > 0 && (
        <>
          <h3>Goes into</h3>
          <Goods counts={uses.map((id) => [id, 1])} content={c} onPick={onPick} />
        </>
      )}
    </>
  );
}
