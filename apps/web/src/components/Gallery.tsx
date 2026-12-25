import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { checkContent } from '@groundhog/content';
import type { Dir } from '@groundhog/sim';
import { bake, type Sprite } from '#/game/art/bake.ts';
import { boardSprite, burrowSprite, dishAt, dishRest, holeSprite, kitchenSprite, maypoleSprite, paintboxSprite, planterSprite, statueSprite, type WorkshopPlan } from '#/game/art/buildings.ts';
import { cartSprite, puffSprite, seat, type Rig } from '#/game/art/carts.ts';
import { goodSprite } from '#/game/art/goods.ts';
import { hogSprite, looks, puzzledSprite, type HogPose } from '#/game/art/hogs.ts';
import { bookSprite, chestnutSprite, crossingSprite, faceSprite, hammerSprite, magnifierSprite, roadSprite } from '#/game/art/icons.ts';
import { frozenNodeSprite, nodeKinds, nodeSprite } from '#/game/art/nodes.ts';
import { crayonSprite, easelSprite, flingSprite, handoffSprite, messagePostSprite } from '#/game/art/planned.ts';
import { at } from '#/game/art/shapes.ts';
import { stationSprite } from '#/game/art/stations.ts';
import { modelRailway, plannedContent } from '#/game/demo.ts';
import { LocalGame } from '#/game/local-game.ts';
import { ownerColours } from '#/game/palette.ts';
import { Renderer } from '#/game/renderer.ts';
import { stub, WAYS } from '#/game/routes.ts';
import type { Placed } from '#/game/scene.ts';
import { sameTool, type Tool } from '#/game/tools.ts';
import { edges, Picture } from './Picture.tsx';

const RIGS: readonly Rig[] = ['tub', 'engine', 'springer'];
const DIRS: readonly Dir[] = [0, 1, 2, 3];
const content = checkContent(plannedContent);
const gems = content.goods.filter((g) => g.kind === 'gem').map((g) => g.id);

/** Everything a tile of road can look like: on its own, a loose end, one way across it, or any two together. */
const ways = [0, ...DIRS.map(stub), ...WAYS.map((w) => w.bit), ...WAYS.flatMap((a, i) => WAYS.slice(i + 1).map((b) => a.bit | b.bit))];

type Art = Sprite | readonly Placed[];
const put = (art: Sprite, x = 0, y = 0, more: Partial<Placed> = {}): Placed => ({ art, x, y, ...more });

/** A groundhog with something on its head, or two things if it is a hauler. */
function laden(pose: HogPose, ...goods: string[]): Placed[] {
  const wide = goods.length > 1 ? 11 : 0;
  return [put(hogSprite(pose)), ...goods.map((g, i) => put(goodSprite(g), (i ? 1 : -1) * wide, wide ? -45 : -39.5, { size: 1.05 }))];
}

function cart(rig: Rig, home: number, player: number, heading: number, good: string | null): Placed[] {
  const art = cartSprite({ rig, home, player, heading, carrying: good !== null });
  const [x, y] = seat({ rig, heading });
  return [put(art, 0, 0, { flip: art.flip }), ...(good ? [put(goodSprite(good), x, y - 39.5, { size: 1.05 })] : [])];
}

