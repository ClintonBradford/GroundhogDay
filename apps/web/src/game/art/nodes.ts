/** The resources in the ground, showing how much is left to pick today. */
import { frozenPencils } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { mix, shade, type Brush } from './brush.ts';
import { drawGood, goodColour } from './goods.ts';
import { crystal, heart } from './goods/kit.ts';
import { blob, curve, ellipse, fluff, line, move, poly, type Pt } from './shapes.ts';

const BARK = 0xb0703f;
const LEAF = 0x6cc04a;
const NEW_LEAF = 0xa9e35f;
/** Picked bare: the leaves go pale until dawn brings more. */
const bare = (colour: number) => mix(colour, 0xf3f1dc, 0.58);

const leaf = blob([0, 1], [-3, -2.4], [-2.6, -6], [0, -8.4], [2.6, -6], [3, -2.4]);
const drop = blob([0, -13.5], [2.4, -8.4], [5.6, -3.4], [4.4, 1], [0, 2.6], [-4.4, 1], [-5.6, -3.4], [-2.4, -8.4]);

const drawings: Record<string, (b: Brush, left: number, gem: string | null) => void> = {
  shrub(b, left) {
    const twig = (x: number, y: number, turn: number) =>
      b.at(x, y, turn, 1, () => {
        b.tubes([[line([0, 0], [0.4, -20]), 3.8], [line([0.2, -9], [6.4, -15.6]), 3]], BARK);
        // Frozen twigs are bare: their leaves would only blur the outline.
        if (!b.pencil) b.shape(move(leaf, 0.2, -18, -0.5, 0.9), NEW_LEAF, { ink: 1.2 });
      });
    if (left > 1) twig(-6.4, -17, -0.46);
    if (left > 2) twig(7, -17, 0.52);
    if (left > 0) twig(0, -18, 0.04);
    const green = left ? LEAF : bare(LEAF);
    b.shape(fluff(0, -8.6, 21, 14.6, 8, 0.17, 0.2), green, { ink: 1.8 });
    for (const [x, y, turn] of [[-9.4, -10.4, -0.9], [-1.4, -14.4, -0.3], [6.4, -9.4, 0.8]] as const) b.shape(move(leaf, x, y + 4, turn, 0.72), shade(green, 0.45), { ink: 0, flat: true });
    for (const [x, y, turn] of [[-3.6, -3.6, -0.8], [10.8, -4.6, 0.9]] as const) b.shape(move(leaf, x, y + 4, turn, 0.72), shade(green, -0.32), { ink: 0, flat: true });
  },
  rock(b, left) {
    b.shape(blob([-17.4, 1], [-18.6, -8.6], [-11.4, -18.6], [1, -21], [11.6, -14.8], [18, -5.4], [16, 3.4], [0, 7]), 0xb3acd0, { ink: 1.8 });
    b.shape(blob([-13.4, -15.4], [-6.4, -21], [4, -21.6], [9.6, -16.8], [4.6, -14.6], [-0.4, -16.4], [-5, -12.8], [-9, -14.8]), 0x86c954, { ink: 1.5 });
    b.line(line([15.4, -8.4], [10, -8.8], [8.8, -5]), { w: 1.5 });
    const pebble = (x: number, y: number, colour: number) => b.shape(ellipse(x, y, 6.8, 5.2, -0.08), colour, { gloss: true });
    if (left > 0) pebble(8.4, 6.6, 0xe6e0f2);
    if (left > 1) pebble(-8.6, 6.8, 0xcac0e2);
    if (left > 2) pebble(-0.4, 9.6, 0xf3effa);
  },
  puddle(b, left) {
    b.shape(blob([-24, 1], [-16.6, -7.8], [-4, -8.8], [8, -10.4], [20.6, -6.4], [24, 1.6], [14, 9], [1, 8.6], [-12, 10.8], [-22, 7.4]), 0x4db8f2, {
      ink: 1.8,
      inside: () => {
        b.shape(blob([-19, 0.4], [-12, -5.4], [8, -7.4], [19, -2.4], [16, 4], [0, 4.4], [-13, 6.6]), 0x86d6fa, { ink: 0, flat: true });
        b.line(curve([7, -3.6], [11.4, -4.8], [15.6, -2.8]), { w: 1.8, colour: 0xffffff });
      },
    });
    b.shape(blob([-15.4, 2.4], [-9.6, -1.4], [-3.4, 0.6], [-7.8, 2.4], [-3, 4.4], [-9.6, 6.4]), LEAF, { ink: 1.3 });
    const dew = (x: number, y: number, size: number) => {
      b.shape(move(drop, x, y, 0, size), 0xb4e8ff, { ink: 1.5 });
      b.dab(x - 2 * size, y - 3 * size, 1.3 * size, 0xffffff, 1.8 * size);
    };
    if (left > 0) dew(-9.6, -3.4, 1.08);
    if (left > 1) dew(12, -1, 1.08);
    if (left > 2) dew(1.8, 3.8, 1.16);
  },
  clover_patch(b, left) {
    b.shape(blob([-20.4, 2.6], [-15.6, -5], [-5, -7.8], [6, -7.8], [16, -4.8], [20.4, 2.6], [10.6, 8.6], [-10.6, 8.6]), left ? 0xb2e070 : bare(0xb2e070), { ink: 1.6 });
    const clover = (x: number, y: number, size: number) => {
      b.tubes([[line([x, y], [x + 0.4, y - 9 * size]), 1.8]], 0x3f9a45, 1.2);
      for (const third of [1, 2, 0]) b.shape(move(heart, x + 0.4, y - 11 * size, (third * Math.PI * 2) / 3, 1.02 * size, 0.98 * size), 0x48b84f, { ink: 1.4 });
      b.dab(x + 0.4, y - 11 * size, 1.5, 0xd2f29a);
    };
    const spots: Pt[] = [[0, -3.4], [10.4, 3.4], [-10, 3.8]];
    spots.forEach(([x, y], i) => {
      if (i < left) clover(x, y, i ? 1 : 1.08);
      else b.line(line([x, y], [x + 0.8, y - 3.4]), { w: 1.8, colour: 0x6aa84f });
    });
  },
  vein(b, left, gem) {
    // The gem that will be carried off grows out of the rock. Nobody knows yet what a frozen vein will give.
    const grow = (x: number, y: number, size: number, turn: number) => b.at(x, y, turn, size, () => (gem ? drawGood(b, gem) : crystal(b, 0, 0, 4, 20, 0, 0xffffff)));
    if (left > 1) {
      grow(10.4, -3.4, 0.94, 0.5);
      grow(-11, -3, 0.84, -0.52);
    }
    if (left > 0) grow(0, -4.4, 1.5, 0);
    b.shape(poly([[-21, 5], [-18, -5.4], [-8, -8], [-2, -4.4], [6, -7.6], [17, -5.8], [21, 4.6], [9, 10], [-10, 10]], 4), 0x9484c4, { ink: 1.8 });
    if (left) b.line(line([17.4, -1], [11.6, 0.4], [10.6, 4.4]), { w: 1.5 });
    else for (const [x, y, r] of [[-10, -1, 3.2], [0.6, 3, 2.6], [10.4, -0.6, 3.4]] as const) crystal(b, x, y + r, r * 0.8, r * 2.2, 0, goodColour(gem ?? ''), 1.1);
  },
};

