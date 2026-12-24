import { Container, type Graphics } from 'pixi.js';
import { NONE, tileIndex, type World } from '@groundhog/sim';
import { diamond, vertex } from './iso.ts';
import { colours } from './palette.ts';
import { TiledLayer, type View } from './tiled-layer.ts';

/** Tiles along each side of a patch. Smaller ones redraw faster, but there are more of them to show. */
const PATCH = 12;

/** The ground and its paths, drawn in square patches so that a changed tile redraws only the patch it is in. */
export class Ground {
  readonly view = new Container();
  private patches: { x: number; y: number; w: number; h: number; layer: TiledLayer }[] = [];
  /** What each tile was last drawn as (see `lookOf`). */
  private drawn: Int32Array;

  constructor({ width, height }: World) {
    this.drawn = new Int32Array(width * height).fill(-1);
    for (let y = 0; y < height; y += PATCH)
      for (let x = 0; x < width; x += PATCH) {
        const layer = new TiledLayer();
        this.view.addChild(layer.view);
        this.patches.push({ x, y, w: Math.min(PATCH, width - x), h: Math.min(PATCH, height - y), layer });
      }
  }

  /** Redraw the patches with tiles that look different from when they were last drawn. */
  draw(w: World) {
    for (const p of this.patches) {
      let changed = false;
      for (let y = p.y; y < p.y + p.h; y++)
        for (let x = p.x; x < p.x + p.w; x++) {
          const i = tileIndex(w, x, y);
          const look = lookOf(w, i);
          if (this.drawn[i] === look) continue;
          this.drawn[i] = look;
          changed = true;
        }
      if (!changed) continue;
      const g = p.layer.g.clear();
      for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) drawTile(g, w, x, y);
    }
  }

  /** Show the patches that are on screen. */
  layout(view: View) {
    for (const p of this.patches) {
      const left = vertex(p.x, p.y + p.h).x;
      const right = vertex(p.x + p.w, p.y).x;
      const top = vertex(p.x, p.y).y;
      const bottom = vertex(p.x + p.w, p.y + p.h).y;
      p.layer.layout(view.copies.filter((c) => c.x + right > view.left && c.x + left < view.right && c.y + bottom > view.top && c.y + top < view.bottom));
    }
  }
}

/** Everything `drawTile` goes by, as one number. */
function lookOf(w: World, i: number) {
  return w.path[i]! * 2 + (w.owner[i] === NONE ? 0 : 1);
}

function drawTile(g: Graphics, w: World, x: number, y: number) {
  const i = tileIndex(w, x, y);
  const owned = w.owner[i] !== NONE;
  diamond(g, x, y)
    .fill(owned ? ((x + y) % 2 ? colours.grass : colours.grassAlt) : colours.snow)
    .stroke({ width: 1, color: owned ? colours.grassEdge : colours.snowEdge, alpha: 0.5 });
  const p = w.path[i]!;
  if (!p) return;
  const def = w.content.paths[p - 1]!;
  diamond(g, x, y, 4).fill(def.id === 'dirt' ? colours.dirt : colours.flagstone);
  if (def.id === 'flagstone') diamond(g, x, y, 10).stroke({ width: 1, color: 0x7b776f, alpha: 0.6 });
}
