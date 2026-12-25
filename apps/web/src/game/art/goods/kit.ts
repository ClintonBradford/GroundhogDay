/** Colours and shapes that many goods share. */
import { shade, type Brush } from '../brush.ts';
import { blob, curve, ellipse, line, move, poly, type Outline, type Pt } from '../shapes.ts';

/** Goods by id: the colour each is known by (on workshop roofs and altar pans), and how it is drawn in it. */
export type Goods = Record<string, readonly [colour: number, draw: (b: Brush, colour: number) => void]>;

export const CREAM = 0xfff6e0;
export const LEAF = 0x7fce48;
export const GREEN = 0x5cbb4f;
export const WOOD = 0xcf9258;
export const BARK = 0x8a5a3e;
export const GOLD = 0xf7c331;
export const BRASS = 0xe5a83f;
export const STEEL = 0xcdd3e6;
export const RED = 0xe8483f;
export const PINK = 0xff9db8;
export const BLUE = 0x4f9ee8;
export const VIOLET = 0x9a7bdc;
export const NIGHT = 0x4a4f9c;
export const SNOW = 0xf0f9ff;
export const ICE = 0xa9e2fa;
export const EMBER = 0xff8f2e;
export const COAL = 0x5d566c;

/** A patch of plain colour with no outline, for details. */
export const PLAIN = { ink: 0, flat: true } as const;

// Standing on the origin:
export const leaf = blob([0, 0], [-3.3, -3.2], [-3.2, -7.4], [0, -10.4], [3.2, -7.4], [3.3, -3.2]);
export const heart = blob([0, 0], [-3.8, -3.4], [-4.4, -7], [-2.1, -8.6], [0, -7], [2.1, -8.6], [4.4, -7], [3.8, -3.4]);
export const flame = blob([0.6, -12.4], [3, -8], [4.8, -4], [3, -0.4], [0, 0.4], [-3, -0.4], [-4.6, -3.8], [-3, -7], [-1, -8.6]);
/** With its hollow side to the right. */
export const crescent = (r: number): Outline => {
  const horn = 0.95;
  const edge = (from: number, to: number, cx: number, k: number) => Array.from({ length: 15 }, (_, i): Pt => { const a = from + ((to - from) * i) / 14; return [cx + k * Math.cos(a), k * Math.sin(a)]; });
  const [x, y] = [r * Math.cos(horn), r * Math.sin(horn)];
  const inner = r * 0.86;
  const cx = x + Math.sqrt(inner ** 2 - y ** 2);
  const a = Math.atan2(y, x - cx);
  return { pts: [...edge(horn, Math.PI * 2 - horn, 0, r), ...edge(Math.PI * 2 - a, a, cx, inner)], closed: true };
};

// Around the origin:
export const star = (r: number, points = 5, inner = 0.5, turn = 0) =>
  poly(Array.from({ length: points * 2 }, (_, i): Pt => { const [a, k] = [turn - Math.PI / 2 + (i * Math.PI) / points, i % 2 ? r * inner : r]; return [k * Math.cos(a), k * Math.sin(a)]; }), r * 0.13);
export const gear = (r: number, teeth = 8) =>
  poly(Array.from({ length: teeth * 4 }, (_, i): Pt => { const [a, k] = [((i - 1.5 + (i % 4 === 0 ? -0.24 : i % 4 === 3 ? 0.24 : 0)) * Math.PI) / (teeth * 2), i % 4 === 1 || i % 4 === 2 ? r : r * 0.74]; return [k * Math.cos(a), k * Math.sin(a)]; }), r * 0.09);

/** A gem's sides as seen from a little above: lit on the left, shaded on the right. */
export function crystal(b: Brush, x: number, y: number, w: number, h: number, turn: number, colour: number, ink = 1.4) {
  const put = (o: Outline) => move(o, x, y, turn);
  b.shape(put(poly([[-w, 0], [-w, -h * 0.68], [0, -h], [w, -h * 0.68], [w, 0]], 0.8)), colour, {
    ink,
    inside: () => {
      b.shape(put(poly([[w * 0.1, 1], [w * 0.1, -h * 0.6], [0, -h - 1], [w + 1, -h * 0.68], [w + 1, 1]])), shade(colour, -0.3), PLAIN);
      b.shape(put(poly([[-w * 0.62, -h * 0.12], [-w * 0.62, -h * 0.6], [-w * 0.22, -h * 0.68], [-w * 0.22, -h * 0.12]], 0.4)), shade(colour, 0.75), PLAIN);
    },
  });
}

