/** Goods of depths 3 and 4 of the tree, in its order. */
import { shade, type Brush } from '../brush.ts';
import { arc, blob, both, curve, ellipse, fluff, line, move, poly, rect, type Outline, type Pt } from '../shapes.ts';
import { BARK, BLUE, bow, BRASS, CREAM, crescent, EMBER, flame, flower, gear, type Goods, GOLD, GREEN, heart, hogFace, ICE, leaf, note, PINK, PLAIN, RED, SNOW, star, steam, STEEL, VIOLET, WOOD } from './kit.ts';

const DARK = 0x4a2f45;

/** A mitten standing on its cuff, thumb to the right for `side` 1. */
function mitten(b: Brush, x: number, y: number, turn: number, side: 1 | -1, colour: number) {
  const put = (o: Outline) => move(o, x, y, turn, side, 1);
  b.shape(put(ellipse(4.4, -7.4, 2, 3.2, 0.6)), colour, { ink: 1.3 });
  b.shape(put(blob([-3.6, -2.4], [-4.2, -8], [-2.6, -12.4], [0.6, -13.4], [3.4, -11.4], [3.8, -7], [3.4, -2.4])), colour);
  b.shape(put(rect(-4.4, -3.8, 8.8, 4, 1.4)), CREAM, { ink: 1.4 });
}

/** A mug of something dark, `h` tall. */
export function mug(b: Brush, x: number, y: number, h: number, colour: number, drink = 0x57352b) {
  const w = h * 0.48;
  b.tubes([[curve([x + w * 0.9, y - h * 0.8], [x + w * 1.75, y - h * 0.78], [x + w * 1.7, y - h * 0.3], [x + w * 0.9, y - h * 0.24]), 1.6]], colour, 1.2);
  b.shape(poly([[x - w, y - h], [x + w, y - h], [x + w * 0.92, y - 0.8], [x, y + 0.6], [x - w * 0.92, y - 0.8]], 1.2), colour, { ink: 1.4 });
  b.shape(ellipse(x, y - h, w, w * 0.34), drink, { ink: 1.3, flat: true });
}

/** Two pancakes on a plate. */
export function plate(b: Brush, x: number, y: number) {
  b.shape(ellipse(x, y - 1, 6.4, 2.2), 0xffffff, { ink: 1.2 });
  for (const up of [2.4, 4.6]) b.shape(ellipse(x, y - up, 4.4, 1.9), 0xeeb05a, { ink: 1.2 });
  b.shape(rect(x - 1.5, y - 6.8, 3, 2, 0.5), 0xffef9e, { ink: 1, flat: true });
}

