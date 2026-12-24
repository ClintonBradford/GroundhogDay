import { Container, Graphics } from 'pixi.js';

/** The part of the endless, repeating map that is on screen. */
export interface View {
  /** Where to draw each copy of the map that shows, relative to the base copy. */
  readonly copies: readonly { x: number; y: number }[];
  /** The screen's edges, in the same coordinates as the drawing. */
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * One drawing layer of a toroidal world. Everything is drawn once, in world coordinates from 0 to the map
 * size (footprints may run past the far edge), into `g`; the layer shows that drawing as a grid of copies
 * shifted by whole map periods, enough to cover the view. Copies share one GraphicsContext, so a copy
 * costs nothing to redraw, and anything straddling an edge appears whole on both sides.
 */
export class TiledLayer {
  readonly g = new Graphics();
  readonly view = new Container();
  private copies: Graphics[] = [];

  /** Show a copy at each of these offsets. */
  layout(at: readonly { x: number; y: number }[]) {
    while (this.copies.length < at.length) this.copies.push(this.view.addChild(new Graphics({ context: this.g.context })));
    while (this.copies.length > at.length) this.copies.pop()!.destroy();
    this.copies.forEach((c, i) => c.position.set(at[i]!.x, at[i]!.y));
  }
}