/** A workshop with goods in its dishes, laid out as in the game. */
function workshop(plan: WorkshopPlan, player: number, makes: string | null, dishes: ReadonlyArray<string | null>, night: boolean): Placed[] {
  let slot = 0;
  const standing = plan.roles.flatMap((role, i) => {
    const good = role === 'solid' ? null : dishes[slot++];
    const depth = at(...dishAt(plan, i))[1];
    if (role === 'solid' && plan.roles.length % 2 && i === (plan.roles.length - 1) / 2) return [];
    if (role === 'solid') return [{ depth, part: put(planterSprite(), ...at(...dishAt(plan, i))) }];
    return good ? [{ depth, part: put(goodSprite(good), ...dishRest(plan, i), { size: role === 'out' ? 1.08 : 0.92 }) }] : [];
  });
  const kitchen = { depth: 0, part: put(kitchenSprite(plan, makes, night)) };
  return [put(boardSprite(plan, player)), ...[...standing, kitchen].sort((a, b) => a.depth - b.depth).map((s) => s.part)];
}
const SMALL: WorkshopPlan = { w: 2, h: 2, roles: ['in', 'in', 'in', 'out'] };
const THRIFTY: WorkshopPlan = { w: 2, h: 2, roles: ['in', 'solid', 'in', 'out'] };
const LARGE: WorkshopPlan = { w: 3, h: 3, roles: ['in', 'in', 'in', 'in', 'solid', 'in', 'solid', 'out', 'solid'] };

function altar(def: string, melted: boolean, given: number, wants: readonly string[]): Placed[] {
  const state = { def, melted, offerings: wants.map((good, i) => ({ good, given: i < given })) };
  return [put(paintboxSprite(state)), put(statueSprite(state))];
}
const FROST = ['mortar', 'mortar', 'mortar', 'mortar', 'burrow_brick', 'burrow_brick', 'burrow_brick', 'winter_feast', 'winter_feast'];

/** Whether a drawing reaches the edge of its box, where the rest of it is cut off, by name. */
const cut = new Map<string, boolean>();
function isCutOff(art: Sprite) {
  const known = cut.get(art.name);
  if (known !== undefined) return known;
  const painted = bake(art, 2);
  const { width, height } = painted;
  const { data } = painted.getContext('2d')!.getImageData(0, 0, width, height);
  const inked = (x: number, y: number) => data[(y * width + x) * 4 + 3]! > 60;
  let found = false;
  for (let x = 0; x < width; x++) found ||= inked(x, 0) || inked(x, height - 1);
  for (let y = 0; y < height; y++) found ||= inked(0, y) || inked(width - 1, y);
  cut.set(art.name, found);
  return found;
}