/** A flower seen from the front, `r` across its petals' tips. */
export function flower(b: Brush, x: number, y: number, r: number, petals: number, middle = 0xffc533, count = 5) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    b.shape(ellipse(x + r * 0.56 * Math.cos(a), y + r * 0.56 * Math.sin(a), r * 0.46), petals, { ink: 1.1, flat: true });
  }
  b.shape(ellipse(x, y, r * 0.36), middle, { ink: 1, flat: true });
}

/** A six-armed snowflake. */
export function flake(b: Brush, x: number, y: number, r: number, colour = 0xffffff, w = 1.6) {
  const arms = [0, 1, 2].map((k): readonly [Outline, number] => {
    const [c, s] = [Math.cos(k * 1.0472 + 0.5236), Math.sin(k * 1.0472 + 0.5236)];
    return [line([x - r * c, y - r * s], [x + r * c, y + r * s]), w];
  });
  b.tubes(arms, colour, 1.1);
}

/** Two plumes of steam rising from (x, y). */
export function steam(b: Brush, x: number, y: number, apart = 2.4) {
  for (const s of [-apart, apart]) b.line(curve([x + s, y], [x + s - 1.3, y - 2.3], [x + s + 0.5, y - 4.6]), { w: 1.7, colour: 0xffffff });
}

/** A quaver, its head at (x, y). */
export function note(b: Brush, x: number, y: number, colour: number, size = 1) {
  b.tubes([[line([x + 1.6 * size, y - 0.4], [x + 1.6 * size, y - 7.6 * size]), 1.3], [curve([x + 1.6 * size, y - 7.6 * size], [x + 4 * size, y - 6 * size], [x + 4.4 * size, y - 3.8 * size]), 1.3]], colour, 1);
  b.shape(ellipse(x, y, 2.3 * size, 1.8 * size, -0.3), colour, { ink: 1.1, flat: true });
}

/** A ribbon tied in a bow at (x, y). */
export function bow(b: Brush, x: number, y: number, colour: number, size = 1) {
  for (const side of [-1, 1]) b.shape(move(leaf, x, y, side * 1.25, 0.56 * size), colour, { ink: 1.1 });
  b.shape(ellipse(x, y, 1.5 * size), shade(colour, 0.2), { ink: 1, flat: true });
}

/** A groundhog's face, about `r` px from the middle to the edge. `eyes` false for one that is asleep or masked. */
export function hogFace(b: Brush, x: number, y: number, r: number, { fur = 0xf4a750, eyes = true } = {}) {
  const at = (dx: number, dy: number) => [x + dx * r, y + dy * r] as const;
  for (const side of [-1, 1]) b.shape(ellipse(...at(side * 0.74, -0.68), r * 0.34), shade(fur, -0.36), { ink: 1.2, flat: true });
  b.shape(blob(at(0, -0.94), at(0.68, -0.76), at(1.04, -0.06), at(0.82, 0.62), at(0, 0.9), at(-0.82, 0.62), at(-1.04, -0.06), at(-0.68, -0.76)), fur, {
    ink: 1.3,
    inside: () => b.shape(ellipse(...at(0, 0.5), r * 0.66, r * 0.48), CREAM, PLAIN),
  });
  b.shape(poly([at(-0.24, 0.36), at(0.24, 0.36), at(0.2, 0.74), at(-0.2, 0.74)], r * 0.06), 0xffffff, { ink: 0.7, inkColour: 0xb08a78, flat: true });
  b.line(curve(at(-0.4, 0.26), at(-0.2, 0.42), at(0, 0.28), at(0.2, 0.42), at(0.4, 0.26)), { w: 1 });
  b.dab(...at(0, 0.14), r * 0.22, 0x7a3b4d, r * 0.16);
  if (eyes) for (const side of [-1, 1]) b.dab(...at(side * 0.46, -0.16), r * 0.13, 0x4a2f45, r * 0.18);
}
