/**
 * Drawings for what the rules plan but the game cannot build yet (RULES §5 and §7). The names are working titles
 * where §9 still leaves them open. Only the gallery uses these, so players don't download them.
 */
import { ownerColour, PAPER } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { shade, type Brush } from './brush.ts';
import { boardSprite, CREAM, SUNNY } from './buildings.ts';
import { drawGood } from './goods.ts';
import { crescent, leaf, PLAIN, star } from './goods/kit.ts';
import { arc, at, blob, curve, disc, drum, ellipse, fluff, line, move, poly, rect, type Pt } from './shapes.ts';
import { turned } from './solids.ts';

const WOOD = 0xe6b06c;
const DARK_WOOD = 0xb8733f;

// ---------- hand-off ----------

/**
 * A wooden arm that takes a good from one groundhog and swings it round to another. `heading` is where the arm points
 * just now and `from` and `to` where it takes and gives, in eighths of a turn clockwise from north.
 */
export function handoffSprite(player: number, from: number, to: number, heading: number, good: string | null): Sprite {
  return { name: `hand-off ${player} ${from} ${to} ${heading} ${good}`, box: [-47, -72, 50, 14], draw: (b) => handoff(b, ownerColour(player), from, to, heading, good) };
}

function handoff(b: Brush, colour: number, from: number, to: number, heading: number, good: string | null) {
  b.shape(drum(0, 0, -0.02, 0.13, 0.37, 0.35), DARK_WOOD, { ink: 1.8 });
  b.shape(disc(0, 0, 0.13, 0.35), WOOD, { ink: 1.6 });
  // Painted on the stump: which way it swings.
  const swing = ((to - from + 12) % 8) - 4;
  const ring = (t: number, r: number) => turned(from + (swing === -4 ? 4 : swing) * t).at(r, 0, 0.13);
  const neck = swing === -4 ? 0.72 : 0.5;
  const steps = Array.from({ length: 11 }, (_, i) => (i / 10) * neck);
  b.shape(poly([...steps.map((t) => ring(t, 0.28)), ring(neck, 0.34), ring(1, 0.235), ring(neck, 0.13), ...[...steps].reverse().map((t) => ring(t, 0.19))]), colour, { ink: 1.2, flat: true });
  const f = turned(heading);
  const near = f.seen(1, 0);
  const arm = () => {
    const [shoulder, elbow, hand] = [f.at(0, 0, 0.66), f.at(0.34, 0, 0.84), f.at(0.72, 0, 0.62)];
    b.tubes([[curve(shoulder, elbow, hand), 4.4]], WOOD, 1.5);
    const [x, y] = hand;
    if (good) b.at(x, y - 3, 0, 1.05, () => drawGood(b, good));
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

// ---------- fling pair ----------

/**
 * One of a pair that throw goods to each other. Seen from behind it, the spoon is on the left and the basket on the
 * right, so that each throws straight into the other's basket. Built `rot` way round, it throws that way.
 */
export function flingSprite(player: number, rot: number, state: 'ready' | 'loaded' | 'thrown', good: string | null = null): Sprite {
  return { name: `fling ${player} ${rot} ${state} ${good}`, box: [-65, -68, 65, 36], draw: (b) => fling(b, player, rot, state, good) };
}

function fling(b: Brush, player: number, rot: number, state: 'ready' | 'loaded' | 'thrown', good: string | null) {
  const colour = ownerColour(player);
  boardSprite({ w: 2, h: 2, roles: ['solid', 'solid', 'solid', 'solid'] }, player).draw(b);
  const f = turned((rot & 3) * 2);
  // An arrow down the middle: this way to the other one.
  b.shape(poly([f.at(-0.5, -0.07, 0.12), f.at(0.36, -0.07, 0.12), f.at(0.36, -0.2, 0.12), f.at(0.78, 0, 0.12), f.at(0.36, 0.2, 0.12), f.at(0.36, 0.07, 0.12), f.at(-0.5, 0.07, 0.12)], 1), colour, { ink: 1.3, flat: true });
  const spoon = () => {
    const v = -0.52;
    const foot = f.at(0.12, v, 0.11);
    const up = state === 'thrown';
    const bowl = up ? f.at(0.34, v, 1.05) : f.at(-0.52, v, 0.36);
    b.shape(poly([[foot[0] - 8, foot[1] + 3], [foot[0] - 4, foot[1] - 9], [foot[0] + 4, foot[1] - 9], [foot[0] + 8, foot[1] + 3]], 1.6), colour, { ink: 1.6 });
    b.tubes([[line([foot[0], foot[1] - 8], bowl), 3.6]], WOOD, 1.5);
    b.shape(ellipse(bowl[0], bowl[1], up ? 6.4 : 9.4, up ? 8.4 : 5.6), WOOD, { ink: 1.6 });
    b.shape(ellipse(bowl[0], bowl[1] - 0.6, up ? 3.8 : 6.4, up ? 5.6 : 3), shade(WOOD, -0.4), PLAIN);
    if (state === 'loaded' && good) b.at(bowl[0], bowl[1] + 0.6, 0, 1, () => drawGood(b, good));
  };
  const basket = () => {
    const [x, y] = f.at(0.1, 0.5, 0.11);
    b.shape(poly([[x - 13.6, y - 9], [x + 13.6, y - 9], [x + 10, y + 4.6], [x, y + 7.4], [x - 10, y + 4.6]], 3), 0xd99a55, {
      ink: 1.6,
      inside: () => { for (const k of [-3.6, 0.6]) b.line(curve([x - 14, y + k - 2], [x, y + k + 2.6], [x + 14, y + k - 2]), { w: 1.2, colour: DARK_WOOD, taper: 0 }); },
    });
    // A cushion with a mark to aim at.
    b.shape(fluff(x, y - 9.4, 15, 7.6, 8, 0.14), colour, { ink: 1.6 });
    b.shape(ellipse(x, y - 9.8, 8.6, 4.2), CREAM, PLAIN);
    b.shape(ellipse(x, y - 9.8, 4.4, 2.2), colour, PLAIN);
  };
  const parts = [{ part: spoon, y: f.at(0, -0.5, 0)[1] }, { part: basket, y: f.at(0, 0.5, 0)[1] }].sort((p, q) => p.y - q.y);
  for (const { part } of parts) part();
}

// ---------- message post ----------

export function messagePostSprite(player: number, unread: boolean): Sprite {
  return { name: `message post ${player} ${unread}`, box: [-27, -64, 36, 11], draw: (b) => messagePost(b, ownerColour(player), unread) };
}

function messagePost(b: Brush, colour: number, unread: boolean) {
  b.tubes([[line([-13, 4], [-13, -30]), 3.4], [line([13, 4], [13, -30]), 3.4]], 0xd9a066, 1.4);
  b.shape(rect(-18, -34, 36, 26, 2), DARK_WOOD, { ink: 1.7 });
  b.shape(rect(-14.6, -31, 29.2, 20, 1.4), 0xe9bd84, { ink: 1.1, flat: true });
  for (const [x, y, w, h, turn, paper] of [[-7, -21, 11, 13, -0.09, PAPER], [6.6, -23, 11, 9.4, 0.08, 0xffe58f]] as const) {
    b.shape(move(rect(-w / 2, -h / 2, w, h, 0.8), x, y, turn), paper, { ink: 1.2, flat: true });
    for (let k = 0; k < (h > 10 ? 3 : 2); k++) b.line(move(line([-w * 0.3, -h * 0.18 + k * 2.8], [w * 0.3, -h * 0.18 + k * 2.8]), x, y, turn), { w: 1, taper: 0 });
    b.dab(x, y - h / 2 + 1, 1.3, 0xf4502f);
  }
  b.shape(poly([[-23, -32], [0, -46], [23, -32], [20, -28.6], [0, -40], [-20, -28.6]], 1.4), colour, { ink: 1.7 });
  if (!unread) return;
  // Somebody has written.
  b.shape(blob([11, -52], [15, -58], [24, -60], [31, -56], [31.4, -48.4], [25, -44], [18, -44.4], [12.4, -39.6], [13.6, -46]), PAPER, { ink: 1.6, flat: true });
  for (const x of [17, 22, 27]) b.dab(x, -52, 1.7, 0xf4502f);
}

// ---------- shrine ----------

/** An easel asking for a few of one good. The picture on it is only sketched until they have all been brought. */
export function easelSprite(good: string, count: number, given: number): Sprite {
  return { name: `easel ${good} ${count} ${given}`, box: [-30, -66, 30, 14], draw: (b) => easel(b, good, count, given) };
}

const PENCIL = { line: 0xa79fb4, light: 0xf6f3f8, dark: 0xd9d3e0 };

function easel(b: Brush, good: string, count: number, given: number) {
  const done = given >= count;
  b.tubes([[line([0, -50], [2, -4]), 3]], DARK_WOOD, 1.3);
  b.tubes([[line([-4, -58], [-17, 5]), 3.4], [line([4, -58], [17, 5]), 3.4]], WOOD, 1.4);
  b.shape(rect(-19, -50, 38, 34, 1.6), 0xf4e3c0, { ink: 1.7 });
  b.shape(rect(-16, -47, 32, 28, 1), PAPER, {
    ink: 1.2,
    flat: true,
    inside: () => {
      if (done) for (let i = 0; i < 12; i++) b.shape(poly([[0, -32], [30 * Math.cos((i * Math.PI) / 6), -32 + 30 * Math.sin((i * Math.PI) / 6)], [30 * Math.cos(((i + 0.5) * Math.PI) / 6), -32 + 30 * Math.sin(((i + 0.5) * Math.PI) / 6)]]), 0xffe58f, PLAIN);
      b.at(0, -21.6, 0, 1.3, () => drawGood(done ? b : b.sketch(PENCIL), good));
    },
  });
  b.shape(rect(-20, -17.4, 40, 5, 1.4), DARK_WOOD, { ink: 1.5 });
  // One pot of paint for each that it asks for.
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 8.4;
    b.shape(rect(x - 3.2, -22.6, 6.4, 6.4, 1.2), i < given ? SUNNY : PAPER, { ink: 1.3, flat: true });
  }
  if (!done) return;
  b.shape(move(star(7, 5, 0.52), 17, -50, 0.2), SUNNY, { ink: 1.4 });
}

// ---------- crayons ----------

/** What a standing crayon does for the land around it. */
export type Crayon = 'harvest' | 'worth' | 'reach' | 'hush';
const wax: Record<Crayon, number> = { harvest: 0x5cbb4f, worth: 0xffb52e, reach: 0xff6f93, hush: 0x5a63c4 };

/** A fat crayon stuck in the ground. `good` is the one whose worth it raises. */
export function crayonSprite(kind: Crayon, player: number, good = 'clover'): Sprite {
  return { name: `crayon ${kind} ${player} ${kind === 'worth' ? good : ''}`, box: [-28, -66, 28, 16], draw: (b) => crayon(b, kind, ownerColour(player), good) };
}

function crayon(b: Brush, kind: Crayon, colour: number, good: string) {
  const paint = wax[kind];
  b.shape(fluff(0, 2, 21, 9.4, 9, 0.2, 0.4), paint, { ink: 1.6 });
  const [w, top] = [10.6, -40];
  const foot = arc(0, 1, w, 4.6, 0, Math.PI).pts;
  b.shape(poly([[-w * 0.86, top], [-3.4, -56], [-2, -58.6], [2, -58.6], [3.4, -56], [w * 0.86, top]], 1.6), shade(paint, 0.18), { ink: 1.7 });
  b.shape({ pts: [...foot, [-w, top], ...arc(0, top, w, 4, Math.PI, Math.PI * 2).pts, [w, top]], closed: true }, paint, {
    ink: 1.8,
    inside: () => {
      // The paper round it, with a wavy edge.
      const wave = (y: number): Pt[] => Array.from({ length: 13 }, (_, i): Pt => [-w - 1 + (i * (w + 1)) / 6, y + (i % 2 ? 1.8 : -0.4)]);
      b.shape(poly([...wave(top + 6), ...wave(-4).reverse()]), shade(paint, -0.2), { ink: 1.2, flat: true });
      b.shape(ellipse(0, -18, 8.4, 9), PAPER, { ink: 1.2, flat: true });
    },
  });
  b.at(0, 0, 0, 1, () => {
    if (kind === 'worth') b.at(0, -12.6, 0, 0.62, () => drawGood(b, good));
    else if (kind === 'harvest') for (const s of [-1, 1]) b.shape(move(leaf, 0, -13, s * 0.62, 0.86), 0x7fce48, { ink: 1.2 });
    else if (kind === 'reach') for (const [r, c] of [[6.2, 0xff6f93], [4, PAPER], [2, 0xff6f93]] as const) b.shape(ellipse(0, -18, r), c, { ink: 0, flat: true });
    else b.shape(move(crescent(5), 1, -18, -0.4), 0x5a63c4, { ink: 1.1, flat: true });
  });
  // A ribbon says whose it is.
  b.shape(poly([[-w - 1, -32.4], [w + 1, -32.4], [w + 1, -28], [-w - 1, -28]], 1), colour, { ink: 1.4 });
}