export default function Gallery() {
  const [player, setPlayer] = useState(0);
  const [night, setNight] = useState(false);
  const [zoom, setZoom] = useState(1.5);

  const show = (art: Art, name?: string) => {
    const parts = 'draw' in art ? [put(art)] : art;
    const edge = (i: 0 | 1 | 2 | 3) => (i < 2 ? Math.min : Math.max)(...parts.map((p) => edges(p)[i]));
    return (
      <figure key={`${name} ${parts.map((p) => p.art.name).join()} ${parts[0]?.flip}`} style={{ margin: 0, textAlign: 'center', outline: parts.some((p) => isCutOff(p.art)) ? '4px solid red' : 'none' }}>
        <Picture parts={parts} width={(edge(2) - edge(0)) * zoom} height={(edge(3) - edge(1)) * zoom} />
        {name && <figcaption className="muted">{name}</figcaption>}
      </figure>
    );
  };
  const pose = (more: Partial<HogPose>): HogPose => ({ home: 0, player, back: false, carrying: false, air: 0, ...more });
  const depths = [...new Set(content.goods.map((g) => content.depth[g.id]!))].sort((a, b) => a - b);

  return (
    <main style={{ height: '100%', overflow: 'auto', padding: '24px 32px', boxSizing: 'border-box' }}>
      <h1>Sprites</h1>
      <ModelRailway />
      <div className="panel" style={{ position: 'sticky', top: 0, zIndex: 1, display: 'flex', gap: 20, alignItems: 'center', width: 'fit-content', marginTop: 16 }}>
        <span role="radiogroup" aria-label="Player" style={{ display: 'flex', gap: 6 }}>
          {ownerColours.map((c, i) => (
            <button key={c} role="radio" aria-checked={i === player} aria-label={`Player ${i + 1}`} onClick={() => setPlayer(i)} style={{ width: 28, height: 28, borderRadius: 14, border: `${i === player ? 4 : 2}px solid #4a2f45`, background: `#${c.toString(16).padStart(6, '0')}` }} />
          ))}
        </span>
        <label>
          <input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} /> Night
        </label>
        <label>
          Size <input type="range" min={0.5} max={4} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
      </div>

      <Shelf title="Groundhogs">
        {looks.flatMap((_, home) => [show(hogSprite(pose({ home }))), show(hogSprite(pose({ home, back: true })))])}
      </Shelf>
      <Shelf title="At work, and at rest">
        {([0, 1, 2] as const).map((air) => show(hogSprite(pose({ home: 5, air })), ['standing', 'taking off', 'in the air'][air]))}
        {show(laden(pose({ home: 7, carrying: true }), 'dew'), 'carrying')}
        {show(laden(pose({ home: 4, carrying: true, back: true }), 'sleigh'), 'carrying off')}
        {show([put(hogSprite(pose({ home: 5, mood: 'stuck' }))), put(puzzledSprite(), 17, -38)], 'nowhere to go')}
        {show(hogSprite(pose({ home: 9, mood: 'glad' })), 'glad')}
        {show(hogSprite(pose({ home: 9, mood: 'glad', back: true })), 'glad')}
        {show(hogSprite(pose({ home: 2, job: 'hauler' })), 'hauler')}
        {show(laden(pose({ home: 2, job: 'hauler', carrying: true }), 'snow_globe', 'lantern'), 'hauler, two goods')}
        {show(hogSprite(pose({ home: 7, job: 'driver' })), 'engine driver')}
        {show(hogSprite(pose({ home: 3, job: 'jumper' })), 'springer')}
      </Shelf>
      {RIGS.map((rig, r) => (
        <Shelf key={rig} title={{ tub: 'Tub: a slow cart', engine: 'Engine: a fast one', springer: 'Springer: hops over oncoming carts' }[rig]}>
          {DIRS.map((rot) => show(stationSprite(rig, player, rot, r, night)))}
          {[2, 3, 4, 5, 6, 7, 0, 1].map((heading, i) => show(cart(rig, r * 4 + i, player, heading, i % 2 ? gems[i]! : null)))}
          {rig === 'engine' && show(puffSprite())}
        </Shelf>
      ))}
      {content.paths.map((p) => (
        <Shelf key={p.id} title={p.name}>{ways.map((w) => show(roadSprite(p.id, w)))}</Shelf>
      ))}
      <Shelf title="Buildings">
        {show(burrowSprite(player, night), 'burrow')}
        {DIRS.map((rot) => show(holeSprite(player, rot, rot, night), 'hole'))}
        {show(workshop(SMALL, player, 'clover_tea', ['clover', 'dew', null, 'clover_tea'], night), 'small workshop')}
        {show(workshop(SMALL, player, null, [], night), 'nothing to make yet')}
        {show(workshop(LARGE, player, 'winter_feast', ['clover', null, 'twig', null, 'dew', 'winter_feast'], night), 'large workshop')}
        {show(maypoleSprite(player), 'maypole')}
      </Shelf>
      <Shelf title="Altars">
        {show(altar('frost_altar', false, 0, FROST), 'frozen')}
        {show(altar('frost_altar', true, 4, FROST), 'some given')}
        {show(altar('frost_altar', true, 9, FROST), 'finished')}
        {show(altar('twin_altar', true, 2, ['trinket', 'trinket', 'trinket', 'lantern', 'lantern']), 'twin altar')}
      </Shelf>
      <Shelf title="Resources, from full to picked bare, and frozen">
        {nodeKinds.flatMap((kind) => [...(kind === 'vein' ? [2, 1, 0] : [3, 2, 1, 0]).map((left) => show(nodeSprite(kind, left, gems[0]!))), show(frozenNodeSprite(kind))])}
      </Shelf>
      <Shelf title="Every player's gem">{gems.map((gem) => show(nodeSprite('vein', 2, gem), content.goods.find((g) => g.id === gem)!.name))}</Shelf>
      {depths.map((depth) => (
        <Shelf key={depth} title={depth ? `Goods, depth ${depth}` : 'Raw goods'}>
          {content.goods.filter((g) => content.depth[g.id] === depth).map((g) => show(goodSprite(g.id), g.name))}
        </Shelf>
      ))}
      <Shelf title="Planned: not in the game yet">
        {['dirt', 'flagstone'].flatMap((road) => ([0, 1] as const).map((side) => show(crossingSprite(road, side), 'level crossing')))}
        {DIRS.map((rot) => show(holeSprite(player, rot, rot, night, 'twins'), 'twins'))}
        {DIRS.map((rot) => show(holeSprite(player, rot, rot, night, 'hauler'), 'hauler'))}
        {show(workshop(THRIFTY, player, 'yarn', ['hay', 'twine', null], night), 'thrifty workshop')}
        {[1, 2, 3, 4, 5].map((heading) => show(handoffSprite(player, 1, 5, heading, 'dew'), 'hand-off'))}
        {show(handoffSprite(player, 0, 2, 2, null), 'hand-off, 90°')}
        {(['ready', 'loaded', 'thrown'] as const).map((state) => show(flingSprite(player, 1, state, 'hay'), `fling, ${state}`))}
        {show(messagePostSprite(player, false), 'message post')}
        {show(messagePostSprite(player, true), 'unread')}
        {show(easelSprite('syrup', 3, 1), 'shrine')}
        {show(easelSprite('syrup', 3, 3), 'shrine, finished')}
        {(['harvest', 'worth', 'reach', 'hush'] as const).map((kind) => show(crayonSprite(kind, player, 'hay'), `crayon: ${kind}`))}
      </Shelf>
      <Shelf title="Interface">{[magnifierSprite, hammerSprite, chestnutSprite, bookSprite, faceSprite].map((art) => show(art))}</Shelf>
    </main>
  );
}