export const middle: Goods = {
  // ---------- depth 3 ----------
  bed_warmer: [0xe85f6c, (b, c) => {
    b.shape(rect(-2.4, -21.4, 4.8, 4.4, 1), 0x6b5a94, { ink: 1.3 });
    b.shape(both([0, -18.4], [3.6, -18], [3.4, -15], [7.8, -13], [9, -6], [7.4, -0.4], [0, 0.6]), c, {
      inside: () => { for (const x of [-5.4, 5.4]) b.line(line([x, -11.4], [x * 1.06, -2.4]), { w: 1.4, colour: shade(c, -0.4) }); },
    });
    b.shape(move(heart, 0, -3.4, 0, 0.9), CREAM, PLAIN);
  }],
  crocus: [0x9a6be2, (b, c) => {
    b.shape(blob([-9.4, -0.8], [-6, -4.4], [0, -5.6], [6, -4.4], [9.4, -0.8], [0, 1]), SNOW);
    for (const side of [-1, 1]) b.tubes([[curve([side, -3.4], [side * 3.6, -6.4], [side * 6.6, -10.6]), 1.7]], GREEN, 1.1);
    b.tubes([[line([0, -3.6], [0, -9]), 2]], 0xd8efb4, 1.2);
    const petal = blob([0, 1], [3.6, -3], [3.2, -8], [0, -12.4], [-3.2, -8], [-3.6, -3]);
    b.shape(move(petal, 0, -9, 0.42), shade(c, -0.12), { ink: 1.4 });
    b.shape(move(petal, 0, -9, -0.42), shade(c, -0.12), { ink: 1.4 });
    b.shape(move(petal, 0, -8.4, 0), shade(c, 0.24), { ink: 1.4 });
    b.line(line([0, -10.6], [0, -16]), { w: 1.4, colour: 0xffa62e });
  }],
  garden_human: [0x5b8fe0, (b, c) => {
    b.tubes([[line([5, -5.4], [10, -18]), 1.4]], WOOD, 1.1);
    b.line(line([10, -18], [11.4, -7.4]), { w: 1, taper: 0 });
    b.shape(ellipse(11.3, -6.6, 1.5), RED, { ink: 1, flat: true });
    b.shape(both([0, -9.4], [5, -8], [6.4, -2], [4.6, 0.4], [0, 0.6]), c);
    b.shape(ellipse(0, -11, 4.8, 4.6), 0xffd8b4);
    b.shape(both([0, -10.4], [4.8, -11], [4, -5.8], [0, -2.8]), 0xffffff, { ink: 1.3 });
    b.shape(poly([[-6, -13], [0.8, -22.6], [6, -13]], 1.6), RED);
    b.shape(ellipse(0, -10.6, 1.5), 0xff9c86, { ink: 1, flat: true });
    for (const x of [-2.2, 2.2]) b.dab(x, -12, 0.7, DARK, 0.9);
  }],
  barbecue: [0xe8483f, (b, c) => {
    b.tubes([[line([-3.4, -5], [-6.4, 0]), 1.4], [line([3.4, -5], [6.4, 0]), 1.4]], STEEL, 1.2);
    b.shape({ pts: arc(0, -9.6, 9, 6.8, 0, Math.PI).pts, closed: true }, shade(c, -0.1));
    b.shape({ pts: arc(0, -11.4, 9, 7, Math.PI, Math.PI * 2).pts, closed: true }, c, { gloss: true });
    b.shape(rect(-9.8, -12, 19.6, 2.6, 1.2), 0xffb03a, { ink: 1.3, flat: true });
    b.shape(rect(-2.4, -20.6, 4.8, 2.6, 1), BARK, { ink: 1.2, flat: true });
  }],
  snowhog: [0xe4f3ff, (b, c) => {
    b.tubes([[line([-5.6, -6], [-11, -10]), 1.3], [line([5.6, -6], [11, -10]), 1.3]], BARK, 1.1);
    b.shape(ellipse(0, -4.6, 7.8, 5.4), c);
    b.dab(0, -3.4, 1, DARK);
    hogFace(b, 0, -13.8, 6.6, { fur: c });
    b.shape(blob([-6.4, -9.4], [0, -7.6], [6.4, -9.4], [6.2, -6.6], [0, -5.2], [-6.2, -6.6]), RED, { ink: 1.3 });
    b.shape(poly([[2, -6.8], [5.4, -7], [5.6, -1.6], [2.8, -1.4]], 0.8), RED, { ink: 1.2 });
  }],
  mattress: [0x8fb9ee, (b, c) => {
    const side = (at: number): Pt[] => [[at * 11.4, -11], [at * 11.4, -4], [0, 1.6], [0, -5.4]];
    b.shape(poly(side(-1), 1.8), c, { inside: () => b.line(line([-12, -7], [0, -1.2]), { w: 1.5, colour: CREAM, taper: 0 }) });
    b.shape(poly(side(1), 1.8), shade(c, -0.2), { inside: () => b.line(line([12, -7], [0, -1.2]), { w: 1.5, colour: shade(CREAM, -0.14), taper: 0 }) });
    b.shape(poly([[0, -17], [11.8, -11], [0, -5], [-11.8, -11]], 2.4), CREAM, {
      inside: () => { for (const k of [-6, 0, 6]) b.line(line([k - 7, -11 + k * 0.5 + 3.5], [k + 7, -11 + k * 0.5 - 3.5]), { w: 2, colour: c, taper: 0 }); },
    });
  }],
  clockwork: [0xe0843c, (b, c) => {
    b.shape(move(gear(6.4, 7), 6, -14, 0.2), STEEL, { ink: 1.4 });
    b.dab(6, -14, 1.7, DARK);
    b.shape(move(gear(8.6, 9), -3, -7.8), c);
    b.shape(ellipse(-3, -7.8, 2.8), GOLD, { ink: 1.2 });
    b.tubes([[line([-3, -7.8], [-3, -16]), 1.8]], GOLD, 1.2);
    for (const side of [-1, 1]) b.shape(move(leaf, -3, -17, side * 1.57, 0.56), GOLD, { ink: 1.3 });
  }],
  bell: [0xffcb3d, (b, c) => {
    b.shape(ellipse(0, -1.2, 2.6, 2.2), 0xb06a2c, { ink: 1.3 });
    b.shape(both([0, -17], [4, -15.6], [5.8, -9.4], [6.8, -5], [9.4, -2.6], [0, -1.6]), c, { gloss: true, inside: () => b.line(curve([-10, -5], [0, -3.6], [10, -5]), { w: 1.3, colour: shade(c, -0.5), taper: 0 }) });
    bow(b, 0, -17.4, RED, 1.15);
  }],
  drum: [0xe04a5a, (b, c) => {
    b.shape(poly([[-8.8, -11], [8.8, -11], [8.8, -2.6], [0, 1], [-8.8, -2.6]], 1.6), c, {
      inside: () => b.line(line([-9, -9], [-5.4, -1.4], [-1.8, -7], [1.8, -0.4], [5.4, -7.4], [9, -2.4]), { w: 1.5, colour: CREAM, taper: 0 }),
    });
    b.shape(ellipse(0, -11, 9, 3.4), CREAM);
    b.tubes([[line([-7, -18.6], [2.6, -11.6]), 1.6], [line([7.6, -18.8], [-1.4, -11.4]), 1.6]], WOOD, 1.1);
    for (const [x, y] of [[2.6, -11.6], [-1.4, -11.4]] as const) b.shape(ellipse(x, y, 1.6, 1.4), WOOD, { ink: 1, flat: true });
  }],
  scarf: [0xff9538, (b, c) => {
    const end = (x: number, y: number, long: number, turn: number) => {
      const put = (o: Outline) => move(o, x, y, turn);
      for (const k of [-1.8, 0, 1.8]) b.line(put(line([k, long - 1], [k, long + 2])), { w: 1.4, taper: 0 });
      b.shape(put(rect(-2.9, 0, 5.8, long, 0.8)), c, { inside: () => { for (const at of [0.3, 0.72]) b.shape(put(rect(-4, long * at, 8, 2)), CREAM, PLAIN); } });
    };
    end(-1, -13, 11, 0.24);
    end(1.6, -13, 9, -0.3);
    b.tubes([[ellipse(0, -14.8, 6.4, 3.2), 4.4]], c, 1.4);
    for (const [x, y] of [[-6.2, -14.2], [-2.2, -11.8], [2.6, -11.9], [6.2, -14.2]] as const) b.dab(x, y, 1, CREAM, 1.6);
  }],
  mittens: [0xe0486a, (b, c) => {
    mitten(b, 4.8, -1.4, 0.16, 1, shade(c, -0.08));
    mitten(b, -4.8, 0, -0.16, -1, c);
    b.shape(move(heart, -5.6, -5.4, -0.16, 0.5), CREAM, PLAIN);
  }],
  pillow: [0x9ccbf6, (b, c) => {
    b.shape(poly([[-11, -15], [0, -13.2], [11, -15], [9.6, -7.2], [11, 0.6], [0, -1], [-11, 0.6], [-9.6, -7.2]], 2.2), c);
    for (const [x, y] of [[-4.6, -9.6], [0.4, -5.4], [5, -10]] as const) b.shape(move(star(2.2), x, y), 0xffffff, PLAIN);
  }],
  bunting: [0xf25f5c, (b, c) => {
    const flag = (x: number, y: number, turn: number, colour: number) => b.shape(move(poly([[-3, 0], [3, 0], [0, 8.8]], 0.5), x, y, turn), colour, { ink: 1.3 });
    flag(-8, -14.6, 0.24, c);
    flag(-2.8, -12.4, 0.1, GOLD);
    flag(2.8, -12.4, -0.1, 0x6fcb52);
    flag(8, -14.6, -0.24, BLUE);
    b.tubes([[curve([-11.4, -17], [-6, -13.4], [0, -12.2], [6, -13.4], [11.4, -17]), 1.2]], CREAM, 1.1);
  }],
  ink: [0x5a4aa0, (b, c) => {
    b.shape(blob([-0.4, -9], [2.4, -15], [7.6, -21], [10.6, -20.4], [9.2, -14.4], [4, -9.6]), 0xf3f6ff, { inside: () => b.line(line([0, -8], [10, -20.4]), { w: 1.1, taper: 0 }) });
    b.shape(poly([[-6, -8.6], [6, -8.6], [9, -4.6], [9, 0.2], [-9, 0.2], [-9, -4.6]], 1.4), c, { gloss: true });
    b.shape(rect(-3.6, -11.4, 7.2, 3.8, 1), 0x8a7cc8, { ink: 1.3 });
    b.shape(blob([0, -6.8], [1.8, -3.8], [0, -1.6], [-1.8, -3.8]), CREAM, PLAIN);
  }],
  kite: [0x53b8ee, (b, c) => {
    const put = (o: Outline) => move(o, 0.6, -13, 0.3);
    b.tubes([[curve([-2.2, -4], [-6.4, -4], [-6.6, -0.4], [-2.4, -0.2], [0, -2.4], [3.4, -2.6], [5.4, -0.2]), 1.7]], GOLD, 1.1);
    b.shape(put(poly([[0, -9], [7.4, -1.4], [0, 9.6], [-7.4, -1.4]], 0.6)), c, {
      inside: () => {
        b.shape(put(poly([[0, -10], [9, -1.4], [0, -1.4]])), 0xf25f5c, PLAIN);
        b.shape(put(poly([[0, -1.4], [-9, -1.4], [0, 11]])), 0xffd24d, PLAIN);
        b.line(put(line([0, -9], [0, 9.6])), { w: 1.1, taper: 0 });
        b.line(put(line([-7.4, -1.4], [7.4, -1.4])), { w: 1.1, taper: 0 });
      },
    });
  }],
  mask: [0xd072dc, (b, c) => {
    b.tubes([[line([8, -5], [9.6, 0.4]), 1.5]], GOLD, 1.1);
    for (const [x, turn, colour] of [[-3.6, -0.5, 0x5cc8bc], [3.6, 0.5, 0x5cc8bc], [0, 0, GOLD]] as const) b.shape(move(leaf, x, -11, turn, 1), colour, { ink: 1.3 });
    b.shape(both([0, -11.4], [4.4, -12.6], [10.4, -13], [10, -7], [6.2, -3], [2.4, -4.2], [0, -6.6]), c);
    for (const side of [-1, 1]) b.shape(ellipse(side * 4.8, -8.2, 2.6, 1.7, side * -0.25), 0x54324f, { ink: 1, inkColour: 0xffe39a, flat: true });
  }],
  picnic_basket: [0xc98a48, (b, c) => {
    b.tubes([[curve([-7, -9.6], [-5.6, -16.4], [0, -18.6], [5.6, -16.4], [7, -9.6]), 2]], shade(c, -0.1), 1.3);
    b.shape(rect(-10, -9.6, 20, 9.8, 2), c, { inside: () => { for (const [x, y] of [[-8, -3], [6, -3], [8.6, -6]] as const) b.line(curve([x - 1.4, y], [x, y + 1], [x + 1.4, y]), { w: 1.3, colour: shade(c, -0.45), taper: 0 }); } });
    b.shape(poly([[-6.4, -9.4], [6.4, -9.4], [0, -1]], 0.8), 0xffffff, {
      ink: 1.3,
      inside: () => { for (const [x, y] of [[-3.8, -8], [0, -8], [3.8, -8], [-1.9, -6], [1.9, -6], [0, -3.8]] as const) b.shape(rect(x - 1, y - 1, 2, 2), RED, PLAIN); },
    });
    b.shape(rect(-11, -12.2, 22, 3.8, 1.6), shade(c, 0.3));
  }],
  hotpot: [0xd4574a, (b, c) => {
    b.tubes([[curve([-8, -8.6], [-11.4, -8.4], [-10.6, -5.2], [-8, -5.4]), 1.5], [curve([8, -8.6], [11.4, -8.4], [10.6, -5.2], [8, -5.4]), 1.5]], c, 1.2);
    b.shape(blob([-9, -10], [9, -10], [8.6, -4], [5, 0.2], [-5, 0.2], [-8.6, -4]), c);
    b.shape(ellipse(0, -10, 9.2, 3.4), 0xf5b14a);
    b.dab(-4, -10.2, 1.9, CREAM, 1.2);
    b.dab(0.6, -9, 1.8, 0x6fcb52, 1);
    b.dab(4.4, -10.6, 1.8, 0xe8604a, 1.1);
    steam(b, 0, -14.6, 3.4);
  }],
  strong_coffee: [0x6b4030, (b, c) => {
    mug(b, -1.4, 0, 14, 0xffcb3d, c);
    b.shape(poly([[-0.4, -11], [-4.4, -5.8], [-1.8, -5.8], [-2.8, -1.8], [1.6, -7.2], [-1, -7.2]], 0.3), DARK, PLAIN);
    steam(b, -1.4, -17, 2.6);
  }],
  window_box: [0xc07848, (b, c) => {
    for (const [x, turn] of [[-8, -0.6], [-4, 0.3], [0, -0.2], [4, 0.2], [8, 0.6]] as const) b.shape(move(leaf, x, -6, turn, 0.8), 0x5cb84c, { ink: 1.2 });
    flower(b, -6.6, -13, 4.2, PINK);
    flower(b, 0.2, -15.4, 4.4, 0xffffff);
    flower(b, 6.8, -12.8, 4.2, VIOLET);
    b.shape(poly([[-11, -7.6], [11, -7.6], [9.6, 0.2], [-9.6, 0.2]], 1.2), c, { inside: () => b.line(line([-12, -3.4], [12, -3.4]), { w: 1.2, taper: 0 }) });
  }],
  sled: [0xe2763a, (b, c) => {
    b.tubes([[line([-6, -6.6], [-6, -1.4]), 1.6], [line([3.4, -6.6], [3.4, -1.4]), 1.6]], WOOD, 1.2);
    b.tubes([[curve([-10.6, -1], [-2, -1], [5.4, -1.2], [9.8, -4], [10.4, -9], [7.6, -11.4]), 2]], STEEL, 1.3);
    b.shape(rect(-11, -10.4, 18.6, 4.2, 1.6), c, { inside: () => { for (const x of [-6, -1, 4]) b.line(line([x, -11], [x, -5]), { w: 1.1, taper: 0 }); } });
    b.line(curve([8, -11], [5, -15.4], [-1.4, -15], [-4.6, -11]), { w: 1.4 });
  }],
  night_light: [0xffe27a, (b, c) => {
    b.shape(poly([[-6.4, -3], [6.4, -3], [5, 0.6], [-5, 0.6]], 1.2), WOOD);
    b.shape(move(crescent(9), 0.6, -11.6, -0.35), c);
    b.line(curve([-6, -11.6], [-4.8, -10.4], [-3.4, -11.4]), { w: 1.3 });
    b.dab(-5.6, -8.4, 1.4, 0xff9d8a, 0.9);
    b.shape(move(star(3.4), 6, -12.4, 0.2), 0xffffff, { ink: 1.1, flat: true });
  }],
  compass: [BRASS, (b, c) => {
    b.tubes([[ellipse(0, -19.2, 2, 1.8), 1.2]], c, 1.1);
    b.shape(ellipse(0, -8.8, 9.2), c);
    b.shape(ellipse(0, -8.8, 6.6), CREAM, { ink: 1.2 });
    b.shape(poly([[4.6, -13.6], [1.8, -7.4], [-1.8, -10.2]], 0.3), RED, { ink: 1, flat: true });
    b.shape(poly([[-4.6, -4], [1.8, -7.4], [-1.8, -10.2]], 0.3), BLUE, { ink: 1, flat: true });
    b.dab(0, -8.8, 1.1, DARK);
  }],
  snow_globe: [0xb4e4fb, (b, c) => {
    b.shape(ellipse(0, -11.4, 9), c, {
      inside: () => {
        b.shape(ellipse(0, -3, 11, 5.6), 0xffffff, PLAIN);
        b.shape(poly([[-3.8, -6.6], [0, -15.4], [3.8, -6.6]], 0.8), 0x4fa860, { ink: 1.2 });
        for (const [x, y] of [[-5.6, -13], [5.4, -12], [-2.6, -17], [3.6, -16.6], [6.2, -8.4], [-6, -9]] as const) b.dab(x, y, 0.9, 0xffffff);
      },
    });
    b.dab(-4.6, -15.6, 1.7, 0xffffff, 1.1);
    b.shape(poly([[-7.6, -4], [7.6, -4], [8.8, 0.6], [-8.8, 0.6]], 1.2), 0xc4574e);
  }],
  telescope: [0x7a68c8, (b, c) => {
    b.tubes([[line([0, -8], [-5, 0]), 1.5], [line([0, -8], [5.6, 0]), 1.5], [line([0, -8], [0.4, 0.4]), 1.5]], WOOD, 1.1);
    const put = (o: Outline) => move(o, 0, -11, -0.52);
    b.shape(put(rect(-12, -2, 5, 4, 0.8)), GOLD, { ink: 1.3 });
    b.shape(put(rect(-7.6, -2.8, 9, 5.6, 0.8)), c, { ink: 1.4 });
    b.shape(put(rect(0.6, -3.8, 10, 7.6, 1)), shade(c, 0.2), { ink: 1.4 });
    b.shape(put(ellipse(10.8, 0, 1.8, 4.2)), 0xb9ecff, { ink: 1.3, flat: true });
  }],
  kaleidoscope: [0xe25a9c, (b, c) => {
    const put = (o: Outline) => move(o, 0, -10, -0.6);
    b.shape(put(rect(-13, -4.6, 5, 9.2, 1.4)), GOLD);
    b.shape(put(rect(-9.6, -5.8, 15.6, 11.6, 1.2)), c, { inside: () => b.shape(put(rect(-5, -8, 3, 16)), CREAM, PLAIN) });
    const [x, y, rx, ry] = [5, -13.4, 5.6, 6.6];
    const ray = (i: number, far: number): Pt => [x + rx * far * Math.cos((i * Math.PI) / 6 + 0.3), y + ry * far * Math.sin((i * Math.PI) / 6 + 0.3)];
    b.shape(ellipse(x, y, rx, ry, -0.3), 0xffffff, {
      inside: () => { for (let k = 0; k < 6; k++) { b.shape(poly([[x, y], ray(k * 2, 1.4), ray(k * 2 + 1, 1.4)]), [0xf25f5c, 0xffd24d, 0x5cb4f0][k % 3]!, PLAIN); b.dab(...ray(k * 2 + 1.5, 0.6), 1, [0x6fcb52, 0xc58af0][k % 2]!); } },
    });
  }],
  star_map: [0x4753ad, (b, c) => {
    const fold = (x: number, up: number, tone: number) => b.shape(poly([[x, -15.4 - up], [x + 7.4, -15.4 + up], [x + 7.4, -0.6 + up], [x, -0.6 - up]], 0.4), tone, { ink: 1.4 });
    fold(-11, -0.9, c);
    fold(-3.6, 0.9, shade(c, -0.2));
    fold(3.8, -0.9, c);
    const stars: Pt[] = [[-7.6, -11.6], [-1.6, -8], [3.2, -11], [7.8, -6]];
    b.line(line(...stars), { w: 1, colour: 0xb9c4ff, taper: 0 });
    for (const [i, [x, y]] of stars.entries()) b.shape(move(star(i % 2 ? 2.6 : 2, 5, 0.46), x, y), 0xffe27a, PLAIN);
    b.dab(-6.6, -4, 0.8, 0xffffff);
    b.dab(1.4, -3.8, 0.7, 0xffffff);
  }],
  glitter_ball: [0xc6bfee, (b, c) => {
    b.line(line([0, -22], [0, -17]), { w: 1.6, taper: 0 });
    b.shape(ellipse(0, -8.6, 9), c, {
      inside: () => {
        for (const [x, y, colour] of [[-3.4, -11.6, 0xff9db8], [3, -8.4, 0x9be0f7], [-3.4, -5.4, 0xffe27a], [3, -14, 0xffffff], [6.6, -5.4, 0xff9db8]] as const) b.shape(rect(x - 2, y - 1.6, 4, 3.2), colour, PLAIN);
        for (const y of [-12.6, -8.6, -4.6]) b.line(curve([-10, y - 0.8], [0, y + 0.8], [10, y - 0.8]), { w: 1, taper: 0 });
        for (const x of [-4.4, 0, 4.4]) b.line(curve([x * 0.5, -18], [x * 1.25, -8.6], [x * 0.5, 1]), { w: 1, taper: 0 });
      },
    });
    b.shape(rect(-2.2, -19, 4.4, 2.6, 0.8), GOLD, { ink: 1.2 });
    b.shape(move(star(3.6, 4, 0.34), 8, -16), 0xffffff, { ink: 1.1, flat: true });
  }],
  fireworks: [0xe94c62, (b, c) => {
    b.shape(move(star(5.4, 8, 0.5), -7, -3.4), 0xffd24d, { ink: 1.3 });
    const put = (o: Outline) => move(o, -2.4, -1, 0.44);
    b.tubes([[put(line([0, -5], [0, 1.4])), 1.6]], WOOD, 1.1);
    b.shape(put(rect(-3.6, -15.6, 7.2, 11, 0.8)), c, { inside: () => { for (const y of [-13, -8]) b.shape(put(poly([[-5, y + 2.6], [5, y - 0.6], [5, y + 1.6], [-5, y + 4.8]])), CREAM, PLAIN); } });
    b.shape(put(poly([[-5.2, -15], [0, -21.6], [5.2, -15]], 0.8)), BLUE);
  }],

  // ---------- depth 4 ----------
  almanac: [0x3fa37e, (b, c) => {
    b.shape(rect(-6.6, -16.4, 15.6, 17, 1), 0xfff3d2);
    for (const x of [7, 8]) b.line(line([x, -14.8], [x, -1]), { w: 0.8, colour: 0xc9b392, taper: 0 });
    b.shape(rect(-8.8, -18, 15, 17.4, 1.6), c, { inside: () => b.shape(rect(-10, -19, 3.6, 20), shade(c, -0.3), PLAIN) });
    b.shape(ellipse(0.2, -10, 3.9), 0xffd24d, { ink: 1.2, flat: true });
    b.shape(move(crescent(3.9), 0.2, -10), CREAM, { ink: 1.2, flat: true });
    b.shape(poly([[2, -1.4], [4.6, -1.4], [4.6, 2], [3.3, 1], [2, 2]], 0.2), RED, { ink: 1.1, flat: true });
  }],
  smoke_signal: [0xbab4d6, (b, c) => {
    b.shape(fluff(1.2, -18, 6, 4.4, 7, 0.16), c);
    b.shape(fluff(-1.6, -11.2, 4.4, 3.2, 6, 0.16), shade(c, 0.3));
    b.tubes([[line([-7.4, -0.8], [6.4, -3.6]), 3], [line([7.4, -0.8], [-6.4, -3.6]), 3]], WOOD, 1.3);
    b.shape(move(flame, 0, -2.6, 0, 0.62), EMBER, { ink: 1.2 });
    b.shape(move(flame, 0, -2.6, 0, 0.32), 0xffe57a, PLAIN);
  }],
  tuba: [0xf4b731, (b, c) => {
    b.tubes([[line([-3.6, -10], [-8.8, -13.6]), 1.7]], c, 1.2);
    b.shape(ellipse(-9.4, -14, 1.5, 1.8, -0.6), STEEL, { ink: 1.1, flat: true });
    b.tubes([[curve([5.4, -13], [6.4, -6], [2.4, -1.6], [-3, -2.6], [-5, -7], [-3.4, -10.6]), 3.6]], c);
    b.tubes([[ellipse(0.6, -7.4, 2.6, 2.8), 1.6]], shade(c, 0.2), 1.1);
    b.shape(poly([[3, -12], [-0.4, -19.4], [11.4, -19.4], [8, -12]], 1), c);
    b.shape(ellipse(5.5, -19.4, 6, 2.4), 0xa8622a, { ink: 1.3 });
  }],
  top_hat: [0x5a4f82, (b, c) => {
    b.shape(ellipse(0, -2.6, 11, 3.6), c);
    b.shape(poly([[-7.6, -17.4], [7.6, -17.4], [6.4, -3], [0, -1.6], [-6.4, -3]], 1), c, { inside: () => b.shape(poly([[-9, -7.6], [0, -6.2], [9, -7.6], [9, -3.2], [0, -1.8], [-9, -3.2]]), RED, { ink: 1.1, flat: true }) });
    b.shape(ellipse(0, -17.4, 7.6, 2.5), shade(c, 0.24));
  }],
  quilt: [0xf08bb0, (b, c) => {
    const patches = [c, 0xffd24d, BLUE, 0x6fcb52, CREAM, 0xf25f5c, 0xffb27a, VIOLET, c];
    b.shape(poly([[-10.6, -16], [10.6, -16], [11, -2], [7, 0.8], [3.4, -1], [0, 1], [-3.4, -1], [-7, 0.8], [-11, -2]], 1.8), c, {
      inside: () => {
        patches.forEach((colour, i) => b.shape(rect(-11.4 + (i % 3) * 7.6, -17 + Math.floor(i / 3) * 6.4, 7.6, 6.4), colour, PLAIN));
        for (const x of [-3.8, 3.8]) b.line(line([x, -17], [x, 1]), { w: 1, taper: 0 });
        for (const y of [-10.6, -4.2]) b.line(line([-12, y], [12, y]), { w: 1, taper: 0 });
      },
    });
    b.shape(move(heart, 0, -5, 0, 0.5), RED, PLAIN);
  }],
  curtain: [0xd43f63, (b, c) => {
    for (const side of [-1, 1]) {
      const put = (o: Outline) => move(o, 0, 0, 0, side, 1);
      b.shape(put(blob([1, -18.4], [10.4, -18.4], [10.4, -9], [10, 0], [5.4, 0.2], [6.2, -6.6], [2.6, -12.4])), c, { inside: () => { for (const x of [4.6, 7.8]) b.line(put(curve([x, -18], [x + 1, -9], [x + 1.4, 0])), { w: 1.1, colour: shade(c, -0.5), taper: 0 }); } });
      b.shape(put(rect(5.4, -8, 5.6, 2.8, 1)), GOLD, { ink: 1.2 });
    }
    b.shape(rect(-10.6, -20.4, 21.2, 3, 1.2), GOLD);
    for (const x of [-11, 11]) b.shape(ellipse(x, -18.9, 1.8), GOLD, { ink: 1.2, flat: true });
  }],
  snack_wheel: [0xff9f43, (b, c) => {
    b.tubes([[line([0, -10], [-6.4, 0]), 2.2], [line([0, -10], [6.4, 0]), 2.2]], WOOD, 1.3);
    const ray = (i: number): Pt => [12 * Math.cos((i * Math.PI) / 4 + 0.2), -11 + 12 * Math.sin((i * Math.PI) / 4 + 0.2)];
    b.shape(ellipse(0, -11, 9), c, {
      inside: () => { for (let k = 0; k < 8; k++) b.shape(poly([[0, -11], ray(k), ray(k + 1)]), [0xf25f5c, CREAM, 0x5cc8bc, 0xffd24d][k % 4]!, { ink: 0.9, flat: true }); },
    });
    b.shape(ellipse(0, -11, 2.4), GOLD, { ink: 1.2 });
    b.shape(poly([[-2.6, -22], [2.6, -22], [0, -17.4]], 0.5), RED, { ink: 1.2, flat: true });
  }],
  pressed_flowers: [0xcf7fd0, (b, c) => {
    b.shape(ellipse(0, -9.4, 9, 10), WOOD);
    b.shape(ellipse(0, -9.4, 6.2, 7.2), CREAM, { ink: 1.2, flat: true });
    b.line(curve([0.2, -9], [0.6, -5.6], [0, -3.4]), { w: 1.6, colour: 0x4f9a3c, taper: 0 });
    for (const side of [-1, 1]) b.shape(move(leaf, 0.2, -3.6, side * 0.95, 0.42), GREEN, { ink: 0.9, flat: true });
    flower(b, 0, -11.4, 4, c);
  }],
  snowball_fight: [0x74b6f2, (b, c) => {
    b.shape(fluff(7.2, -17, 4.8, 4.8, 8, 0.08), SNOW);
    for (const [x0, y0, x1, y1] of [[-2.4, -16.8, 0.4, -17.4], [5.4, -9, 6.2, -10.8]] as const) b.line(line([x0, y0], [x1, y1]), { w: 1.4 });
    mitten(b, -7, -1, 0.6, 1, RED);
    b.shape(fluff(7.4, -3, 4, 3.4, 7, 0.1), SNOW, { ink: 1.3 });
    b.dab(6, -4, 1, c);
  }],
  breakfast_in_bed: [0xffd98a, (b, c) => {
    b.shape(poly([[-10.6, -18.4], [0, -16.6], [10.6, -18.4], [9.4, -5], [-9.4, -5]], 2.2), 0x9ccbf6);
    for (const [x, y] of [[-3, -13.8], [2.6, -14.8]] as const) b.shape(move(star(1.8), x, y), 0xffffff, PLAIN);
    b.tubes([[line([-8.8, -4], [-8.8, 0]), 1.6], [line([8.8, -4], [8.8, 0]), 1.6]], WOOD, 1.2);
    b.shape(rect(-11.4, -5.4, 22.8, 3.6, 1.4), c);
    mug(b, -6, -5, 6.4, 0xf25f5c);
    plate(b, 4.4, -4.6);
  }],
  sleigh: [0xdc3c50, (b, c) => {
    b.tubes([[line([-5.6, -5], [-5.6, -1.4]), 1.5], [line([3.6, -5], [3.6, -1.4]), 1.5]], GOLD, 1.1);
    b.tubes([[curve([-10.8, -1], [-2, -1], [6, -1.2], [10.4, -3.6], [11, -7.4], [8.8, -8.6]), 1.8]], GOLD, 1.2);
    b.shape(blob([-7, -13.4], [-1, -13.6], [0, -9], [-6, -8.4]), 0x4fa860);
    b.shape(poly([[-11, -17], [-7.4, -17], [-6.4, -9.6], [2.4, -8.8], [6.4, -14], [9.8, -13.6], [8.4, -5.8], [4.8, -3.6], [-7, -3.6], [-9.6, -6.4]], 2.2), c, { inside: () => b.line(curve([-9.6, -14], [-7.8, -7], [0, -6], [6, -7], [8.4, -12]), { w: 1.4, colour: GOLD, taper: 0 }) });
  }],
  music_box: [0x9470d8, (b, c) => {
    b.shape(poly([[-9.4, -8], [9.4, -8], [7.6, -17.4], [-7.6, -17.4]], 1), shade(c, -0.16), { inside: () => b.shape(poly([[-6.4, -9], [6.4, -9], [5.2, -15.4], [-5.2, -15.4]], 0.6), 0xcfeafa, PLAIN) });
    b.tubes([[line([9.4, -4.4], [12, -4.4], [12, -7.2]), 1.2]], GOLD, 1);
    b.tubes([[line([0, -8], [0, -11]), 1.3]], GOLD, 1);
    hogFace(b, 0, -13, 3.4);
    b.shape(rect(-9.6, -9, 19.2, 9.4, 1.4), c, { inside: () => b.shape(rect(-11, -9.4, 22, 3), GOLD, { ink: 1, flat: true }) });
    b.shape(move(heart, 0, -0.6, 0, 0.5), PINK, PLAIN);
    note(b, 7.8, -15, 0xffffff, 0.86);
  }],
  weather_vane: [0xd8743c, (b, c) => {
    b.tubes([[line([0, 0], [0, -9]), 1.6]], STEEL, 1.2);
    b.shape(poly([[-5, -1.6], [5, -1.6], [6.4, 0.8], [-6.4, 0.8]], 0.8), 0x8f8aa8, { ink: 1.3 });
    b.tubes([[line([-9, -6.6], [8, -6.6]), 1.5]], GOLD, 1.2);
    b.shape(poly([[7, -10], [12, -6.6], [7, -3.2]], 0.5), GOLD, { ink: 1.3 });
    b.shape(poly([[-11.6, -9.6], [-8, -9.6], [-6.6, -6.6], [-8, -3.6], [-11.6, -3.6], [-10, -6.6]], 0.4), GOLD, { ink: 1.3 });
    hogFace(b, 0, -14.6, 6.6, { fur: c });
  }],
  barometer: [0xb8703e, (b, c) => {
    b.shape(both([0, -21.6], [3.6, -20.2], [3.4, -14.6], [8.4, -10.4], [8.8, -5], [5, 0], [0, 1]), c);
    b.shape(ellipse(0, -7, 5.8), CREAM, { ink: 1.3 });
    for (const a of [-2.6, -1.9, -1.2, -0.5]) b.line(line([4 * Math.cos(a), -7 + 4 * Math.sin(a)], [5 * Math.cos(a), -7 + 5 * Math.sin(a)]), { w: 1, taper: 0 });
    b.line(line([-1.2, -6.2], [3, -9.6]), { w: 1.6, colour: RED, taper: 0 });
    b.dab(0, -7, 1.2, DARK);
    b.shape(rect(-1.2, -19.2, 2.4, 4.8, 1.1), 0xff8478, { ink: 1, flat: true });
  }],
  chandelier: [0xf7c331, (b, c) => {
    b.line(line([0, -22.4], [0, -15]), { w: 1.6, taper: 0 });
    b.tubes([[curve([0, -7], [-6, -6], [-9, -10.4]), 1.7], [curve([0, -7], [6, -6], [9, -10.4]), 1.7], [line([0, -15.6], [0, -6]), 2.2]], c, 1.2);
    for (const x of [-9, 9]) {
      b.shape(rect(x - 1.5, -15.2, 3, 4.4, 0.6), CREAM, { ink: 1.1, flat: true });
      b.shape(move(flame, x, -15.4, 0, 0.36), EMBER, { ink: 1, flat: true });
      b.shape(ellipse(x, -10.4, 2.7, 1.3), c, { ink: 1.1 });
    }
    const drop = blob([0, 0], [1.9, 3.4], [0, 5.6], [-1.9, 3.4]);
    for (const [x, y] of [[-5.6, -6.4], [0, -5], [5.6, -6.4]] as const) b.shape(move(drop, x, y), ICE, { ink: 1.1 });
  }],
  orrery: [0x5f68c0, (b, c) => {
    b.tubes([[line([0, -9], [0, -1.4]), 1.7]], BRASS, 1.2);
    b.shape(poly([[-5.4, -2], [5.4, -2], [6.6, 0.8], [-6.6, 0.8]], 0.9), BRASS, { ink: 1.3 });
    b.shape(ellipse(0, -12.6, 11.4, 7.6, -0.2), c, {
      inside: () => { for (const k of [0.62, 0.9]) b.line(ellipse(0, -12.6, 11.4 * k, 7.6 * k, -0.2), { w: 0.9, colour: 0xc9d0ff, taper: 0 }); },
    });
    b.shape(ellipse(0, -12.6, 4), 0xffc93c, { ink: 1.2, inside: () => b.dab(-1.2, -14, 1.4, 0xfff0b0) });
    b.shape(ellipse(-9.2, -9.2, 2.5), 0x7fd0ff, { ink: 1.2 });
    b.shape(ellipse(8.6, -17, 2.3), 0xff7a6c, { ink: 1.2 });
    b.shape(ellipse(4.8, -7.6, 1.8), 0x9be06a, { ink: 1.1 });
  }],
  shadow_lantern: [0x7159b8, (b, c) => {
    b.tubes([[ellipse(0, -19.6, 2.2, 2.2), 1.2]], c, 1.1);
    b.shape(rect(-8, -14.8, 16, 13.4, 1.8), c);
    b.shape(rect(-5.8, -12.8, 11.6, 10, 1.6), 0xffe58a, { ink: 1.2, flat: true });
    for (const x of [-2.6, 2.6]) b.dab(x, -9.4, 1.5, 0x4d3a86);
    b.shape(both([0, -10.4], [3, -9.4], [3.6, -6.4], [5.4, -2.4], [0, -2.4]), 0x4d3a86, PLAIN);
    b.shape(poly([[-10, -14], [-4, -18.8], [4, -18.8], [10, -14]], 1.2), shade(c, 0.28), { ink: 1.4 });
    b.shape(rect(-9.2, -2.8, 18.4, 3.6, 1.4), shade(c, 0.28), { ink: 1.4 });
  }],
};
