/** Carts on rails, each with a groundhog aboard. They are built from solids, so that they can turn through a bend. */
import { ownerColour } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { shade, type Brush } from './brush.ts';
import { drawHog, looks, type HogPose } from './hogs.ts';
import { arc, at, disc, drum, ellipse, fluff, hull, line, poly, type Pt } from './shapes.ts';
import { barrel, level, sides, turned, type Box, type Frame } from './solids.ts';

/** A slow wooden tub, a fast little engine, and one on springs that can jump over oncoming traffic. */
export type Rig = 'tub' | 'engine' | 'springer';

export interface CartPose {
  rig: Rig;
  /** The station it belongs to, which settles who drives it. */
  home: number;
  player: number;
  /** Eighths of a turn clockwise, from 0 for north. */
  heading: number;
  carrying: boolean;
}

const WOOD = 0xe6b06c;
const DARK_WOOD = 0xb8733f;
const STEEL = 0xcdd3e6;
const IRON = 0x6f6788;
const GOLD = 0xffd24d;
const CREAM = 0xfff6e0;

/** Which cart comes out of a station, by the end of its id: `rail_engine`, `rail_springer`, and tubs from all others. */
export const rigOf = (station: string): Rig => (['engine', 'springer'] as const).find((rig) => station.endsWith(rig)) ?? 'tub';

/** How high the driver's feet are, in px. */
const FLOOR: Record<Rig, number> = { tub: 6, engine: 9, springer: 16 };
/** Where the seat is, in tiles ahead of the middle of the cart. */
const SEAT: Record<Rig, number> = { tub: -0.02, engine: -0.24, springer: 0 };

/** Where the driver stands, in px from the middle of the cart, so that its load can be put on its head. */
export function seat({ rig, heading }: Pick<CartPose, 'rig' | 'heading'>): Pt {
  const [x, y] = turned(heading).at(SEAT[rig], 0, 0);
  return [x, y - FLOOR[rig]];
}

/** West and south-west are south and north-east seen in a mirror, and so on: only five headings are drawn. */
const mirrored = (heading: number) => heading > 3 && heading < 7;
const nameOf = ({ rig, player, home }: CartPose, heading: number, carrying: boolean) => `cart ${rig} ${heading} ${player} ${carrying} ${home % looks.length}`;

export function cartSprite(pose: CartPose): Sprite & { flip: boolean } {
  const flip = mirrored(pose.heading);
  const heading = flip ? 6 - pose.heading : pose.heading;
  const { rig, player, carrying } = pose;
  const back = heading === 0 || heading === 7;
  const hog: HogPose = { home: pose.home, player, back, carrying, air: 0, job: rig === 'engine' ? 'driver' : rig === 'springer' ? 'jumper' : 'walker' };
  return {
    name: nameOf(pose, heading, carrying),
    // In a bend it looks much as it does on the straight.
    like: nameOf(pose, heading === 7 ? 0 : heading && 2, false),
    box: [-37, -67, 29, 17],
    flip,
    draw: (b) => {
      const f = turned(heading);
      const [x, y] = seat({ rig, heading });
      build[rig](b, f, ownerColour(player), () => b.at(x, y, 0, 1, () => drawHog(b, hog)));
    },
  };
}

// ---------- the carts ----------

/** A wheel standing beside the cart, `side` -1 for the left or 1. */
function wheel(b: Brush, f: Frame, u: number, side: number, r: number, colour: number, v = 0.215) {
  const [inner, outer] = [side * (v - 0.035), side * (v + 0.035)];
  const ring = (across: number, k = 1) => Array.from({ length: 22 }, (_, i): Pt => { const t = (i / 22) * Math.PI * 2; return f.at(u + r * k * Math.cos(t), across, r + r * k * Math.sin(t)); });
  b.shape(hull([...ring(inner), ...ring(outer)]), shade(colour, -0.35), { ink: 1.4, flat: true });
  if (!f.seen(0, side)) return;
  b.shape({ pts: ring(outer), closed: true }, colour, { ink: 1.3, flat: true });
  b.dab(...f.at(u, outer, r), 1.5, 0x4a2f45, 1.5);
}
/** Wheels at these places along the cart: those on the far side, or those on the near one. */
const wheels = (b: Brush, f: Frame, near: boolean, places: readonly number[], r: number, colour: number) => {
  for (const side of [-1, 1]) if (f.seen(0, side) === near) for (const u of places) wheel(b, f, u, side, r, colour);
};

