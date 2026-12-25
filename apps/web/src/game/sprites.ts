/** Shows placed drawings with Pixi: each is painted onto a canvas when first needed, then reused as a texture. */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import { bake, type Sprite as Art } from './art/bake.ts';
import type { Placed } from './scene.ts';
import type { View } from './tiled-layer.ts';

/** Time to spend per frame on pictures that would be missing; the rest follow in the next frames. The first one takes all it needs. */
const BUDGET_MS = 8;
/**
 * How many frames after the last picture the others are painted: those that are there but too coarse, and those that
 * a similar drawing can stand in for, which hardly shows. Painting one takes about as long as a whole frame, most of
 * it on the graphics card, where it can't be timed.
 */
const WAIT_COARSE = 1;
const WAIT_SIMILAR = 3;
/** Time that must be left before the next frame to paint another picture ahead. */
const SPARE_MS = 8;
/** How long to wait for such a moment before painting one anyway. */
const PATIENCE_MS = 250;
/** Pictures that nobody has wanted for this long are thrown away. */
export const KEEP_MS = 60_000;

/** Pixels painted per px at zoom 1. Textures are shrunk a little when shown, which keeps them sharp while moving. */
const SIZES = [2, 4, 6];

/** The painted pictures, by how finely they are painted and by name. */
export class Pictures {
  private readonly done = new Map(SIZES.map((size) => [size, new Map<string, { texture: Texture; seen: number }>()]));
  /** Counts the ms of play, and stands still while the tab is hidden: otherwise every picture would be gone when it comes back. */
  private clock = 0;
  private last: number | null = null;
  private left = 0;
  /** Frames since a picture was last painted. */
  private rested = 0;
  private swept = 0;
  /** What to paint ahead, and whether a quiet moment has been asked for to do so. */
  private coming: Iterator<Art> | null = null;
  private asked = false;

  startFrame(now: number) {
    this.left = this.last === null ? Infinity : BUDGET_MS;
    this.rested++;
    this.clock += Math.min(now - (this.last ?? now), 1000);
    this.last = now;
    if (this.clock - this.swept < KEEP_MS / 4) return;
    this.swept = this.clock;
    for (const pictures of this.done.values())
      for (const [name, p] of pictures) {
        if (this.clock - p.seen < KEEP_MS) continue;
        p.texture.destroy(true);
        pictures.delete(name);
      }
  }

  /** A picture sharp enough for `density` screen px per px at zoom 1, the next best one until there is time for that, or null. */
  get(art: Art, density: number): Texture | null {
    const wanted = SIZES.find((s) => s >= density * 0.8) ?? SIZES[SIZES.length - 1]!;
    const picture = this.at(art.name, wanted);
    if (picture) return picture;
    const coarse = this.any(art.name);
    const standIn = coarse ?? (art.like ? this.any(art.like) : null);
    const canWait = standIn && this.left !== Infinity && this.rested < (coarse ? WAIT_COARSE : WAIT_SIMILAR);
    return canWait || this.left <= 0 ? standIn : this.paint(art, wanted);
  }

  /** Paints drawings that will be wanted later, whenever the browser has nothing better to do. */
  paintAhead(coming: Iterator<Art>) {
    this.coming = coming;
    if (this.asked) return;
    this.asked = true;
    whenIdle((spare) => {
      this.asked = false;
      for (let next = this.coming?.next(); next && !next.done; next = this.coming?.next()) {
        if (this.any(next.value.name)) continue;
        this.paint(next.value, SIZES[0]!);
        if (spare() < SPARE_MS) return this.paintAhead(this.coming!);
      }
      this.coming = null;
    });
  }

  private paint(art: Art, size: number) {
    const start = performance.now();
    const texture = new Texture({ source: new CanvasSource({ resource: bake(art, size), resolution: size, autoGenerateMipmaps: true }) });
    this.left -= performance.now() - start;
    this.rested = 0;
    this.done.get(size)!.set(art.name, { texture, seen: this.clock });
    return texture;
  }

  private at(name: string, size: number) {
    const p = this.done.get(size)!.get(name);
    if (p) p.seen = this.clock;
    return p?.texture ?? null;
  }

  /** The finest there is of a picture. */
  private any(name: string) {
    for (let i = SIZES.length - 1; i >= 0; i--) {
      const texture = this.at(name, SIZES[i]!);
      if (texture) return texture;
    }
    return null;
  }

  destroy() {
    this.coming = null;
    for (const pictures of this.done.values()) {
      for (const p of pictures.values()) p.texture.destroy(true);
      pictures.clear();
    }
  }
}

/** Calls back in a quiet moment, with a way to ask how many ms of it are left. Safari can't tell, so there it is just a little later. */
function whenIdle(then: (spare: () => number) => void, patience = PATIENCE_MS) {
  if (!('requestIdleCallback' in window)) return void setTimeout(then, 50, () => 0);
  const until = performance.now() + patience;
  window.requestIdleCallback((idle) => {
    const left = until - performance.now();
    if (idle.timeRemaining() < SPARE_MS && left > 0) whenIdle(then, left);
    else then(() => idle.timeRemaining());
  }, { timeout: patience });
}

/** A layer of drawings sorted by depth. */
export class SpriteLayer {
  readonly view = new Container();
  private readonly pool: Sprite[] = [];

  show(placed: readonly Placed[], { left, top, right, bottom, copies, density }: View, pictures: Pictures) {
    const shown: Array<{ p: Placed; x: number; y: number; depth: number }> = [];
    for (const copy of copies)
      for (const p of placed) {
        const x = p.x + copy.x;
        const y = p.y + copy.y;
        const size = p.size ?? 1;
        const [l, t, r, b] = p.art.box;
        const wide = Math.max(-l, r) * size;
        if (x + wide < left || x - wide > right || y + b * size < top || y + t * size > bottom) continue;
        shown.push({ p, x, y, depth: (p.depth ?? p.y) + copy.y });
      }
    shown.sort((a, b) => a.depth - b.depth);

    let n = 0;
    for (const { p, x, y } of shown) {
      const texture = pictures.get(p.art, density * (p.size ?? 1));
      if (!texture) continue;
      const s = (this.pool[n] ??= this.view.addChild(new Sprite()));
      n++;
      const size = p.size ?? 1;
      s.visible = true;
      s.texture = texture;
      s.pivot.set(-p.art.box[0], -p.art.box[1]);
      s.position.set(x, y);
      s.scale.set((p.flip ? -size : size) * (p.stretch?.[0] ?? 1), size * (p.stretch?.[1] ?? 1));
      s.rotation = p.turn ?? 0;
      s.alpha = p.alpha ?? 1;
      s.tint = p.tint ?? 0xffffff;
    }
    for (; n < this.pool.length; n++) this.pool[n]!.visible = false;
  }
}
