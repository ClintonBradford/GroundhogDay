/** Goods of depths 5 to 11 of the tree, in its order. */
import { mix, shade, type Brush } from '../brush.ts';
import { arc, blob, both, curve, ellipse, fluff, line, move, poly, rect, type Outline, type Pt } from '../shapes.ts';
import { BARK, BLUE, CREAM, crescent, flake, flame, flower, type Goods, GOLD, GREEN, hogFace, ICE, leaf, NIGHT, note, PINK, PLAIN, RED, SNOW, star, STEEL, VIOLET, WOOD } from './kit.ts';
import { mug, plate } from './middle.ts';

const DARK = 0x4a2f45;
/** The colours of a May Day: one for each of eight burrows. */
const RIBBONS = [0xf0523f, 0xff9d2e, 0xffd23d, 0x6fcb52, 0x45bfae, 0x4f9ee8, 0x9a6be2, 0xff8fc0];

/** A clock's face, with hands at `long` and `short`, in turns clockwise from the top. */
function dial(b: Brush, x: number, y: number, r: number, long: number, short: number) {
  b.shape(ellipse(x, y, r), CREAM, { ink: 1.2, flat: true });
  const hand = (turn: number, far: number) => b.line(line([x, y], [x + r * far * Math.sin(turn * Math.PI * 2), y - r * far * Math.cos(turn * Math.PI * 2)]), { w: 1.4, taper: 0 });
  hand(long, 0.74);
  hand(short, 0.48);
  b.dab(x, y, 0.9, DARK);
}

/** The letter z, for sleep. */
const zed = (b: Brush, x: number, y: number, size: number) => b.tubes([[line([x, y - size], [x + size, y - size], [x, y], [x + size, y]), 1.2]], 0xffffff, 1);

/** Lashes of a groundhog with its eyes shut, its face as drawn by `hogFace`. */
function closedEyes(b: Brush, x: number, y: number, r: number) {
  for (const side of [-1, 1]) b.line(curve([x + side * r * 0.66, y - r * 0.16], [x + side * r * 0.44, y], [x + side * r * 0.22, y - r * 0.16]), { w: 1.2 });
}

/** A band across the eyes of a groundhog's face. */
function domino(b: Brush, x: number, y: number, r: number, colour: number) {
  const at = (dx: number, dy: number): Pt => [x + dx * r, y + dy * r];
  b.shape(blob(at(-0.96, -0.5), at(0, -0.34), at(0.96, -0.5), at(0.84, 0.08), at(0.36, 0.14), at(0, -0.04), at(-0.36, 0.14), at(-0.84, 0.08)), colour, { ink: 1.1, flat: true });
  for (const side of [-1, 1]) b.dab(...at(side * 0.46, -0.16), r * 0.16, 0xffffff, r * 0.13);
  for (const side of [-1, 1]) b.dab(...at(side * 0.46, -0.16), r * 0.09, DARK, r * 0.12);
}

/** Bursting out from (x, y): a line and a spark for each colour. */
function burst(b: Brush, x: number, y: number, near: number, far: number, sparks: readonly number[], turn = 0) {
  sparks.forEach((colour, i) => {
    const a = turn + (i / sparks.length) * Math.PI * 2;
    const at = (r: number): Pt => [x + r * Math.cos(a), y + r * Math.sin(a)];
    b.tubes([[line(at(near), at(far - 2)), 1.5]], colour, 1);
    const [sx, sy] = at(far);
    b.shape(ellipse(sx, sy, 1.6), colour, { ink: 1, flat: true });
  });
}

