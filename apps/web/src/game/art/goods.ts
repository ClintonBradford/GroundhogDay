/** The goods, about 24 px across, standing on their origin. */
import type { Sprite } from './bake.ts';
import type { Brush } from './brush.ts';
import { CREAM, type Goods, leaf, PLAIN } from './goods/kit.ts';
import { raw } from './goods/raw.ts';
import { starter } from './goods/starter.ts';
import { move, rect } from './shapes.ts';

const goods: Goods = { ...raw, ...starter };

/** Brings the drawings of more goods, such as those of `goods/tree.ts`. Before anything is drawn: pictures are kept. */
export const addDrawings = (more: Goods) => void Object.assign(goods, more);

/** A tied parcel, for goods that have no drawing yet. */
function drawParcel(b: Brush, colour: number) {
  b.shape(rect(-8, -12, 16, 12.2, 2.4), colour, { inside: () => b.shape(rect(-2, -14, 4, 16), CREAM, PLAIN) });
  for (const side of [-1, 1]) b.shape(move(leaf, 0, -11.6, side * 1.05, 0.62), CREAM, { ink: 1.2 });
}
const parcels = [0xf28a6a, 0xf2b84b, 0x8ecb5a, 0x5cc2c0, 0x6d9ce8, 0xb18ae0, 0xe585b8];

export const hasDrawing = (good: string) => good in goods;

/** The colour a good is known by. One without a drawing gets a steady one from its id. */
export const goodColour = (good: string) => goods[good]?.[0] ?? parcels[good.split('').reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % parcels.length]!;

export function drawGood(b: Brush, good: string) {
  (goods[good]?.[1] ?? drawParcel)(b, goodColour(good));
}

export function goodSprite(good: string): Sprite {
  return { name: `good ${good}`, box: [-15.5, -25.5, 15.5, 5], draw: (b) => drawGood(b, good) };
}
