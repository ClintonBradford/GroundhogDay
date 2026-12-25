/**
 * One component for each kind of drawing, for the stories with controls. They have a file of their own because
 * Storybook only shows the explanations of components that a story imports.
 */
import { ANY_GEM } from '@groundhog/content';
import { goodSprite } from '#/game/art/goods.ts';
import { puzzledSprite, type Job } from '#/game/art/hogs.ts';
import { roadSprite } from '#/game/art/icons.ts';
import { frozenNodeSprite, nodeSprite } from '#/game/art/nodes.ts';
import { WAYS } from '#/game/routes.ts';
import { Drawing, put } from './Drawing.tsx';
import { useLook } from './look.ts';
import { altar, cart, content, gems, laden, plans, workshop } from './pieces.ts';

interface GroundhogProps {
  /** The hole it lives in, which settles its looks. */
  home: number;
  /** Walking away from us. */
  back: boolean;
  /** How far into the air it is: 0 on the ground, 1 on the way, 2 at the top of a hop. */
  air: 0 | 1 | 2;
  /** Haulers and the drivers of carts are drawn, but not in the game yet. */
  job: Job;
  /** With nowhere to go, or with everything to be glad about. */
  mood: 'stuck' | 'glad' | undefined;
  /** What it carries: one good, or two if it is a hauler. */
  good: string | undefined;
}

/** Fur, hat and spectacles tell which hole a groundhog comes from, so it looks the same every day. Its neckerchief tells whose it is. */
export function Groundhog({ good, ...pose }: GroundhogProps) {
  const { player } = useLook();
  const goods = good ? (pose.job === 'hauler' ? [good, good] : [good]) : [];
  const parts = laden({ ...pose, player, carrying: goods.length > 0 }, ...goods);
  return <Drawing art={pose.mood === 'stuck' ? [...parts, put(puzzledSprite(), 17, -38)] : parts} />;
}

interface CartProps {
  /** A slow tub, a fast engine, or a springer that hops over oncoming carts. */
  rig: 'tub' | 'engine' | 'springer';
  /** Eighths of a turn clockwise, from 0 for north. */
  heading: number;
  /** The shed it comes from, which settles who drives it. */
  home: number;
  /** What it carries. */
  good: string | undefined;
}

/** Carts run on rails, each out of its own kind of shed. They are drawn, but not in the game yet. */
export function Cart({ rig, heading, home, good }: CartProps) {
  const { player } = useLook();
  return <Drawing art={cart(rig, home, player, heading, good)} />;
}

const SIDES = ['north', 'east', 'south', 'west'] as const;
/** The six ways across a tile, by name. */
export const ways = new Map(WAYS.map(({ bit, from, to }) => [`${SIDES[from]}–${SIDES[to]}`, bit]));

interface RoadProps {
  /** Rails are drawn, but not in the game yet. */
  path: 'dirt' | 'flagstone' | 'rail';
  /** Which ways lead across the tile. Without any it lies on its own. */
  ways: readonly string[];
}

/**
 * One tile of road or rails. It shows the ways that groundhogs really go, not which tiles touch: what looks joined is
 * joined. A side road sweeps round and lies on top of the road it joins; where two roads cross, both go straight over.
 */
export function Road({ path, ways: open }: RoadProps) {
  return <Drawing art={roadSprite(path, open.reduce((all, name) => all | ways.get(name)!, 0))} />;
}

interface WorkshopProps {
  /** The thrifty one is drawn, but not in the game yet. */
  size: 'small' | 'large' | 'thrifty';
  /** The recipe on its sign. */
  makes: string | undefined;
  /** How many of its ingredients are there. */
  filled: number;
  /** Whether its product waits to be fetched. */
  done: boolean;
}

/** A workshop's sign shows what it makes, and its dishes what has been brought. Its product appears in the yellow one. */
export function Workshop({ size, makes, filled, done }: WorkshopProps) {
  const { player, night } = useLook();
  const inputs = content.recipes.find((r) => r.output === makes)?.inputs.map((good) => (good === ANY_GEM ? gems[0]! : good)) ?? [];
  const dishes = plans[size].roles.filter((role) => role === 'in').map((_, i) => (i < filled ? (inputs[i] ?? null) : null));
  return <Drawing art={workshop(plans[size], player, makes ?? null, [...dishes, (done && makes) || null], night)} />;
}

interface AltarProps {
  def: 'frost_altar' | 'twin_altar';
  /** Reached by a maypole. Until then an altar stands frozen in the snow and takes nothing. */
  melted: boolean;
  /** How many goods it has been given today. */
  given: number;
}

/** An altar is a paintbox: every good it is given fills in a colour, and the statue with it. */
export function Altar({ def, melted, given }: AltarProps) {
  return <Drawing art={altar(def, melted, given)} />;
}

interface ResourceProps {
  kind: string;
  /** On land that nobody has claimed yet. */
  frozen: boolean;
  /** How much is left of it today. */
  left: number;
  /** What a vein gives, which depends on whose land it is on. */
  gem: string;
}

/**
 * Leaves, stones, drops and crystals show how much is left. Frozen ones are the same drawings in one coloured pencil
 * each, so that they can be told apart from far off when choosing where to expand.
 */
export function Resource({ kind, frozen, left, gem }: ResourceProps) {
  return <Drawing art={frozen ? frozenNodeSprite(kind) : nodeSprite(kind, left, gem)} />;
}

interface GoodProps {
  good: string;
}

/** Everything that is picked, made or sold. A good is about 24 px across at zoom 1, so it has to be told by its outline. */
export function Good({ good }: GoodProps) {
  return <Drawing art={goodSprite(good)} name={content.goods.find((g) => g.id === good)?.name} />;
}
