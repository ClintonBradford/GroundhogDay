import { Container, Graphics } from 'pixi.js';
import { toTile, vertex } from './iso.ts';

/** An area of the endlessly repeating map, in px at zoom 1. */
export interface Sight {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The part of the map on screen. */
export interface View extends Sight {
  /** Where each visible copy of the map starts. */
  copies: ReadonlyArray<{ x: number; y: number }>;
  /** Screen pixels per px at zoom 1. */
  density: number;
}

/** Where each copy of the map starts that reaches into an area. */
export function copiesIn(map: { width: number; height: number }, { left, top, right, bottom }: Sight): View['copies'] {
  const corners = [toTile(left, top), toTile(right, top), toTile(left, bottom), toTile(right, bottom)];
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  // Margins cover footprints that run past the far edge and things drawn upwards (buildings, hogs).
  const i0 = Math.floor((Math.min(...xs) - 6) / map.width);
  const i1 = Math.floor((Math.max(...xs) + 6) / map.width);
  const j0 = Math.floor((Math.min(...ys) - 6) / map.height);
  const j1 = Math.floor((Math.max(...ys) + 6) / map.height);
  const [east, south] = [vertex(map.width, 0), vertex(0, map.height)];
  const copies = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const o = vertex(i * map.width, j * map.height);
      if (o.x + east.x + 200 > left && o.x + south.x - 200 < right && o.y + east.y + south.y + 200 > top && o.y - 200 < bottom) copies.push(o);
    }
  return copies;
}

/**
 * One layer of the ground of a toroidal world. Everything is drawn once, in world coordinates from 0 to the map
 * size (footprints may run past the far edge); the layer shows that drawing as a grid of copies shifted by whole
 * map periods, enough to cover the view. Copies share the drawing, so a copy costs nothing to redraw, and
 * anything straddling an edge appears whole on both sides.
 */
export class TiledLayer {
  readonly view = new Container();
  /** What to draw into: one drawing, or several for a layer that is redrawn bit by bit. */
  readonly parts: readonly Graphics[];
  private readonly copies: Container[] = [];

  constructor(parts = 1) {
    this.parts = Array.from({ length: parts }, () => new Graphics());
  }

  get g() {
    return this.parts[0]!;
  }

  /** Show the copies in view, leaving out the parts of them that are not. */
  layout({ left, top, right, bottom, copies: places }: View) {
    const { copies, parts, view } = this;
    while (copies.length < places.length) copies.push(view.addChild(new Container({ children: parts.map((p) => new Graphics({ context: p.context })) })));
    const edges = parts.map((p) => p.context.bounds);
    copies.forEach((copy, k) => {
      const place = places[k];
      copy.visible = !!place;
      if (!place) return;
      const { x, y } = place;
      copy.position.set(x, y);
      copy.children.forEach((part, i) => {
        const b = edges[i]!;
        part.visible = b.isValid && b.maxX + x > left && b.minX + x < right && b.maxY + y > top && b.minY + y < bottom;
      });
    });
  }
}
