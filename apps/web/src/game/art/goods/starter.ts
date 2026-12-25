/** What the goods of the current game are drawn like, besides the raw ones. */
import { shade } from '../brush.ts';
import { blob, curve, ellipse, line, move, poly, rect } from '../shapes.ts';
import { CREAM, EMBER, type Goods, GREEN, heart, leaf, PLAIN, steam } from './kit.ts';

export const starter: Goods = {
  mulch: [0x85573a, (b, c) => {
    b.shape(blob([-7, -10], [-5, -14.8], [0, -17], [5, -14.8], [7, -10], [0, -8]), c);
    for (const [x, y, turn] of [[-2.6, -13, 0.5], [2.4, -14, -0.5], [0.6, -11, 0.2]] as const) b.shape(move(rect(-1.8, -0.8, 3.6, 1.6, 0.5), x, y, turn), 0xc08a5c, { ink: 0.9, flat: true });
    b.shape(blob([-7.6, -10.4], [0, -9], [7.6, -10.4], [9, -4.4], [7, 0], [0, 0.6], [-7, 0], [-9, -4.4]), 0xe6c48e);
    b.shape(rect(-8.6, -12, 17.2, 3.8, 1.8), 0xf1d6a6);
    b.shape(move(leaf, 0, -0.6, 0.5, 0.62), GREEN, PLAIN);
    b.shape(move(leaf, 0, -0.6, -0.5, 0.62), GREEN, PLAIN);
  }],
  clover_tea: [0x9bd867, (b, c) => {
    b.tubes([[curve([6, -9.4], [10.4, -9.6], [10.4, -5], [6, -4]), 1.6]], CREAM, 1.2);
    b.shape(blob([-8.2, -11], [8.2, -11], [7.4, -4.4], [4, -0.2], [-4, -0.2], [-7.4, -4.4]), CREAM);
    b.shape(ellipse(0, -11, 8.2, 3), c, { ink: 1.4 });
    b.shape(move(heart, 0, -2.6, 0, 0.56), GREEN, PLAIN);
    steam(b, 0, -15);
  }],
  mortar: [0x58b4e4, (b, c) => {
    b.tubes([[line([3.4, -11], [6.4, -18]), 2]], 0xd98250, 1.2);
    b.shape(blob([-7.2, -9], [-4, -13.4], [1, -14.6], [5.4, -12.4], [7.2, -9], [0, -7]), 0xf7f2e6);
    b.shape(poly([[-8.4, -10], [8.4, -10], [6.4, 0.2], [-6.4, 0.2]], 1.6), c);
    b.dab(0, -4.8, 2.6, CREAM);
  }],
  burrow_brick: [0xe5764c, (b, c) => {
    b.shape(poly([[-10, -8.4], [0.6, -3.4], [0.6, 1.4], [-10, -3.4]], 0.8), c, { ink: 1.4, flat: true });
    b.shape(poly([[0.6, -3.4], [10, -8.2], [10, -3.2], [0.6, 1.4]], 0.8), shade(c, -0.32), { ink: 1.4, flat: true });
    b.shape(poly([[-10, -8.4], [-0.6, -13.4], [10, -8.2], [0.6, -3.4]], 0.8), shade(c, 0.28), { ink: 1.4, flat: true });
    const paw = shade(c, -0.45);
    b.dab(0, -7.4, 2.4, paw, 1.5);
    for (const [x, y] of [[-3.6, -8.4], [-1.4, -10.4], [1.6, -10.3], [3.8, -8.2]] as const) b.dab(x, y, 1.1, paw, 0.8);
  }],
  trinket: [0xf7c331, (b, c) => {
    b.tubes([[ellipse(0, -5.4, 5.4, 4.8), 2.6]], c, 1.3);
    b.shape(poly([[-5.6, -13.4], [-3, -17.2], [3, -17.2], [5.6, -13.4], [0, -7.4]], 0.7), 0xdc2f55, { ink: 1.4 });
    b.dab(-2, -14.8, 1.4, 0xffffff, 0.9);
  }],
  lantern: [0xffd457, (b, c) => {
    b.tubes([[ellipse(0, -16.4, 2.6, 2.6), 1.2]], 0xe0794a, 1.1);
    b.shape(rect(-5.8, -12, 11.6, 10, 1.8), c, { inside: () => b.dab(0, -6.8, 3.4, 0xfffbe0, 4) });
    b.shape(blob([0, -10.2], [2.2, -7], [1.4, -4], [-1.4, -4], [-2.2, -7]), EMBER, PLAIN);
    b.shape(poly([[-8, -11.4], [-3.4, -15.6], [3.4, -15.6], [8, -11.4]], 1.2), 0xe0794a, { ink: 1.4 });
    b.shape(rect(-7, -3.4, 14, 3.8, 1.4), 0xe0794a, { ink: 1.4 });
  }],
  winter_feast: [0xf0ac55, (b, c) => {
    b.shape(poly([[-9, -8], [9, -8], [6.8, 0.2], [-6.8, 0.2]], 2), 0x63bfe8);
    b.shape(blob([-10, -7.4], [-7, -12], [0, -14], [7, -12], [10, -7.4], [6.4, -5.4], [3.2, -7], [0, -5.2], [-3.2, -7], [-6.4, -5.4]), c);
    for (const side of [-1, 1]) b.shape(move(leaf, 0, -11.8, side * 1.2, 0.6), GREEN, { ink: 1.1 });
    b.shape(ellipse(0, -12.6, 2.1), 0xe8344f, { ink: 1.1 });
  }],
};