const build: Record<Rig, (b: Brush, f: Frame, colour: number, driver: () => void) => void> = {
  tub(b, f, colour, driver) {
    const box: Box = { u: [-0.35, 0.35], v: 0.23, z: [0.13, 0.48], flare: 0.08 };
    wheels(b, f, false, [-0.2, 0.2], 0.13, WOOD);
    b.shape(poly(level(f, box, box.z[1], 1), 2), shade(DARK_WOOD, -0.4), { flat: true });
    driver();
    sides(b, f, box, WOOD, {}, (on) => {
      for (const up of [0.34, 0.68]) b.line(line(on(-0.1, up), on(1.1, up)), { w: 1.1, colour: DARK_WOOD, taper: 0 });
    });
    // The rim, in its player's colour.
    sides(b, f, { u: [-0.43, 0.43], v: 0.31, z: [0.4, 0.52], flare: 0.012 }, colour, { round: 2 });
    wheels(b, f, true, [-0.2, 0.2], 0.13, WOOD);
  },

  engine(b, f, colour, driver) {
    const cab: Box = { u: [-0.47, -0.04], v: 0.27, z: [0.18, 0.53], flare: 0.02 };
    const boiler = () => {
      const inside = () => { for (const u of [0.1, 0.3]) b.line({ pts: Array.from({ length: 15 }, (_, i) => { const t = -0.3 + (i / 14) * (Math.PI + 0.6); return f.at(u, 0.2 * Math.cos(t), 0.36 + 0.2 * Math.sin(t)); }), closed: false }, { w: 2.2, colour: GOLD, taper: 0 }); };
      const { end, front } = barrel(b, f, [-0.05, 0.4], 0.36, 0.19, colour, inside);
      if (front) {
        b.shape(end, shade(IRON, 0.12), { ink: 1.5 });
        const lamp = f.at(0.42, 0, 0.38);
        b.shape(ellipse(lamp[0], lamp[1], 3.6, 3.8), 0xfff0a8, { ink: 1.3, flat: true });
      }
      // The steam dome and the chimney.
      const dome = f.at(0.08, 0, 0.55);
      b.shape({ pts: [...ellipse(dome[0], dome[1] - 1.4, 4, 4).pts], closed: true }, GOLD, { ink: 1.3 });
      const [cx, cy] = f.at(0.27, 0, 0.5);
      b.shape(poly([[cx - 3.2, cy], [cx - 4.8, cy - 10], [cx + 4.8, cy - 10], [cx + 3.2, cy]], 0.8), IRON, { ink: 1.5 });
      b.shape(ellipse(cx, cy - 10.4, 6.6, 3), shade(IRON, 0.25), { ink: 1.5 });
      b.shape(ellipse(cx, cy - 10.6, 3.6, 1.5), 0x3a2b46, { ink: 0, flat: true });
    };
    const crew = () => {
      b.shape(poly(level(f, cab, cab.z[1], 1), 2), 0x5c4660, { flat: true });
      driver();
      sides(b, f, cab, colour, { round: 2 });
      sides(b, f, { u: [-0.495, -0.015], v: 0.295, z: [0.5, 0.57] }, GOLD, { ink: 1.3, round: 1 });
    };
    wheels(b, f, false, [-0.27, 0.02, 0.29], 0.115, STEEL);
    const frame: Box = { u: [-0.46, 0.44], v: 0.2, z: [0.12, 0.2] };
    b.shape(poly(level(f, frame, 0.2), 1), IRON, { flat: true });
    sides(b, f, frame, IRON, { ink: 1.3, round: 0.8 });
    const ahead = f.seen(1, 0);
    for (const part of ahead ? [crew, boiler] : [boiler, crew]) part();
    wheels(b, f, true, [-0.27, 0.02, 0.29], 0.115, STEEL);
    if (ahead) {
      // The cowcatcher.
      const p = [f.at(0.45, -0.2, 0.16), f.at(0.45, 0.2, 0.16), f.at(0.56, 0.16, 0.01), f.at(0.6, 0, 0), f.at(0.56, -0.16, 0.01)];
      b.shape(poly(p, 1), 0xf4502f, { ink: 1.4, flat: true, inside: () => { for (const k of [-0.1, 0, 0.1]) b.line(line(f.at(0.44, k, 0.17), f.at(0.62, k * 0.9, -0.02)), { w: 1.2, colour: CREAM, taper: 0 }); } });
    }
  },

  springer(b, f, colour, driver) {
    // A bucket on two rows of coils, over a board on wheels.
    const board: Box = { u: [-0.36, 0.36], v: 0.22, z: [0.12, 0.2] };
    wheels(b, f, false, [-0.22, 0.22], 0.12, GOLD);
    b.shape(poly(level(f, board, 0.2), 2), WOOD, { flat: true });
    sides(b, f, board, DARK_WOOD, { ink: 1.4, round: 1 });
    wheels(b, f, true, [-0.22, 0.22], 0.12, GOLD);
    const coils = [[-0.19, 0], [0.19, 0], [0, -0.13], [0, 0.13]].map(([u, v]) => f.at(u!, v!, 0.2)).sort((p, q) => p[1] - q[1]);
    for (const [x, y] of coils) b.tubes([0, 1, 2, 3].map((k) => [ellipse(x, y - 1.6 - k * 3.1, 5, 2.2), 1.8] as const), STEEL, 1.2);
    const [r, low, high] = [0.35, 0.43, 0.72];
    b.shape(disc(0, 0, high, r), shade(colour, -0.6), { flat: true });
    driver();
    const [, foot] = at(0, 0, low);
    b.shape(drum(0, 0, low, high, r * 0.74, r), colour, {
      ink: 1.7,
      inside: () => { for (const [x, y] of [[-11, -5], [-4, -1.4], [4, -1.4], [11, -5]] as const) b.dab(x, foot + y + 4, 2.1, CREAM, 1.9); },
    });
    // The front of its lip.
    const lip = (z: number) => arc(0, at(0, 0, z)[1], (r + 0.03) * 45.25, (r + 0.03) * 22.63, 0, Math.PI).pts;
    b.shape(poly([...lip(high - 0.07), ...[...lip(high + 0.03)].reverse()], 0.6), CREAM, { ink: 1.4 });
  },
};

/** A puff of steam from an engine's chimney; it grows and fades as it drifts off. */
export const puffSprite = (): Sprite => ({
  name: 'puff',
  box: [-12, -12, 12, 12],
  soft: true,
  draw: (b) => b.shape(fluff(0, 0, 9, 8, 7, 0.2), 0xffffff, { ink: 1.6, inkColour: 0x8f84a6, inside: () => b.shape(ellipse(1.6, 6, 8, 4.6), 0xdcd6ea, { ink: 0, flat: true }) }),
});
/** Where an engine's puffs come from, in px from its middle. */
export function chimney(heading: number): Pt {
  const [x, y] = turned(heading).at(0.27, 0, 0.5);
  return [x, y - 13];
}
