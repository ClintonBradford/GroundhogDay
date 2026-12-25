/** Goods made in one or two steps (depths 1 and 2 of the tree), in the tree's order. */
import { shade } from '../brush.ts';
import { arc, blob, curve, ellipse, fluff, line, move, poly, rect } from '../shapes.ts';
import { BARK, BRASS, COAL, CREAM, EMBER, flame, flower, gear, type Goods, GOLD, heart, ICE, leaf, note, PINK, PLAIN, RED, SNOW, star, steam, STEEL, VIOLET, WOOD } from './kit.ts';

export const early: Goods = {
  // ---------- straight from raw goods ----------
  hay: [0xf3d05c, (b, c) => {
    const straw = (x: number, y: number, dx: number, dy: number) => b.line(line([x, y], [x + dx, y + dy]), { w: 1.1, colour: shade(c, -0.4), taper: 0 });
    b.shape(poly([[-8.6, -14.4], [-6, -14], [-5, -18], [-2, -15.2], [0.4, -19], [2.4, -15.2], [5.4, -17.8], [6, -13.8], [8.8, -14.2], [3.8, -8], [7.8, 0.2], [-7.8, 0.2], [-3.8, -8]], 0.9), c, {
      inside: () => { straw(-1.8, -9, -3, -5.4); straw(0.2, -9, 0, -6.4); straw(2, -9, 3.2, -5); straw(-1.8, -5.6, -2.6, 5); straw(0.2, -5.6, 0, 4.4); straw(2, -5.6, 2.8, 5); },
    });
    b.shape(rect(-5, -10, 10, 3.8, 1.5), 0xc9743f, { ink: 1.3 });
  }],
  kindling: [0xb87a48, (b, c) => {
    const stick = (x: number, y: number) => {
      b.tubes([[line([x - 7, y + 1.8], [x + 7.6, y - 2.6]), 4.8]], c);
      b.shape(ellipse(x - 7.4, y + 2, 2, 2.5, -0.25), 0xf6d9a6, { ink: 1.1, flat: true });
    };
    stick(1.8, -7);
    stick(-1.4, -3.4);
    stick(-0.8, -10.6);
    b.tubes([[curve([-1.4, -13.4], [1.6, -9], [0.4, -1]), 2.2]], RED, 1.2);
  }],
  twine: [0xe0b56c, (b, c) => {
    b.tubes([[curve([5.6, -5], [9.8, -5.4], [10.6, -2.4], [8.4, -0.6]), 1.5]], c, 1.1);
    b.shape(ellipse(0, -2.2, 8.4, 3), WOOD);
    b.shape(rect(-6.2, -13.6, 12.4, 11.8, 1.8), c, { inside: () => { for (const y of [-11, -8.2, -5.4]) b.line(curve([-7, y - 0.4], [0, y + 1.2], [7, y - 0.4]), { w: 1.2, colour: shade(c, -0.45), taper: 0 }); } });
    b.shape(ellipse(0, -14.2, 8.4, 3), WOOD);
    b.dab(0, -14.2, 2, BARK, 0.8);
  }],
  syrup: [0xc4622a, (b, c) => {
    b.tubes([[ellipse(5.6, -12.8, 2.3, 2.6), 1.6]], c, 1.2);
    b.shape(blob([-2.6, -15.4], [2.6, -15.4], [3.4, -12.4], [8, -7.6], [7.2, -1], [0, 0.4], [-7.2, -1], [-8, -7.6], [-3.4, -12.4]), c);
    b.shape(rect(-3.4, -18.8, 6.8, 3.8, 1), CREAM, { ink: 1.3 });
    b.shape(ellipse(0, -5.8, 5, 4.4), CREAM, { ink: 1.1, flat: true });
    b.shape(poly([[0, -9.4], [1.2, -7.6], [3.2, -8.2], [2.6, -5.8], [3.6, -4.8], [0.6, -4], [0.4, -2.4], [-0.4, -2.4], [-0.6, -4], [-3.6, -4.8], [-2.6, -5.8], [-3.2, -8.2], [-1.2, -7.6]], 0.3), RED, PLAIN);
  }],
  batter: [0xffe28f, (b, c) => {
    b.shape(blob([-9.4, -10], [9.4, -10], [7.8, -3.2], [3.8, 0.2], [-3.8, 0.2], [-7.8, -3.2]), 0x6fcdbb);
    b.shape(ellipse(0, -10, 9.4, 3.5), c);
    b.shape(blob([-7, -8.8], [-2.6, -7.4], [-2.8, -3.6], [-4.4, -2.4], [-6, -3.8]), c, { ink: 1.2 });
    b.tubes([[line([1.6, -10], [6.4, -18.4]), 2.4]], WOOD, 1.2);
  }],
  icicle: [0x9bdcfa, (b, c) => {
    for (const [x, w, tip] of [[-5.6, 2.8, -4.6], [5.6, 2.6, -6.4], [0, 3.8, 0.6]] as const) {
      b.shape(poly([[x - w, -15], [x + w, -15], [x + 0.4, tip]], 1), c);
      b.line(line([x - w * 0.3, -11.6], [x - 0.2, tip - 5]), { w: 1.3, colour: 0xffffff });
    }
    b.shape(blob([-9.6, -14.6], [-6.4, -18.6], [0, -19.8], [6.4, -18.6], [9.6, -14.6], [5.6, -12.2], [2.6, -13.8], [-2.4, -12], [-6, -13.4]), SNOW);
  }],
  clay: [0xd08a6c, (b, c) => {
    b.shape(ellipse(0, -1.8, 9.8, 3.5), 0xb9b2cc);
    b.shape(blob([-7.4, -13], [7.4, -13], [6.6, -7], [5.4, -2.2], [0, -0.8], [-5.4, -2.2], [-6.6, -7]), c, {
      inside: () => { for (const y of [-7.8, -4.4]) b.line(curve([-8, y - 1], [0, y + 0.8], [8, y - 1]), { w: 1.3, colour: shade(c, -0.45), taper: 0 }); },
    });
    b.shape(ellipse(0, -13, 7.4, 2.8), shade(c, 0.3));
    b.shape(ellipse(0, -12.8, 4.4, 1.4), shade(c, -0.5), PLAIN);
  }],
  cobble: [0x9793b4, (b, c) => {
    b.shape(blob([-10.4, -4], [-8.4, -8.4], [-4, -9.4], [-0.4, -6.8], [-0.4, -1.8], [-4.4, 0.4], [-9, -0.4]), c);
    b.shape(blob([0.2, -3.4], [1.2, -7.6], [5.6, -8.8], [9.8, -6.4], [10.4, -2.4], [7, 0.4], [2.2, 0]), 0xd6cbe6);
    b.shape(blob([-5.2, -10.8], [-3, -15.2], [1.6, -16.2], [5.8, -13], [5.4, -8.6], [0.4, -6.6], [-4, -7.8]), 0xb4aecb, {
      inside: () => b.shape(blob([-7, -11.6], [-4, -18], [8, -18], [7, -11.6], [3.4, -12.6], [1.4, -10.6], [-1.6, -12.8]), 0x7cc255, { ink: 1, flat: true }),
    });
  }],
  twinkle: [0xffe37a, (b, c) => {
    b.shape(move(star(10, 4, 0.36), 0, -9.6), c);
    b.shape(move(star(5.4, 4, 0.4), 0, -9.6), 0xffffff, PLAIN);
    b.shape(move(star(3.8, 4, 0.4), 8.4, -17.4), ICE, { ink: 1.1, flat: true });
    b.shape(move(star(3.2, 4, 0.4), -8.6, -2.4), ICE, { ink: 1.1, flat: true });
  }],
  marbles: [0x4bb7e8, (b, c) => {
    const ball = (x: number, y: number, colour: number, swirl: number) =>
      b.shape(ellipse(x, y, 5.2), colour, { gloss: true, inside: () => b.line(curve([x - 5, y + 3], [x - 1, y + 0.4], [x + 1.4, y + 2], [x + 5, y - 1.6]), { w: 2, colour: swirl, taper: 0 }) });
    ball(0, -12.8, 0xf25f5c, 0xffe39a);
    ball(-5.3, -4.8, c, 0xffffff);
    ball(5.3, -4.8, 0x7dcf4a, 0xfff3b0);
  }],
  rainbow: [0xff7d9c, (b) => {
    b.shape({ pts: [...arc(0, -1.6, 11, 15, Math.PI, Math.PI * 2).pts, ...arc(0, -1.6, 3, 4.8, Math.PI * 2, Math.PI).pts], closed: true }, 0xf0523f, {
      flat: true,
      inside: () => { for (const [r, colour] of [[8, 0xffc533], [6, 0x6fcb52], [4, 0x4f9ee8]] as const) b.line(arc(0, -1.6, r, r * 1.32, Math.PI * 0.94, Math.PI * 2.06), { w: 2.5, colour, taper: 0 }); },
    });
    for (const x of [-7.2, 7.2]) b.shape(fluff(x, -1.8, 5.4, 3.6, 6, 0.2, 0.3), 0xffffff, { ink: 1.4 });
  }],

  // ---------- from those ----------
  roof_tile: [0xd9503f, (b, c) => {
    const tile = (x: number, y: number, colour: number) => b.shape(poly([[x - 4.9, y - 9], [x + 4.9, y - 9], [x + 4.9, y - 2.4], [x, y + 1.6], [x - 4.9, y - 2.4]], 2.4), colour, { ink: 1.4 });
    tile(-4.9, -1.2, c);
    tile(4.9, -1.2, shade(c, -0.14));
    tile(0, -8.2, shade(c, 0.24));
  }],
  skipping_stones: [0x86cdf2, (b, c) => {
    b.shape(ellipse(0, -2.4, 10.6, 3.6), c);
    b.line(ellipse(-0.6, -2.4, 6.6, 1.8), { w: 1.1, colour: 0xffffff, taper: 0 });
    b.shape(ellipse(-4, -6.4, 5.6, 2.9, -0.2), 0xb3adc9);
    b.shape(ellipse(4.2, -13.6, 5.4, 2.8, -0.35), 0xd8cfe4);
    for (const [x, y] of [[-8.8, -10.8], [-6, -13.6], [-2.2, -15]] as const) b.dab(x, y, 1, 0x4a2f45);
  }],
  cogwheel: [0xe5a83f, (b, c) => {
    b.shape(move(gear(10, 8), 0, -9.4), c);
    b.shape(ellipse(0, -9.4, 5), shade(c, 0.42), { ink: 1.1 });
    b.shape(ellipse(0, -9.4, 2.2), 0x7a4d3a, { ink: 1.1, flat: true });
  }],
  charcoal: [COAL, (b, c) => {
    b.shape(poly([[-5.4, -8], [-1.6, -14.6], [4.4, -13.8], [6.2, -7.6], [0, -5]], 1.4), shade(c, 0.12));
    b.shape(poly([[-10, -3.4], [-7, -8.6], [-1, -7.6], [0.8, -2], [-3, 0.4], [-8.4, 0.2]], 1.4), c);
    b.shape(poly([[0, -2.6], [2.6, -8], [8.4, -7.6], [10, -2.6], [6.4, 0.4], [1.8, 0.4]], 1.4), shade(c, -0.12));
    b.line(curve([-6.6, -5.4], [-4.6, -3.6], [-2.8, -4.4]), { w: 1.8, colour: EMBER });
    b.line(curve([3, -3.4], [5, -5], [7.4, -3.8]), { w: 1.8, colour: EMBER });
    b.line(curve([-0.8, -10.8], [1.2, -9.4], [3, -10.4]), { w: 1.8, colour: 0xffc14a });
  }],
  basket: [0xdba25c, (b, c) => {
    b.tubes([[curve([-6.6, -9], [-5.2, -16], [0, -18.8], [5.2, -16], [6.6, -9]), 2.2]], shade(c, -0.12), 1.3);
    b.shape(poly([[-8.8, -9.6], [8.8, -9.6], [6.8, 0.2], [-6.8, 0.2]], 2), c, {
      inside: () => {
        for (const [y, off] of [[-6.6, 0], [-3.2, 2.2]] as const) for (let x = -10 + off; x < 10; x += 4.4) b.line(curve([x, y], [x + 1.6, y + 1.2], [x + 3.2, y]), { w: 1.4, colour: shade(c, -0.45), taper: 0 });
      },
    });
    b.shape(rect(-9.8, -11.6, 19.6, 3.8, 1.7), shade(c, 0.28));
  }],
  yarn: [0xf27f9b, (b, c) => {
    for (const side of [-1, 1]) {
      b.tubes([[line([side * -5, -3], [side * 8, -18.4]), 1.7]], 0xf3dca8, 1.1);
      b.shape(ellipse(side * 8.4, -19, 1.7), GOLD, { ink: 1.1, flat: true });
    }
    b.tubes([[curve([5.4, -2], [8.4, 0.2], [11, -1.2], [10.4, -3.4]), 1.5]], c, 1.1);
    b.shape(ellipse(0, -7.2, 8.4, 7.6), c, {
      inside: () => { for (const [x0, y0, x1, y1] of [[-8, -9, 3, -15], [-8.4, -5, 7, -13], [-6, -1.4, 8.6, -9]] as const) b.line(curve([x0, y0], [(x0 + x1) / 2 - 1.4, (y0 + y1) / 2 - 1.6], [x1, y1]), { w: 1.3, colour: shade(c, -0.45), taper: 0 }); },
    });
  }],
  picture_frame: [0xf0b43a, (b, c) => {
    b.shape(rect(-9.4, -17.6, 18.8, 17.8, 1.6), c);
    b.shape(rect(-5.8, -14, 11.6, 10.6, 0.5), 0xd9f1fc, { ink: 1.2, flat: true, inside: () => { b.line(line([-6, -5], [2, -15]), { w: 2, colour: 0xffffff, taper: 0 }); b.line(line([-1, -3], [7, -13]), { w: 1.2, colour: 0xffffff, taper: 0 }); } });
  }],
  paper: [0xfaf1d6, (b, c) => {
    b.shape(move(rect(-6.8, -16, 13.6, 16, 0.6), 1.6, 0.2, 0.13), 0xe3dcf0);
    b.shape(poly([[-8, -17], [3, -17], [6.6, -13.2], [6.6, 0.2], [-8, 0.2]], 0.6), c);
    b.shape(poly([[2.8, -17], [2.8, -13], [6.8, -13]], 0.5), 0xd9ecfb, { ink: 1.2, flat: true });
    for (const y of [-9.6, -6.6, -3.6]) b.line(line([-5.2, y], [3.8, y]), { w: 1.2, colour: 0xa9c9e8 });
  }],
  paint: [0x5fc25a, (b, c) => {
    b.tubes([[arc(0, -11, 8.4, 7.8, Math.PI * 1.05, Math.PI * 1.95), 1.1]], STEEL, 1);
    b.shape(poly([[-8, -11.4], [8, -11.4], [8, -1.4], [0, 1], [-8, -1.4]], 1.8), STEEL);
    b.shape(ellipse(0, -11.4, 8.2, 3.1), c);
    b.shape(blob([-7, -10], [0, -8.4], [6.8, -9.8], [6, -6], [4.4, -4.6], [2.8, -6.8], [0.2, -6.4], [-0.8, -2.2], [-3.2, -2], [-4.2, -6.4], [-6.2, -7]), c, { ink: 1.2 });
  }],
  pancakes: [0xeeb05a, (b, c) => {
    for (const y of [-2.6, -6, -9.4]) b.shape(blob([-8.8, y - 0.8], [0, y - 3], [8.8, y - 0.8], [8.8, y + 1.2], [0, y + 3.2], [-8.8, y + 1.2]), c, { ink: 1.4 });
    b.shape(ellipse(0, -10.4, 7.6, 2.5), 0xffdf9c, PLAIN);
    b.shape(blob([-5.6, -11], [0, -12.6], [5.8, -11], [5.4, -7.6], [4.8, -4.8], [3, -5.2], [2.4, -8.4], [-1.8, -8.4], [-2.4, -5.8], [-4.2, -6], [-4.8, -9]), 0xb5522a, { ink: 1.2 });
    b.shape(poly([[-2.8, -12.4], [0.4, -14.6], [3.4, -12.8], [0.2, -10.8]], 0.7), 0xffef9e, { ink: 1.1, flat: true });
  }],
  dumplings: [0xfbeedb, (b, c) => {
    b.shape(poly([[-9.8, -6.6], [9.8, -6.6], [9.2, -0.8], [0, 1.4], [-9.2, -0.8]], 1.8), 0xdba25c, { inside: () => b.line(curve([-10, -3.6], [0, -1.6], [10, -3.6]), { w: 1.2, taper: 0 }) });
    b.shape(ellipse(0, -6.8, 9.8, 3.4), 0xb97c45);
    const bun = (x: number, y: number) => {
      b.shape(blob([x, y - 7], [x + 2.6, y - 4.8], [x + 4.4, y - 1.2], [x, y + 1], [x - 4.4, y - 1.2], [x - 2.6, y - 4.8]), c, { ink: 1.3 });
      for (const s of [-1, 0, 1]) b.line(line([x, y - 5.6], [x + s * 2, y - 3]), { w: 0.9, colour: 0xb79a8c });
    };
    bun(0, -8);
    bun(-4.8, -5.8);
    bun(4.8, -5.8);
    steam(b, 0, -16, 3.2);
  }],
  granola: [0xd9974a, (b, c) => {
    const put = (o: ReturnType<typeof rect>) => move(o, -1.6, 0, 0.26);
    b.shape(put(rect(-4.8, -19, 9.6, 13, 1.6)), c, { inside: () => { for (const [x, y, colour] of [[0, -16, 0xfff0c4], [4, -15, 0x8a4b2d], [1.6, -12.6, 0xfff0c4], [5.4, -11.4, 0xfff0c4], [2.4, -18, 0x8a4b2d], [6.2, -17.6, 0xfff0c4]] as const) b.dab(x, y, 1.2, colour, 0.9); } });
    b.shape(put(poly([[-5.8, -10], [-3.6, -8.4], [-1.2, -10.4], [1.2, -8.4], [3.6, -10.4], [5.8, -8.8], [5.8, 0], [-5.8, 0]], 0.6)), 0x45b9c4, { inside: () => b.shape(put(rect(-7, -5.8, 14, 3.4)), CREAM, PLAIN) });
  }],
  pot_of_tea: [0x55c2b2, (b, c) => {
    b.tubes([[curve([-6, -10.4], [-10.4, -10.8], [-10.2, -4.6], [-6, -3.6]), 2]], c, 1.3);
    b.shape(blob([5, -5.4], [8, -9.4], [9.2, -13.2], [11.8, -12.8], [11, -7], [7, -2.4]), c);
    b.shape(blob([0, -13.8], [5.8, -11.8], [8, -6.4], [5.6, -0.8], [0, 0.4], [-5.6, -0.8], [-8, -6.4], [-5.8, -11.8]), c);
    b.shape(blob([-5, -12.2], [0, -15.8], [5, -12.2], [0, -10.8]), shade(c, 0.36));
    b.shape(ellipse(0, -16.6, 1.8), CREAM, { ink: 1.1 });
    b.shape(move(heart, 0, -2.6, 0, 0.66), CREAM, PLAIN);
  }],
  snow_cone: [0xff7a5c, (b, c) => {
    b.shape(poly([[-6.8, -10], [6.8, -10], [0, 1]], 1), CREAM, { inside: () => { for (const x of [-3.4, 1.6]) b.line(line([x, -10], [x + 3.2, 0]), { w: 1.7, colour: 0x7cc6ee, taper: 0 }); } });
    b.shape(fluff(0, -13, 8.4, 6.6, 8, 0.1, 0.2), SNOW, {
      inside: () => b.shape(blob([-9, -14.6], [-6, -20.4], [6, -20.4], [9, -14.6], [6.4, -12], [3.6, -14], [1, -10.8], [-2, -13.8], [-5.2, -11.6]), c, PLAIN),
    });
  }],
  snowball: [0xdff1ff, (b, c) => {
    b.shape(ellipse(-8.4, -1.2, 2.6, 2.2), c, { ink: 1.2 });
    b.shape(ellipse(8.6, -0.8, 2, 1.7), c, { ink: 1.1 });
    b.shape(fluff(0, -8.4, 8.8, 8.6, 10, 0.05), c);
    for (const [x, y, r] of [[3, -5.4, 1.8], [-3.4, -3.8, 1.2], [4.8, -10.4, 1.1]] as const) b.dab(x, y, r, 0xa9cdee, r * 0.7);
    b.dab(-3.4, -11.6, 2.2, 0xffffff, 1.6);
  }],
  seedling: [0x86d24c, (b, c) => {
    b.shape(blob([-8.8, -1.2], [-5.6, -5], [0, -6.4], [5.6, -5], [8.8, -1.2], [0, 1]), BARK);
    b.tubes([[curve([0, -4.8], [0.5, -8], [0, -11.4]), 1.9]], 0x5aa844, 1.2);
    b.shape(move(leaf, 0, -10.8, -1, 1.02), c);
    b.shape(move(leaf, 0, -10.8, 1, 1.02), shade(c, 0.2));
  }],
  flower_pot: [0xdd7348, (b, c) => {
    b.tubes([[line([2.6, -11], [3.4, -16]), 1.4]], WOOD, 1.1);
    b.shape(move(rect(-3.8, -7.4, 7.6, 7, 1), 3.4, -14.4, 0.12), CREAM, { ink: 1.3 });
    flower(b, 3.8, -18, 2.9, PINK);
    b.shape(blob([-7, -10], [-4.4, -13], [0, -13.8], [4.4, -13], [7, -10], [0, -9]), 0x7a4f38);
    b.shape(poly([[-6.6, -9], [6.6, -9], [5.2, 0.2], [-5.2, 0.2]], 1.2), c);
    b.shape(rect(-8.2, -11, 16.4, 4.2, 1.3), shade(c, 0.2));
  }],
  bedroll: [0x6a9ce6, (b, c) => {
    b.shape(rect(-7.4, -12.4, 18, 12.6, 4), c, { inside: () => { for (const x of [1.4, 6.6]) b.shape(rect(x, -14, 2.6, 16), 0xb5653f, { ink: 1.1, flat: true }); } });
    b.shape(ellipse(-6.4, -6.1, 4.4, 6.3), 0xd3e4fb);
    b.line(curve([-6.2, -6.4], [-5, -5.4], [-6.6, -3.6], [-8.4, -6], [-6.4, -9.4], [-3.6, -6.4]), { w: 1.3 });
  }],
  ocarina: [0xa172cc, (b, c) => {
    b.shape(move(rect(-2.2, -5.4, 4.4, 8, 0.8), -5.4, -12, -0.42), shade(c, 0.34));
    b.shape(blob([-9.6, -6.2], [-7.4, -11.4], [-1, -12.6], [5, -10], [8.8, -5.4], [6.8, -1], [0, 0.4], [-7, -0.8]), c);
    for (const [x, y, r] of [[-4.4, -8.4, 1.4], [-0.4, -9, 1.3], [3.2, -7.4, 1.2], [-5, -4.2, 1.5], [-0.4, -4.4, 1.5]] as const) b.dab(x, y, r, 0x4a2f45, r * 0.85);
    note(b, 6.4, -13, 0xffcf4a, 0.92);
  }],
  torch: [EMBER, (b, c) => {
    b.tubes([[line([0, -1], [0, -9]), 3.6]], WOOD);
    b.shape(move(flame, 0, -10, 0, 1), c);
    b.shape(move(flame, 0, -10.4, 0, 0.56), 0xffe57a, PLAIN);
    b.shape(poly([[-4.6, -11.6], [4.6, -11.6], [3, -6.8], [-3, -6.8]], 0.8), 0xf1d6a6, { ink: 1.3, inside: () => b.line(line([-5, -8.4], [5, -10]), { w: 1.2, taper: 0 }) });
  }],
  lens: [0x9fe3f8, (b, c) => {
    b.shape(poly([[-5.4, -2.2], [5.4, -2.2], [4.4, 0.6], [-4.4, 0.6]], 0.9), BRASS, { ink: 1.3 });
    b.tubes([[ellipse(0, -10.6, 7.8), 2.4]], BRASS, 1.3);
    b.shape(ellipse(0, -10.6, 6.6), c, { ink: 1.1 });
    b.dab(-2.2, -13, 2, 0xffffff, 1.3);
    b.line(arc(0, -10.6, 4.4, 4.4, 0.1, 1.2), { w: 1.4, colour: 0xffffff });
  }],
  wind_chimes: [0x7fd6cd, (b, c) => {
    b.line(line([-6, -15.4], [0, -21], [6, -15.4]), { w: 1.1, taper: 0 });
    for (const [x, long, colour] of [[-6, 7.4, c], [-2, 11, 0xffd76a], [2, 9.4, PINK], [6, 6, VIOLET]] as const) {
      b.line(line([x, -13], [x, -9]), { w: 1, taper: 0 });
      b.shape(rect(x - 1.6, -11, 3.2, long, 1.3), colour, { ink: 1.2 });
    }
    b.shape(rect(-9, -16.6, 18, 3.8, 1.6), WOOD);
  }],
  fairy_lights: [0xffd24d, (b, c) => {
    b.line(curve([-10.6, -18.6], [-7.6, -13], [0, -10.6], [7.6, -13], [10.6, -18.6]), { w: 1.8, taper: 0 });
    const bulb = (x: number, y: number, turn: number, colour: number) => {
      b.shape(move(rect(-1.4, -0.6, 2.8, 2.6, 0.5), x, y, turn), 0x6a8f5a, { ink: 1.1, flat: true });
      b.shape(move(blob([0, 1.4], [2.8, 4], [2.4, 7], [0, 9], [-2.4, 7], [-2.8, 4]), x, y, turn), colour, { ink: 1.3, gloss: true });
    };
    bulb(-7.8, -13.4, 0.26, 0xf25f5c);
    bulb(-2.8, -11, 0.1, c);
    bulb(2.8, -11, -0.1, 0x6fcb52);
    bulb(7.8, -13.4, -0.26, 0x5cb4f0);
  }],
  mosaic: [0x4f8fe0, (b, c) => {
    b.shape(rect(-9.4, -18, 18.8, 18.2, 1.8), CREAM);
    const corner = (sx: number, sy: number, colour: number) => b.shape(poly(([[7.6, 7.6], [1, 7.6], [1, 5], [5, 1], [7.6, 1]] as const).map(([x, y]) => [x * sx, -8.9 + y * sy] as const), 0.5), colour, { ink: 1, flat: true });
    corner(-1, -1, 0xf25f5c);
    corner(1, -1, GOLD);
    corner(-1, 1, 0x6fcb52);
    corner(1, 1, c);
    b.shape(poly([[0, -13], [4, -8.9], [0, -4.8], [-4, -8.9]], 0.4), 0xffffff, { ink: 1, flat: true });
  }],
};