const shelf: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '14px 18px', alignItems: 'end' };
const Shelf = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ marginTop: 28 }}>
    <h2 style={{ margin: '0 0 10px' }}>{title}</h2>
    <div style={shelf}>{children}</div>
  </section>
);

const BRUSHES: ReadonlyArray<readonly [label: string, tool: Tool]> = [
  ['Look', { kind: 'inspect' }],
  ...content.paths.map((p) => [p.name, { kind: 'path', path: p.id }] as const),
  ...['home', 'home_twins', 'rail_tub', 'rail_engine', 'rail_springer'].map((id) => [content.buildings.find((b) => b.id === id)!.name, { kind: 'build', building: id }] as const),
  ['Remove', { kind: 'demolish' }],
];

/** A practice game on the model railway instead of a new world. */
class RailwayGame extends LocalGame {
  override readonly world = modelRailway();
  override readonly content = this.world.content.src;
}

/** The real renderer and the real simulation on a small demo map, to paint roads and rails on. */
function ModelRailway() {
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
    <section>
      <p className="muted" style={{ maxWidth: 900 }}>
        Pick a brush and paint. Drag with the right button to look around, scroll to zoom, R turns what you build. Leave a gap between roads and rails: the
        simulation can't tell them apart yet, so groundhogs would wander onto the line.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        {BRUSHES.map(([label, t]) => (
          <button key={label} className="button" aria-pressed={sameTool(t, tool)} style={{ background: sameTool(t, tool) ? '#ffe58f' : '#fffcf4' }} onClick={() => setTool(t)}>
            {label}
          </button>
        ))}
        <label style={{ alignSelf: 'center' }}>
          <input type="checkbox" checked={fast} onChange={(e) => { setFast(e.target.checked); game?.setSpeed(e.target.checked ? 4 : 1); }} /> 4× speed
        </label>
      </div>
      <div ref={host} style={{ height: 620, border: '3px solid #4a2f45', borderRadius: 14, overflow: 'hidden' }} />
    </section>
  );
}
