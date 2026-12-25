/** Where carts come from: a little engine shed with its mouth on the side the rails run out of. */
import { ownerColour } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { shade, type Brush } from './brush.ts';
import { arrowSign, BRICK, CREAM, GLASS, LAMPLIGHT } from './buildings.ts';
import type { Rig } from './carts.ts';
import { drawSleeper, looks } from './hogs.ts';
import { curve, ellipse, hull, line, poly, type Pt } from './shapes.ts';
import { turned } from './solids.ts';

const IRON = 0x6f6788;
const STEEL = 0xcdd3e6;

/** `home` picks who sleeps there, and so drives the cart. */
export function stationSprite(rig: Rig, player: number, rot: number, home: number, night: boolean): Sprite {
  return {
    name: `station ${rig} ${player} ${rot} ${night ? home % looks.length : ''}`,
    box: [-36, -54, 36, 17],
    draw: (b) => station(b, rig, player, rot, night ? home : null),
  };
}

function station(b: Brush, rig: Rig, player: number, rot: number, sleeper: number | null) {
  const colour = ownerColour(player);
  const f = turned((rot & 3) * 2);
  const [u0, u1] = [-0.42, 0.36];
  /** The shed's outline across the rails, `k` times its size. */
  const arch = (u: number, k = 1): Pt[] => [
    f.at(u, -0.36 * k, 0),
    ...Array.from({ length: 19 }, (_, i) => { const t = Math.PI * (1 - i / 18); return f.at(u, 0.36 * k * Math.cos(t), 0.2 + 0.4 * k * Math.sin(t)); }),
    f.at(u, 0.36 * k, 0),
  ];
  /** The part of that which faces us, up to just over the ridge. */
  const slope = (u: number) => { const s = f.seen(0, 1) ? 1 : -1; return [f.at(u, 0.36 * s, 0), ...Array.from({ length: 14 }, (_, i) => { const t = i * 0.175; return f.at(u, 0.36 * s * Math.cos(t), 0.2 + 0.4 * Math.sin(t)); })]; };
  const open = f.seen(1, 0);
  const side = f.at(1, 0, 0)[0] > 0 ? 1 : -1;
  if (!open && sleeper !== null) drawSleeper(b, side * 12, -20, sleeper, player, side);

  b.shape(hull([...arch(u0), ...arch(u1)]), colour, {
    ink: 1.8,
    inside: () => { for (const u of [-0.3, -0.02, 0.26]) b.shape(poly([...slope(u), ...slope(u + 0.12).reverse()]), CREAM, { ink: 0, flat: true }); },
  });
  b.shape(poly(arch(open ? u1 : u0), 1), BRICK, {
    ink: 1.7,
    inside: () => {
      // A course of bricks round the arch.
      for (let i = 1; i < 8; i++) {
        const t = Math.PI * (i / 8);
        const u = open ? u1 : u0;
        b.line(line(f.at(u, 0.25 * Math.cos(t), 0.2 + 0.29 * Math.sin(t)), f.at(u, 0.4 * Math.cos(t), 0.2 + 0.44 * Math.sin(t))), { w: 1, colour: shade(BRICK, -0.5), taper: 0 });
      }
    },
  });
  if (open) {
    b.shape(poly(arch(u1, 0.7), 1), 0x4a2a32, {
      ink: 1.4,
      flat: true,
      inside: () => { for (const v of [-0.13, 0.13]) b.line(line(f.at(u1 + 0.02, v, 0), f.at(-0.2, v * 0.5, 0.12)), { w: 1.8, colour: 0xa79fc0 }); },
    });
    if (sleeper !== null) drawSleeper(b, ...f.at(u1 + 0.02, 0, 0.18), sleeper, player, side);
  } else {
    const [x, y] = f.at(u0, 0, 0.3);
    b.shape(ellipse(x, y, 4.8, 5.4), sleeper === null ? GLASS : LAMPLIGHT, { ink: 1.5 });
    b.line(line([x, y - 5], [x, y + 5]), { w: 1.2, taper: 0 });
  }

  // What comes out: the post of the sign is a stick, a chimney or a spring.
  const [x, y] = f.at(-0.03, 0, 0.6);
  if (rig === 'engine') {
    b.shape(poly([[x - 3, y + 2], [x - 4.4, y - 7], [x + 4.4, y - 7], [x + 3, y + 2]], 0.8), IRON, { ink: 1.5 });
    b.shape(ellipse(x, y - 7.4, 5.8, 2.6), shade(IRON, 0.25), { ink: 1.4 });
    b.tubes([[line([x, y - 7], [x, y - 15]), 2.4]], 0xd9a066, 1.3);
  } else if (rig === 'springer') b.tubes([0, 1, 2, 3, 4].map((k) => [ellipse(x, y - 0.6 - k * 3, 4.6, 2), 1.7] as const), STEEL, 1.2);
  else b.tubes([[line([x, y + 1], [x, y - 14]), 2.6]], 0xd9a066, 1.3);
  b.at(x, 0, 0, 1, () => arrowSign(b, rot, y - 18.6, colour));
  if (rig === 'tub' && open) {
    // A bell to say that a cart is coming.
    const [bx, by] = f.at(u1, 0, 0.6);
    b.shape(poly([[bx - 1.4, by - 1], [bx + 1.4, by - 1], [bx + 3, by + 5], [bx - 3, by + 5]], 1.2), 0xffd24d, { ink: 1.2 });
    b.line(curve([bx - 1, by + 6.4], [bx, by + 7], [bx + 1, by + 6.4]), { w: 1.6 });
  }
}
