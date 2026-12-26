/** Cranes: a wooden arm on a stump that takes a good from one groundhog or train and swings it round to another. */
import { ownerColour, PAPER } from '../palette.ts';
import type { Sprite } from './bake.ts';
import type { Brush } from './brush.ts';
import { SUNNY } from './buildings.ts';
import { at, blob, curve, disc, drum, ellipse, poly, type Pt } from './shapes.ts';
import { turned } from './solids.ts';

const WOOD = 0xe6b06c;
const DARK_WOOD = 0xb8733f;
/** Where the hand is: ahead, to the right and up, in tiles. */
const HAND = [0.72, 0, 0.62] as const;

/** How far the arm swings from one side to another, in eighths of a turn clockwise. Half a turn always goes clockwise. */
export function swingOf(from: number, to: number) {
  const swing = ((to - from + 12) % 8) - 4;
  return swing === -4 ? 4 : swing;
}

/** Where what it holds goes, in px from the middle of the crane. */
export function palm(heading: number): Pt {
  const [x, y] = turned(heading).at(...HAND);
  return [x, y - 4];
}

/**
 * `heading` is where the arm points just now, and `from` and `to` where it takes and gives, in eighths of a turn
 * clockwise from north.
 */
export function craneSprite(player: number, from: number, to: number, heading: number): Sprite {
  const name = (towards: number) => `crane ${player} ${from} ${to} ${towards}`;
  return { name: name(heading), like: name(from), box: [-47, -52, 50, 14], draw: (b) => crane(b, ownerColour(player), from, to, heading) };
}

function crane(b: Brush, colour: number, from: number, to: number, heading: number) {
  b.shape(drum(0, 0, -0.02, 0.13, 0.37, 0.35), DARK_WOOD, { ink: 1.8 });
  b.shape(disc(0, 0, 0.13, 0.35), WOOD, { ink: 1.6 });
  // Painted on the stump: which way it swings.
  const swing = swingOf(from, to);
  const ring = (t: number, r: number) => turned(from + swing * t).at(r, 0, 0.13);
  const neck = Math.abs(swing) === 4 ? 0.72 : 0.5;
  const steps = Array.from({ length: 11 }, (_, i) => (i / 10) * neck);
  b.shape(poly([...steps.map((t) => ring(t, 0.28)), ring(neck, 0.34), ring(1, 0.235), ring(neck, 0.13), ...[...steps].reverse().map((t) => ring(t, 0.19))]), colour, { ink: 1.2, flat: true });
  const f = turned(heading);
  const near = f.seen(1, 0);
  const arm = () => {
    const [shoulder, elbow, hand] = [f.at(0, 0, 0.66), f.at(0.34, 0, 0.84), f.at(...HAND)];
    b.tubes([[curve(shoulder, elbow, hand), 4.4]], WOOD, 1.5);
    const [x, y] = hand;
    b.shape(ellipse(x, y + 1.6, 4.6, 3), colour, { ink: 1.4 });
    // A big glove, palm up.
    b.shape(blob([x - 9, y - 6.4], [x - 5, y - 3.4], [x + 4, y - 3.4], [x + 8.6, y - 7], [x + 9.6, y - 2.6], [x + 4, y + 2.4], [x - 4, y + 2.6], [x - 9.6, y - 1.8]), PAPER, { ink: 1.6 });
  };
  const post = () => {
    const [, foot] = at(0, 0, 0.13);
    b.shape(poly([[-4.4, foot + 1], [-3.4, foot - 20], [3.4, foot - 20], [4.4, foot + 1]], 1), colour, { ink: 1.7 });
    b.shape(ellipse(0, foot - 22, 5.4, 5), SUNNY, { ink: 1.5 });
  };
  for (const part of near ? [post, arm] : [arm, post]) part();
}