export const nodeKinds = Object.keys(drawings);

const box = [-34, -48, 34, 20] as const;

/** A resource on claimed ground: `left` is the stock still there today, `gem` the gem its owner's veins give. */
export function nodeSprite(def: string, left: number, gem: string): Sprite {
  const n = Math.min(3, left);
  return { name: `${def} ${n} ${def === 'vein' ? gem : ''}`, box, draw: (b) => drawings[def]?.(b, n, gem) };
}

/**
 * A resource nobody can reach yet, in one coloured pencil: the colour of what it gives, over a scribbled swatch
 * of the same pencil. From far off, swatch and silhouette tell the kinds apart (RULES §10).
 */
export function frozenNodeSprite(def: string): Sprite {
  const pencil = frozenPencils[def] ?? { line: 0x8f93ab, light: 0xf4f4f8, dark: 0xc4c6d4 };
  return { name: `frozen ${def}`, box, pencil, under: scribble, draw: (b) => drawings[def]?.(b, 3, null) };
}

/** A loose patch of pencil strokes over the tile. */
function scribble(b: Brush) {
  const strokes = 11;
  b.ctx.globalAlpha = 0.42;
  for (let i = 0; i < strokes; i++) {
    const x = -25 + (50 * i) / (strokes - 1);
    const reach = 12.6 * Math.sqrt(1 - (x / 30) ** 2);
    b.line(line([x - reach * 0.7, 2 + reach], [x + reach * 0.7, 2 - reach]), { w: 3.6, colour: 0x000000, taper: 0.3 });
  }
  b.ctx.globalAlpha = 1;
}
