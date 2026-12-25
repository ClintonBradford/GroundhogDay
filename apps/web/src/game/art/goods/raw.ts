/** What the land gives: the four common goods and the eight gems. */
import { shade } from '../brush.ts';
import { blob, curve, ellipse, line, move, poly } from '../shapes.ts';
import { crescent, crystal, type Goods, heart, LEAF, leaf, PLAIN, star } from './kit.ts';

export const raw: Goods = {
  twig: [0xa96b3c, (b, c) => {
    b.shape(move(leaf, 2.6, -11.6, 0.95, 0.95), LEAF, { ink: 1.3 });
    b.tubes([[line([-7, -2.4], [7.4, -8.4]), 4.2], [line([0, -5.6], [2.4, -12]), 3.2]], c);
    b.shape(ellipse(-7.6, -2.2, 1.7, 2.3, -0.4), 0xf6d9a6, { ink: 1.1, flat: true });
  }],
  pebble: [0xb3adc9, (b, c) => {
    b.shape(blob([-9.2, -5.4], [-6.4, -10.8], [0, -12.8], [6.6, -10.6], [9.4, -5.2], [6.2, -0.6], [0, 0.6], [-6.4, -0.8]), c, {
      gloss: true,
      inside: () => b.line(curve([1.6, -15], [5, -8], [3, 3]), { w: 3.6, colour: 0xf7f3fd, taper: 0 }),
    });
  }],
  dew: [0x57bdf0, (b, c) => {
    b.shape(blob([0, -19], [2.8, -13.2], [7, -7.8], [6.2, -2.2], [0, 0.4], [-6.2, -2.2], [-7, -7.8], [-2.8, -13.2]), c);
    b.dab(-2.8, -7.2, 1.7, 0xffffff, 2.4);
  }],
  clover: [0x5cbb4f, (b, c) => {
    b.tubes([[curve([0.4, -8], [1.8, -3.6], [0.4, -0.4]), 1.8]], shade(c, -0.2), 1.2);
    for (const quarter of [0, 1, 2, 3]) b.shape(move(heart, 0, -10, Math.PI * (0.25 + quarter / 2), 0.98), c, { ink: 1.3 });
    b.dab(0, -10, 1.5, 0xd2f29a);
  }],

  quartz: [0xf6e0f4, (b, c) => {
    crystal(b, -4.2, -0.4, 2.8, 11, -0.45, c);
    crystal(b, 4.4, -0.4, 2.8, 10.4, 0.45, c);
    crystal(b, 0, 0, 4.2, 18, 0, c);
  }],
  mica: [0xb4c6ea, (b, c) => {
    [-2.4, -6.4, -10.4].forEach((y, i) => {
      const w = 9 - i * 1.4;
      b.shape(poly([[-w, y], [-w * 0.5, y - 3.2], [w * 0.5, y - 3.2], [w, y], [w * 0.5, y + 3], [-w * 0.5, y + 3]], 0.8), shade(c, i * 0.3), { ink: 1.4 });
    });
  }],
  moonstone: [0xc4ece6, (b, c) => {
    b.shape(ellipse(0, -8.2, 8.6), c, { inside: () => b.shape(move(crescent(6.4), 0.4, -8.2, 0.7), 0xffffff, PLAIN) });
    b.shape(move(star(2.4, 4, 0.4), 3.2, -8), 0xffffff, PLAIN);
  }],
  lapis: [0x3663d6, (b, c) => {
    b.shape(poly([[-8.8, -4.4], [-6.4, -12], [0.6, -15], [7.4, -11], [8.8, -4], [4.6, 0.2], [-5, 0.2]], 1), c, {
      inside: () => {
        b.shape(poly([[-6.4, -12.6], [0.6, -16], [7.8, -11.4], [1.4, -8.4]]), shade(c, 0.34), PLAIN);
        b.shape(poly([[1.4, -8.4], [9, -12], [10, -4], [4.6, 1], [2, 1]]), shade(c, -0.34), PLAIN);
      },
    });
    for (const [x, y, r] of [[-4.6, -5.6, 1.3], [-1.4, -3, 1], [-0.6, -11.4, 1.1], [5.4, -6.4, 1.2], [-6, -8.4, 0.8]] as const) b.dab(x, y, r, 0xffd76a);
  }],
  garnet: [0xdc2f55, (b, c) => {
    b.shape(poly([[-8, -10.4], [-4, -15.4], [4, -15.4], [8, -10.4], [0, 0.2]], 1), c, {
      inside: () => {
        b.shape(poly([[-9, -10.4], [9, -10.4], [4, -16], [-4, -16]]), shade(c, 0.42), PLAIN);
        b.shape(poly([[3, -10.4], [9, -10.4], [0, 1]]), shade(c, -0.36), PLAIN);
        b.line(line([-8, -10.4], [8, -10.4]), { w: 1.1, taper: 0 });
      },
    });
    b.dab(-3.4, -13, 1.6, 0xffffff, 1);
  }],
  jasper: [0xf28a2b, (b, c) => {
    b.shape(blob([-9.2, -6], [-6, -12], [0.6, -13.8], [6.8, -11], [9.2, -5.4], [5.8, -0.6], [0, 0.6], [-6.6, -1.2]), c, {
      gloss: true,
      inside: () => {
        b.line(curve([-10, -3.6], [-3, -7.6], [3, -5], [10, -8.4]), { w: 3, colour: 0xffe39a, taper: 0 });
        b.line(curve([-7, 0], [0, -2.6], [8, -1.4]), { w: 1.8, colour: 0xc9531a, taper: 0 });
      },
    });
  }],
  peridot: [0xa6d92f, (b, c) => {
    b.shape(poly([[-5, -16.4], [5, -16.4], [8.2, -12.6], [8.2, -3.6], [5, 0.2], [-5, 0.2], [-8.2, -3.6], [-8.2, -12.6]], 0.8), c, {
      inside: () => {
        b.shape(poly([[8.6, -12.6], [4.2, -10.6], [4.2, -5.6], [8.6, -3.6]]), shade(c, -0.34), PLAIN);
        b.shape(poly([[-5, 0.6], [-2.6, -3.4], [2.6, -3.4], [5, 0.6]]), shade(c, -0.24), PLAIN);
        b.shape(poly([[-5, -17], [-2.6, -12.8], [2.6, -12.8], [5, -17]]), shade(c, 0.5), PLAIN);
      },
    });
    b.shape(poly([[-2.8, -12.8], [2.8, -12.8], [4.4, -10.8], [4.4, -5.4], [2.8, -3.4], [-2.8, -3.4], [-4.4, -5.4], [-4.4, -10.8]], 0.5), shade(c, 0.62), { ink: 1, flat: true });
  }],
  sunstone: [0xffbf2b, (b, c) => {
    b.shape(move(star(9.6, 8, 0.8), 0, -9), c);
    b.shape(move(star(7.2, 8, 0.44), 0, -9), 0xfff0a8, PLAIN);
    b.shape(ellipse(0, -9, 2.6), 0xff9d2e, { ink: 1, flat: true });
  }],
};
