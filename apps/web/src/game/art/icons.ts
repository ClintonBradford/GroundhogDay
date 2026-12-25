/** Drawings that only the interface uses, about 40 px square around their origin. */
import { way } from '../routes.ts';
import type { Sprite } from './bake.ts';
import { css, toPath, type Brush } from './brush.ts';
import { hogFace } from './goods/kit.ts';
import { crossingPieces, roadPieces, type Piece } from './roads.ts';
import { blob, both, curve, ellipse, line, poly, rect, tiles } from './shapes.ts';

const WOOD = 0xd9a066;
const PAGE = 0xfffaf0;

const icon = (name: string, box: Sprite['box'], draw: (b: Brush) => void): Sprite => ({ name: `icon ${name}`, box, draw });

export const magnifierSprite = icon('magnifier', [-17, -17, 19, 19], (b) => {
  b.tubes([[line([5, 5], [12.6, 12.6]), 5]], WOOD, 1.8);
  b.shape(ellipse(-3, -3, 11.4), 0xf6d79c, { ink: 1.8 });
  b.shape(ellipse(-3, -3, 7.8), 0xc9ecfa, { ink: 1.6, gloss: true });
});

export const hammerSprite = icon('hammer', [-18, -18, 18, 18], (b) => {
  b.tubes([[line([-11, 12], [4, -3]), 5]], WOOD, 1.8);
  b.shape(poly([[-5.6, -8.6], [2, -15.6], [15.4, -2.2], [8.2, 5]], 2), 0xb9bed4, { ink: 1.8 });
  b.line(line([1.6, -1.4], [8.4, -8.4]), { w: 1.4, taper: 0 });
});

/** Money: what the groundhogs are paid in. */
export const chestnutSprite = icon('chestnut', [-13, -14, 13, 12], (b) => {
  b.shape(both([0, -11], [3.4, -8.4], [8.6, -4], [9.8, 2.4], [5.6, 7.8], [0, 8.8]), 0xb5683a, {
    ink: 1.8,
    gloss: true,
    inside: () => b.shape(blob([-12, 4], [-5, 2.6], [0, 4], [5, 2.6], [12, 4], [10, 14], [-10, 14]), 0xf2cf9a, { ink: 1.3 }),
  });
});

export const bookSprite = icon('book', [-19, -15, 19, 14], (b) => {
  b.shape(rect(-16, -9, 32, 20, 2.4), 0xf0523f, { ink: 1.6 });
  for (const s of [-1, 1]) {
    b.shape(blob([0, -9.4], [s * 7, -12], [s * 14, -10.4], [s * 14, 6.6], [s * 7, 5.4], [0, 8]), PAGE, { ink: 1.6 });
    for (const y of [-6.6, -2.4, 1.8]) b.line(curve([s * 3.4, y], [s * 7.4, y - 1.2], [s * 11, y - 0.4]), { w: 1.3 });
  }
});

/** The face on the browser's tab and over the front door. `src/icon.png` is this drawing, 99 px wide: save it again after a change. */
export const faceSprite = icon('face', [-16.5, -16.5, 16.5, 16.5], (b) => hogFace(b, 0, 1.6, 13.4));

const tile = (name: string, pieces: () => Piece[]) =>
  icon(name, [-34, -18, 34, 19], (b) => {
    b.shape(tiles([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 4), 0xaade60, {
      ink: 1.8,
      inside: () => {
        for (const { colour, pts } of pieces().sort((p, q) => p.level - q.level)) {
          b.ctx.fillStyle = css(colour);
          b.ctx.fill(toPath(tiles(pts.map(([x, y]) => [x - 0.5, y - 0.5]))));
        }
      },
    });
  });

/** A tile of road or rails through the grass, with these ways across it (see routes.ts). */
export const roadSprite = (path: string, ways = way(1, 3)) => tile(`road ${path} ${ways}`, () => roadPieces(path, ways));

/** Planned: rails over a road. */
export const crossingSprite = (road: string, side: 0 | 1) => tile(`crossing ${road} ${side}`, () => crossingPieces(road, side));