export const late: Goods = {
  // ---------- depth 5 ----------
  snug_bed: [0xf5839f, (b, c) => {
    b.shape(rect(-11.6, -15.4, 4, 15.8, 1.4), WOOD);
    b.shape(rect(-9, -8.4, 18, 6.4, 1.4), CREAM);
    b.shape(blob([-8.4, -9.6], [-5.6, -13], [-1, -11.6], [-0.8, -8], [-5, -7]), 0xffffff, { ink: 1.3 });
    b.shape(poly([[-2.4, -10.6], [4, -12], [9.6, -9.6], [9.6, -1.6], [-2.4, -1.6]], 1.8), c, { inside: () => { for (const [x, y] of [[0.6, -8], [4, -5], [7.4, -8], [0.6, -2.6], [7.4, -2.8]] as const) b.dab(x, y, 1.1, CREAM); } });
    b.shape(rect(8.2, -11.4, 3.4, 11.8, 1.3), WOOD);
  }],
  fire_alarm: [0xe8483f, (b, c) => {
    b.tubes([[line([7, -11], [9.6, -16]), 1.4]], STEEL, 1.1);
    b.shape({ pts: arc(0, -11.6, 7, 7.6, Math.PI, Math.PI * 2).pts, closed: true }, GOLD, { gloss: true });
    b.shape(ellipse(9.8, -16.6, 1.9), 0x4b4368, { ink: 1, flat: true });
    for (const [x0, y0, x1, y1] of [[-8.4, -16.4, -10.8, -17.8], [-5.4, -20, -7, -22.2]] as const) b.line(line([x0, y0], [x1, y1]), { w: 1.5 });
    b.shape(rect(-9, -12.4, 18, 12.6, 2.2), c);
    b.shape(ellipse(0, -6.2, 4.8), CREAM, { ink: 1.2, flat: true });
    b.shape(move(flame, -0.2, -2.8, 0, 0.6), 0xff8f2e, PLAIN);
  }],
  backdrop: [0x74c4f0, (b, c) => {
    for (const x of [-7.4, 7.4]) b.tubes([[line([x, -4], [x, 0.2]), 1.8]], WOOD, 1.2);
    b.shape(rect(-11, -18.6, 22, 15.4, 1), c, {
      flat: true,
      inside: () => {
        b.shape(ellipse(5, -14, 2.8), 0xffd83d, { ink: 1.1, flat: true });
        b.shape(ellipse(-6, -2.6, 9.6, 7), 0x8fd85a, { ink: 1.2, flat: true });
        b.shape(ellipse(7, -1.6, 8.6, 5.4), 0x5cb84c, { ink: 1.2, flat: true });
        b.shape(fluff(-4.6, -14.6, 3.6, 1.9, 5, 0.2), 0xffffff, { ink: 1 });
      },
    });
  }],
  ice_skates: [0x7fc2f6, (b, c) => {
    const skate = (x: number, y: number, colour: number) => {
      b.tubes([[line([x - 3.6, y - 4], [x - 3.6, y - 1]), 1.3], [line([x + 4.6, y - 4], [x + 4.6, y - 1]), 1.3], [curve([x - 6.4, y - 0.8], [x + 5, y - 0.8], [x + 8.4, y - 2.6]), 1.5]], STEEL, 1.1);
      b.shape(blob([x - 5.6, y - 15.6], [x - 0.4, y - 15.6], [x + 0.4, y - 10.4], [x + 5, y - 8.8], [x + 7.6, y - 5.6], [x + 6.6, y - 3.6], [x - 5.6, y - 3.6], [x - 6.2, y - 9]), colour);
      b.shape(rect(x - 6.8, y - 17.4, 7.6, 3.6, 1.6), 0xffffff, { ink: 1.3 });
    };
    skate(2.8, -3, shade(c, -0.2));
    skate(-3, 0.4, c);
    for (const [x, y] of [[-3.4, -10.6], [-1.6, -8.6]] as const) b.line(line([x - 1.6, y + 0.8], [x + 1.4, y - 0.8]), { w: 1.3, colour: 0xffffff, taper: 0 });
  }],
  cuckoo_clock: [0xa9653c, (b, c) => {
    for (const [x, y] of [[-3.4, 0.6], [3.4, -0.8]] as const) {
      b.line(line([x, -4], [x, y - 1]), { w: 1, taper: 0 });
      b.shape(ellipse(x, y, 1.5, 1.9), 0x7a5230, { ink: 1.1, flat: true });
    }
    b.shape(poly([[-8, -11], [0, -18.6], [8, -11], [8, -3], [-8, -3]], 1), c);
    b.shape(poly([[-11, -10.8], [0, -21.8], [11, -10.8], [8.8, -8.6], [0, -17], [-8.8, -8.6]], 0.8), 0x4fa860);
    b.shape(ellipse(1.4, -13.6, 2.2, 1.9), 0xffd23d, { ink: 1.1, flat: true });
    b.shape(poly([[3, -14.2], [5.8, -13.2], [3, -12.4]], 0.2), 0xff8f2e, { ink: 1, flat: true });
    b.dab(2, -14, 0.6, DARK);
    dial(b, 0, -7, 3.6, 0, 0.3);
  }],
  rain_gauge: [0x62bdec, (b, c) => {
    b.shape(rect(-7, -1.8, 14, 2.6, 1), WOOD, { ink: 1.3 });
    b.shape(rect(-3.8, -13.6, 7.6, 13, 2), 0xe9f7fd, {
      inside: () => {
        b.shape(rect(-5, -6.6, 10, 8), c, PLAIN);
        for (const y of [-10, -7.4, -4.8]) b.line(line([0.6, y], [4, y]), { w: 1.1, taper: 0 });
      },
    });
    for (const [x, y] of [[-7.4, -11], [7.6, -9.4], [8.4, -14]] as const) b.shape(move(blob([0, -2.6], [1.4, 0], [0, 1.6], [-1.4, 0]), x, y + 1), c, { ink: 1, flat: true });
    b.shape(fluff(0, -17.4, 9.4, 4.6, 7, 0.18), 0xd5d3ea);
  }],
  spotlight: [0x6a6296, (b, c) => {
    b.shape(poly([[-0.4, -13], [4.4, -17], [12.4, -2.6], [-6, 0.6]], 1), 0xfff3b0, { ink: 1.2, flat: true });
    b.shape(ellipse(3.2, -1, 9.4, 2.4, -0.17), 0xfffbe2, { ink: 1.2, flat: true });
    b.tubes([[line([-6.4, -21.4], [-6.4, -16]), 1.8]], STEEL, 1.2);
    const put = (o: Outline) => move(o, -4.4, -15.6, 0.62);
    b.shape(put(rect(-5.4, -4.4, 8, 8.8, 2.2)), c);
    b.shape(put(rect(1.8, -5.6, 3.6, 11.2, 1)), shade(c, 0.3), { ink: 1.4 });
  }],
  terrarium: [0x63c08a, (b, c) => {
    b.shape(blob([-3.6, -16], [3.6, -16], [4.4, -13.6], [9, -8.6], [7.6, -1.4], [0, 0.6], [-7.6, -1.4], [-9, -8.6], [-4.4, -13.6]), 0xd4f1f2, {
      inside: () => {
        b.shape(ellipse(0, 0, 10, 4.4), BARK, { ink: 1.1, flat: true });
        for (const [x, turn, size] of [[-3.6, -0.5, 0.82], [-1.4, 0.1, 1], [1.2, 0.7, 0.72]] as const) b.shape(move(leaf, x, -3.4, turn, size), turn > 0.5 ? 0x8fd85a : c, { ink: 1.1 });
        b.shape(rect(3.6, -5.6, 1.9, 3, 0.4), CREAM, { ink: 0.9, flat: true });
        b.shape(blob([1.8, -5.4], [4.6, -8.6], [7.2, -5.4], [4.6, -4.8]), RED, { ink: 1.1, flat: true });
      },
    });
    b.dab(-5.4, -9.6, 1.2, 0xffffff, 2);
    b.shape(rect(-4.6, -19.6, 9.2, 4.6, 1.3), WOOD);
  }],
  rocking_horse: [0xe9a35c, (b, c) => {
    b.tubes([[curve([-10.6, -4], [-6, -0.6], [0, 0.2], [6, -0.6], [10.6, -4]), 2]], RED, 1.3);
    b.tubes([[line([-4.6, -6], [-6, -1.4]), 2.4], [line([4.4, -6], [6, -1.4]), 2.4]], c, 1.3);
    b.tubes([[curve([-6.6, -10], [-10, -9.4], [-10.4, -5.8]), 2.2]], 0x8a4b2d, 1.2);
    b.shape(blob([-7.4, -8], [-5.4, -11.8], [0.6, -11], [3.4, -16], [7, -19.4], [11, -15.6], [10.4, -13], [7.4, -13.2], [6.6, -7.6], [4, -4.4], [-5, -4.4]), c);
    b.line(curve([6, -19.6], [2.6, -16.6], [1.4, -11.4]), { w: 3, colour: 0x8a4b2d });
    b.dab(7.4, -16, 0.9, DARK, 1.2);
    b.shape(blob([-4.4, -12], [-0.6, -11], [0.4, -7.6], [-4, -7.2]), BLUE, { ink: 1.3 });
  }],
  glad_rags: [0xe05fc0, (b, c) => {
    b.tubes([[curve([0, -16.4], [0.2, -18.4], [2.4, -19.4], [0.6, -21.2], [-1.2, -20]), 1.1]], STEEL, 1);
    b.shape(both([0, -15.4], [3, -16.8], [6.4, -14.6], [4, -9.4], [9.6, -1], [4.8, 0.4], [0, 0.8]), c);
    b.shape(blob([-4.6, -10.4], [0, -9.2], [4.6, -10.4], [4.6, -7.6], [0, -6.6], [-4.6, -7.6]), GOLD, { ink: 1.2 });
    for (const [x, y, r] of [[-4.2, -3.4, 2], [1.4, -3.4, 1.7], [5.6, -2.4, 1.5], [-0.6, -12.6, 1.5]] as const) b.shape(move(star(r, 4, 0.36), x, y), 0xffffff, PLAIN);
  }],
  lullaby: [0xffe07a, (b, c) => {
    b.shape(move(crescent(9), -1.6, -9, -0.3), c);
    b.line(curve([-8.6, -8.8], [-7.2, -7.4], [-5.6, -8.6]), { w: 1.3 });
    b.dab(-7.6, -5.4, 1.5, 0xff9d8a, 0.9);
    b.shape(blob([-7.4, -14.4], [-3, -19.6], [4, -20], [8.6, -15.8], [2.6, -16.4], [-1.6, -14.6], [-6, -12.4]), BLUE, { ink: 1.4 });
    b.shape(ellipse(8.6, -15, 1.8), 0xffffff, { ink: 1.1, flat: true });
    note(b, 5.6, -3, 0xffffff, 0.96);
  }],

  // ---------- depth 6 ----------
  four_poster: [0xc96ba4, (b, c) => {
    b.shape(rect(-9, -8.4, 18, 7.4, 1.2), CREAM);
    b.shape(blob([-7, -9], [-4.6, -12], [0, -11], [0, -7.8], [-5, -7]), 0xffffff, { ink: 1.2 });
    b.shape(poly([[-1.8, -10], [9, -9], [9, -1.4], [-1.8, -1.4]], 1.2), c);
    for (const x of [-10.2, 10.2]) b.shape(rect(x - 1.5, -19, 3, 19.4, 0.9), WOOD, { ink: 1.3 });
    b.shape(poly([[-12, -21.4], [12, -21.4], [12, -16.6], [9, -14.4], [6, -16.6], [3, -14.4], [0, -16.6], [-3, -14.4], [-6, -16.6], [-9, -14.4], [-12, -16.6]], 0.8), shade(c, 0.2));
  }],
  alarm_clock: [0xf25f45, (b, c) => {
    b.tubes([[line([-4, -3], [-6.4, 0.2]), 1.8], [line([4, -3], [6.4, 0.2]), 1.8]], STEEL, 1.2);
    b.tubes([[line([0, -15], [0, -20]), 1.4]], STEEL, 1.1);
    for (const side of [-1, 1]) b.shape(move({ pts: arc(0, 0, 4.4, 4, Math.PI, Math.PI * 2).pts, closed: true }, side * 5.2, -15.4, side * 0.62), GOLD, { ink: 1.4 });
    b.shape(ellipse(0, -8.6, 8.4), c);
    dial(b, 0, -8.6, 5.7, 0, 0.5);
  }],
  music_stand: [0x7f88b8, (b, c) => {
    b.tubes([[line([0, -9], [0, -2.6]), 1.8], [line([0, -2.8], [-6, 0.2]), 1.6], [line([0, -2.8], [6, 0.2]), 1.6]], c, 1.2);
    b.shape(poly([[-10.4, -18.6], [10.4, -18.6], [9.4, -7], [-9.4, -7]], 1), c);
    for (const side of [-1, 1]) {
      const page = move(poly([[0.2, -19.4], [7.6, -20], [7.6, -9.6], [0.2, -9]], 0.4), 0, 0, 0, side, 1);
      b.shape(page, 0xfffaf0, { ink: 1.2, flat: true });
      for (const y of [-16.4, -12.4]) b.line(line([side * 1.6, y], [side * 6.4, y - 0.3]), { w: 0.8, colour: 0xb9aec6, taper: 0 });
    }
    for (const [x, y] of [[-5.4, -12.4], [-2.4, -13.6], [2.6, -13], [5.6, -14.4]] as const) {
      b.dab(x, y, 1.1, DARK, 0.9);
      b.line(line([x + 0.8, y - 0.4], [x + 0.8, y - 3.8]), { w: 0.8, taper: 0 });
    }
  }],
  cloud_atlas: [0x5fa8e8, (b, c) => {
    b.shape(poly([[-11.4, -7.4], [0, -5], [11.4, -7.4], [11.4, -0.8], [0, 1.4], [-11.4, -0.8]], 0.8), c);
    for (const side of [-1, 1]) b.shape(move(blob([0, -4.4], [3.6, -7], [10, -8.2], [10, -2.6], [4, -2], [0, -0.2]), 0, 0, 0, side, 1), 0xfffaf0, { ink: 1.3 });
    for (const [x, y] of [[-6.8, -5.4], [6.8, -5.4]] as const) b.line(curve([x - 2, y + 0.4], [x, y - 0.4], [x + 2, y]), { w: 1, colour: 0xb9aec6, taper: 0 });
    b.shape(fluff(0.4, -14.6, 9, 5.4, 7, 0.2, 0.3), 0xf4faff);
    for (const x of [-2, 2.8]) b.dab(x, -14.4, 0.9, DARK, 1.2);
  }],
  ice_swan: [0xb4e6fb, (b, c) => {
    b.shape(ellipse(-0.6, -0.8, 11, 2.7), 0x7fc6f2);
    b.tubes([[curve([4.4, -5], [8, -8.6], [4.6, -12.6], [4.8, -17], [8.4, -17.6]), 3.4]], c);
    b.shape(poly([[8.6, -19.4], [12.4, -16.8], [8.8, -15.8]], 0.5), 0xffa62e, { ink: 1.2, flat: true });
    b.shape(blob([-11, -10.4], [-6, -9.4], [0, -9.8], [6.4, -7], [6.6, -2.8], [1, -0.8], [-6.6, -1.8]), c);
    b.shape(blob([-9.6, -12.4], [-4, -13], [2.4, -8], [0.4, -4.2], [-4.6, -5.6]), shade(c, 0.5), { ink: 1.3 });
    b.dab(7.4, -18, 0.8, DARK, 1);
  }],
  rude_awakening: [0xffcf33, (b, c) => {
    b.shape(move(star(12.4, 11, 0.68), 0, -10.6), c);
    b.shape(ellipse(-2.6, -9, 5.8), RED);
    dial(b, -2.6, -9, 3.9, 0, 0.3);
    b.tubes([[line([1.6, -13], [3.4, -12], [3.4, -14.8], [5.4, -14]), 1.1]], STEEL, 1);
    b.shape(fluff(7.2, -16.6, 4.2, 4.2, 8, 0.08), SNOW, { ink: 1.4 });
  }],
  spare_shadow: [0x6d5cae, (b, c) => {
    const parts = [ellipse(-4.8, -19, 2.7), ellipse(4.8, -19, 2.7), blob([-6, 0.2], [-7.6, -3], [-1, -4], [-0.6, -0.6]), blob([6, 0.2], [7.6, -3], [1, -4], [0.6, -0.6]), both([0, -9.6], [5.4, -8.6], [7.6, -4.4], [5, -1.6], [0, -1]), ellipse(0, -14, 7, 6)];
    for (const p of parts) b.shape(p, c);
    for (const p of parts) b.shape(p, c, PLAIN);
    b.line(arc(0, -14, 5.4, 4.6, Math.PI * 1.05, Math.PI * 1.5), { w: 1.3, colour: shade(c, 0.45) });
    for (const x of [-2.8, 2.8]) b.dab(x, -14, 1.2, 0xe6defc, 1.6);
  }],
  puppet_show: [0xf0523f, (b, c) => {
    b.shape(rect(-9.4, -17, 18.8, 11, 0.6), 0x57407c, { flat: true });
    for (const x of [-2, 2]) b.line(line([x, -17], [x, -13]), { w: 0.9, colour: CREAM, taper: 0 });
    hogFace(b, 0, -9.6, 4.6);
    b.shape(rect(-10, -7.4, 20, 7.8, 0.8), CREAM, { inside: () => { for (const x of [-9, -3.4, 2.2, 7.8]) b.shape(rect(x - 1.4, -9, 2.8, 12), c, PLAIN); } });
    b.shape(poly([[-11, -20.6], [11, -20.6], [11, -16.6], [7.4, -14.6], [3.7, -16.6], [0, -14.6], [-3.7, -16.6], [-7.4, -14.6], [-11, -16.6]], 0.8), c);
    b.shape(move(star(2.6), 0, -18.4), 0xffd83d, PLAIN);
  }],
  dance_troupe: [0xff7fb0, (b, c) => {
    const dancer = (x: number, y: number, fur: number, colour: number) => {
      hogFace(b, x, y, 5.6, { fur, eyes: false });
      domino(b, x, y, 5.6, colour);
    };
    dancer(0, -14.6, 0xd18c5a, 0xffc93c);
    dancer(-5.8, -6.2, 0xf4a750, c);
    dancer(5.8, -6.2, 0xfcc06a, 0x45bfae);
    b.shape(ellipse(0, -1, 2.1, 2), GOLD, { ink: 1.2 });
    b.line(line([0, -0.6], [0, 0.6]), { w: 1, taper: 0 });
  }],
  blue_ribbon: [0x3f86e0, (b, c) => {
    b.shape(poly([[-6.6, -8], [-1, -8], [-2.8, 1], [-5.2, -1.2], [-8.4, 0]], 0.5), shade(c, -0.14));
    b.shape(poly([[6.6, -8], [1, -8], [2.8, 1], [5.2, -1.2], [8.4, 0]], 0.5), shade(c, -0.14));
    b.shape(fluff(0, -12.6, 9, 9, 12, 0.14), c);
    b.shape(ellipse(0, -12.6, 5.4), CREAM, { ink: 1.3 });
    b.shape(move(star(4.2), 0, -12.4), GOLD, PLAIN);
  }],
  snow_day: [0x4fb0ea, (b, c) => {
    b.shape(fluff(0, -19, 3.4, 3.2, 7, 0.18), 0xffffff, { ink: 1.3 });
    b.shape(blob([-9, -5], [-8, -12], [-3.6, -16.4], [3.6, -16.4], [8, -12], [9, -5], [0, -3.6]), c);
    flake(b, 0, -10.4, 3.4);
    b.shape(rect(-10.4, -6, 20.8, 6.2, 2.6), CREAM, { inside: () => { for (const x of [-6.6, -2.2, 2.2, 6.6]) b.line(line([x, -5], [x, -1]), { w: 1.2, colour: 0xcbb8a8 }); } });
  }],

  // ---------- depth 7 ----------
  hibernation_kit: [0x6277cf, (b, c) => {
    b.tubes([[curve([-3.4, -13], [-3, -16], [3, -16], [3.4, -13]), 1.7]], BARK, 1.2);
    b.shape(rect(-10.8, -13.4, 21.6, 13.8, 2.4), c, { inside: () => { for (const x of [-7.6, 7.6]) b.shape(rect(x - 1.5, -15, 3, 18), 0xb5653f, { ink: 1.1, flat: true }); } });
    b.shape(move(crescent(4), 0.6, -6.4, -0.3), 0xffe27a, { ink: 1.2, flat: true });
    zed(b, 6, -16.4, 2.8);
    zed(b, 9.4, -19.6, 2.2);
  }],
  marching_band: [0xd9384f, (b, c) => {
    b.shape(poly([[-8, -13.4], [8, -13.4], [7, -3], [0, -1.6], [-7, -3]], 1), c);
    b.shape(ellipse(0, -13.4, 8, 2.4), shade(c, 0.24));
    b.shape(blob([0, -12.4], [-3.6, -15.6], [-3.4, -20], [0.4, -22.4], [4, -20], [3.4, -15.4]), 0x5cb4f0, { inside: () => b.line(line([0.2, -13], [0.4, -21]), { w: 1.2, colour: 0xd4edff }) });
    b.line(curve([-7.6, -11], [0, -6], [7.6, -11]), { w: 1.6, colour: GOLD, taper: 0 });
    b.shape(move(star(3.4), 0, -6.4), GOLD, { ink: 1.1, flat: true });
    b.shape(blob([-8.6, -3.4], [0, -2], [8.6, -3.4], [6, 0.6], [0, 1.4], [-6, 0.6]), 0x4b4368);
  }],
  weather_balloon: [0xff8f5c, (b, c) => {
    for (const x of [-3.4, 3.4]) b.line(line([x, -7.6], [x * 0.7, -3]), { w: 1.1, taper: 0 });
    b.shape(blob([0, -22.4], [6.4, -20], [8.4, -14.6], [5, -8.6], [0, -6.6], [-5, -8.6], [-8.4, -14.6], [-6.4, -20]), c, {
      inside: () => { b.shape(ellipse(0, -14.4, 4.4, 9), CREAM, PLAIN); b.shape(ellipse(0, -14.4, 1.5, 9), c, PLAIN); },
    });
    b.shape(rect(-3.6, -4.2, 7.2, 5, 1), 0xf4f0e4);
    b.shape(ellipse(0, -1.8, 1.5), RED, { ink: 1, flat: true });
  }],
  snow_blower: [0xf0693c, (b, c) => {
    b.shape(fluff(8.2, -18.6, 4.2, 3.2, 7, 0.18), SNOW, { ink: 1.4 });
    b.tubes([[curve([-1.4, -9], [-1.4, -16], [3.4, -18]), 3.4]], STEEL);
    b.tubes([[line([6, -8], [11.4, -12.4]), 1.7]], 0x4b4368, 1.2);
    b.shape(poly([[-5.6, -11.4], [6, -11.4], [8, -3], [-5.6, -3]], 1.6), c);
    b.shape(poly([[-11.6, -10], [-4.4, -8.8], [-4.4, -0.4], [-11.6, 0.4]], 1), shade(c, -0.12));
    b.line(line([-10, -7], [-6, -3], [-10, -1.4]), { w: 1.5, colour: CREAM, taper: 0 });
    b.shape(ellipse(3.8, -2.6, 3.8, 3.6), 0x4b4368);
    b.dab(3.8, -2.6, 1.5, STEEL);
  }],
  perpetual_calendar: [0xf25f5c, (b, c) => {
    b.shape(move(rect(-8.6, -16, 17.2, 16, 1.4), 1.4, 0, 0.09), 0xe3dcf0);
    b.shape(rect(-9.4, -17.4, 18.8, 17.6, 1.6), CREAM, { inside: () => b.shape(rect(-11, -19, 22, 6), c, { ink: 1.2, flat: true }) });
    for (const x of [-4.6, 4.6]) b.shape(rect(x - 1.1, -20, 2.2, 5, 1), STEEL, { ink: 1.1, flat: true });
    b.line(curve([-3.4, -8.6], [-1, -11], [2.8, -10.2], [2.8, -7], [-0.6, -4.2], [-3.6, -2.2]), { w: 2.4, taper: 0 });
    b.line(line([-3.6, -2.2], [3.6, -2.2]), { w: 2.4, taper: 0 });
  }],
  winter_dancers: [0x86aef5, (b, c) => {
    hogFace(b, 0, -7.4, 8.2, { fur: 0xe8c7a2, eyes: false });
    domino(b, 0, -7.4, 8.2, c);
    b.shape(poly([[-7, -11.8], [-8.4, -18.4], [-4, -16], [0, -22], [4, -16], [8.4, -18.4], [7, -11.8], [0, -12.8]], 0.9), ICE);
    flake(b, 0, -16, 2.3, 0xffffff, 1.2);
  }],
  spring_dancers: [0xff8fb8, (b, c) => {
    hogFace(b, 0, -7.6, 8.4, { fur: 0xf4a750, eyes: false });
    domino(b, 0, -7.6, 8.4, c);
    for (const [x, y, turn] of [[-8, -12.8, -1.3], [8, -12.8, 1.3], [-3.4, -15.4, -0.6], [3.4, -15.4, 0.6]] as const) b.shape(move(leaf, x, y, turn, 0.5), GREEN, { ink: 1.1 });
    flower(b, -5.6, -15, 3.8, 0xffffff);
    flower(b, 5.6, -15, 3.8, 0xffd23d, 0xff8f2e);
    flower(b, 0, -17, 4.2, c);
  }],
  opening_night: [0xf7c331, (b, c) => {
    const put = (o: Outline) => move(o, 0, -9.6, -0.28);
    const notch = (x: number, from: number) => arc(x, 0, 2.2, 2.2, from, from - Math.PI).pts;
    b.shape(put({ pts: [[-11, -6.4], [11, -6.4], ...notch(11, -Math.PI / 2), [11, 6.4], [-11, 6.4], ...notch(-11, Math.PI / 2)], closed: true }), c);
    b.shape(put(rect(-6.6, -4.4, 13.2, 8.8, 0.8)), shade(c, 0.5), { ink: 1.1, flat: true });
    b.shape(put(star(4)), RED, PLAIN);
  }],

  // ---------- depth 8 ----------
  perfect_nap: [0xb39ee8, (b, c) => {
    b.shape(fluff(0, -3.6, 12, 5.2, 9, 0.2, 0.2), 0xf4faff);
    hogFace(b, -0.6, -9.4, 6.2, { eyes: false });
    closedEyes(b, -0.6, -9.4, 6.2);
    b.shape(blob([-6.4, -12.4], [-3, -17.4], [3.6, -18.4], [9, -14.6], [10, -10.8], [6, -13], [0, -13.6]), c, { ink: 1.4 });
    b.shape(ellipse(9.8, -10, 1.8), 0xffffff, { ink: 1.1, flat: true });
    b.shape(fluff(2.4, -2.4, 8, 3.2, 7, 0.22), 0xffffff, { ink: 0 });
    zed(b, 6.4, -19, 2.8);
  }],
  storm_glass: [0x4fb9b2, (b, c) => {
    b.shape(rect(-7.4, -2.6, 14.8, 3.4, 1.2), WOOD);
    b.shape(blob([0, -21.8], [2.4, -17.4], [7.8, -10.4], [6.8, -4], [0, -1.8], [-6.8, -4], [-7.8, -10.4], [-2.4, -17.4]), 0xd4f1f2, {
      inside: () => b.shape(blob([-10, -7.4], [-3, -6.2], [3, -7.8], [10, -6.4], [9, 2], [-9, 2]), c, PLAIN),
    });
    b.shape(fluff(0, -11.4, 5.4, 3, 6, 0.2), 0x7a719f, { ink: 1.2 });
    b.shape(poly([[0.8, -9.6], [-2.4, -5.8], [-0.4, -5.8], [-1.4, -2.8], [2.6, -6.8], [0.6, -6.8], [2.2, -9.6]], 0.2), 0xffd83d, { ink: 1, flat: true });
  }],
  blizzard: [0x7fb4f0, (b, c) => {
    b.shape(fluff(0, -13.6, 9.4, 7, 9, 0.2), SNOW);
    b.line(curve([-5.4, -15.4], [-1.6, -17.2], [1.6, -15.6], [5.6, -17]), { w: 1.6, colour: c });
    b.line(curve([-5.4, -11.8], [-1.6, -13.6], [1.6, -12], [6, -13.2]), { w: 1.6, colour: c });
    b.shape(poly([[-9, -9.4], [-13, -12.6], [-11, -14], [-6.6, -10]], 0.6), 0xe8bd84, { ink: 1.3 });
    b.shape(poly([[9, -9.4], [13, -12.6], [11, -14], [6.6, -10]], 0.6), 0xe8bd84, { ink: 1.3 });
    b.shape(rect(-9.4, -9.8, 18.8, 10.2, 1), 0xd9a263);
    b.shape(poly([[0, -8], [3.8, -4.6], [1.4, -4.6], [1.4, -1.4], [-1.4, -1.4], [-1.4, -4.6], [-3.8, -4.6]], 0.3), 0x7a4d3a, PLAIN);
    flake(b, 8.4, -19, 2.6, 0xffffff, 1.3);
    flake(b, -8.8, -18, 2.6, 0xffffff, 1.3);
  }],
  deja_vu: [0xf2a86a, (b, c) => {
    // The same breakfast twice, the first one fading.
    const faded = (colour: number) => mix(colour, 0xe2dbf6, 0.72);
    b.shape(rect(-12, -12.6, 18, 2.8, 1.2), faded(c), { inkColour: 0x9c8fb8, ink: 1.3 });
    b.shape(rect(-10, -19, 5, 6.2, 1), faded(RED), { inkColour: 0x9c8fb8, ink: 1.3 });
    for (const y of [-14.2, -16.6]) b.shape(ellipse(1, y, 4.2, 1.8), faded(0xeeb05a), { inkColour: 0x9c8fb8, ink: 1.2 });
    b.shape(rect(-7, -2.4, 19, 3, 1.3), c);
    mug(b, -2.8, -2, 6.6, RED);
    plate(b, 6, -1.6);
  }],
  grand_finale: [0xff5f8f, (b, c) => {
    burst(b, 0, -10.6, 4, 10.6, [c, 0xffd23d, 0x45bfae, 0xff9d2e, 0x9a6be2, 0x6fcb52, 0xff8fc0, 0x4f9ee8], 0.39);
    b.shape(move(star(7.4, 8, 0.56), 0, -10.6), c);
    b.shape(move(star(4, 5, 0.5), 0, -10.4), 0xffe57a, PLAIN);
  }],

  // ---------- depth 9 ----------
  official_forecast: [0xf0d8a2, (b, c) => {
    b.shape(rect(-7.6, -17.4, 15.2, 15.4, 0.6), c);
    b.shape(ellipse(2.2, -13.4, 2.8), 0xffc93c, { ink: 1.1, flat: true });
    b.shape(fluff(-1.2, -11.2, 4.2, 2.4, 5, 0.2), 0xffffff, { ink: 1.1 });
    b.line(line([-4.8, -6], [0.4, -6]), { w: 1.2, colour: 0x9a7b62, taper: 0 });
    b.shape(rect(-9.8, -20.2, 19.6, 4, 1.9), shade(c, 0.2));
    b.shape(rect(-9.8, -3.4, 19.6, 4, 1.9), shade(c, 0.2));
    for (const s of [-1, 1]) b.shape(poly([[4.6 + s, -5], [4.6 + s * 3, -5.4], [4.6 + s * 2.8, 1.8], [4.6 + s * 0.8, 0.4]], 0.3), RED, { ink: 1, flat: true });
    b.shape(ellipse(4.6, -6.2, 3), RED, { ink: 1.3 });
  }],
  six_more_weeks: [0x9cbcf2, (b, c) => {
    b.shape(blob([-11, -1.4], [-8, -6], [0, -7.6], [8, -6], [11, -1.4], [0, 1.2]), SNOW);
    b.shape(blob([3, -5.4], [7, -5.6], [12.4, -2.4], [10.6, 0.6], [5.6, -1.4]), 0x7d74b8, { ink: 1.2, flat: true });
    b.shape(ellipse(-1.4, -5, 6.8, 2.8), 0x57407c, { ink: 1.3, flat: true });
    hogFace(b, -1.4, -9.6, 6);
    b.shape(blob([-8.8, -5.2], [-1.4, -3.4], [6, -5.2], [6.4, -1.6], [-1.4, 0], [-9, -1.6]), c, PLAIN);
    b.shape(blob([-9.4, -4.4], [-1.4, -2.4], [6.4, -4.2], [6, -0.8], [-1.4, 0.8], [-8.8, -0.8]), SNOW, { ink: 1.2 });
    flake(b, 8.4, -15, 3, 0xffffff, 1.4);
    flake(b, -9.4, -18, 2.4, 0xffffff, 1.2);
  }],
  time_loop: [0x8b66dc, (b, c) => {
    b.tubes([[arc(0, -10, 8.8, 8.8, -1.1, Math.PI * 1.36), 3]], c);
    b.shape(move(poly([[-1.4, -4.6], [6.4, 0], [-1.4, 4.6]], 0.6), 3.4, -18.2, 0.42), c, { ink: 1.5 });
    dial(b, 0, -10, 5.2, 0, 0.67);
  }],

  // ---------- depth 10 ----------
  grand_proclamation: [0xf4b731, (b, c) => {
    b.shape(poly([[-7, -13], [4, -13], [4, -2], [1.2, -4], [-1.5, -1], [-4.2, -4], [-7, -2]], 0.5), RED);
    b.shape(ellipse(-1.5, -8.6, 2.6), GOLD, { ink: 1.1, flat: true });
    b.shape(poly([[-11.6, -15.6], [4, -16.4], [4, -13], [-11.6, -13.4]], 0.6), c, { ink: 1.4 });
    b.shape(poly([[3, -17], [11, -21], [11, -8.6], [3, -12.4]], 0.8), c);
    b.shape(ellipse(11, -14.8, 1.9, 6.2), shade(c, 0.4), { ink: 1.3 });
    b.shape(rect(-12.6, -17, 2.4, 5, 0.9), shade(c, 0.2), { ink: 1.2 });
  }],
  northern_lights: [0x45d6a4, (b, c) => {
    const dome: Outline = { pts: [...arc(0, -10.6, 11, 11, Math.PI, Math.PI * 2).pts, [11, 0.4], [-11, 0.4]], closed: true };
    b.shape(dome, NIGHT, {
      flat: true,
      inside: () => {
        b.shape(blob([-13, -8], [-7, -17], [-1, -12], [5, -18], [13, -12], [13, -7], [5, -11.4], [-1, -6], [-7, -10.6], [-12, -3]), c, PLAIN);
        b.shape(blob([-12, -5], [-7, -12.4], [-1, -8], [5, -13.4], [13, -8.6], [13, -6.4], [5, -10.4], [-1, -5], [-7, -9], [-11, -2]), 0xf58fd6, PLAIN);
        for (const [x, y] of [[-6, -18], [1, -18.6], [8, -15.6], [-9, -13]] as const) b.dab(x, y, 0.8, 0xffffff);
        b.shape(blob([-13, -3.6], [-6, -5.4], [0, -2.6], [6, -4.8], [13, -2.8], [13, 3], [-13, 3]), 0xf4faff, { ink: 1.2, flat: true });
      },
    });
  }],

  // ---------- depth 11 ----------
  early_spring: [0xffc52e, (b, c) => {
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (k * Math.PI) / 6;
      b.tubes([[line([8.6 * Math.cos(a), -8.4 + 8.6 * Math.sin(a)], [11.2 * Math.cos(a), -8.4 + 12 * Math.sin(a)]), 1.8]], c, 1.1);
    }
    b.shape(ellipse(0, -8.4, 7), c, { inside: () => b.dab(-2, -11, 2, 0xfff0b0, 1.4) });
    b.shape(blob([-11.6, -1], [-6, -6.4], [0, -7.6], [6, -6.4], [11.6, -1], [0, 1]), 0x7fce48);
    b.tubes([[line([0.4, -4], [0.4, -8]), 1.4]], 0x4f9a3c, 1.1);
    flower(b, 0.4, -9, 4.4, 0xc58af0);
    b.shape(blob([-9.6, -0.6], [-7, -2.8], [-3.6, -1.6], [-5, 0.2]), SNOW, { ink: 1 });
  }],
  may_day: [0xff8fc0, (b) => {
    b.shape(ellipse(0, -2.4, 11.4, 3.6), 0x8fd85a);
    const hang = (x: number, y: number, colour: number) => b.tubes([[curve([x * 0.16, -17], [x * 0.7, -13.4], [x, -8.4], [x * 0.98, y]), 1.9]], colour, 0.9);
    for (const [i, x] of [-7, -2.6, 2.6, 7].entries()) hang(x, -5, RIBBONS[i * 2 + 1]!);
    b.shape(rect(-1.5, -18, 3, 16.4, 0.8), CREAM, { ink: 1.2, flat: true, inside: () => { for (const y of [-14, -9.4, -4.8]) b.line(line([-2, y + 1], [2, y - 1]), { w: 1.4, colour: RED, taper: 0 }); } });
    for (const [i, x] of [-10.2, -4.8, 4.8, 10.2].entries()) hang(x, -1.4, RIBBONS[i * 2]!);
    b.tubes([[ellipse(0, -17.4, 5.4, 1.9), 2]], GREEN, 1.2);
    for (const [x, y, colour] of [[-5, -17.2, PINK], [-1.8, -15.6, 0xffffff], [2, -15.6, 0xffd23d], [5.2, -17.2, VIOLET]] as const) b.shape(ellipse(x, y, 1.5), colour, { ink: 1, flat: true });
    b.shape(move(star(3.2), 0, -20.6), GOLD, { ink: 1.1, flat: true });
  }],
};
