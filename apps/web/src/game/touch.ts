/** What fingers on the map do. Places are in screen pixels. */
export interface TouchActions {
  /** Whether a finger dragging from here works with the tool in hand, rather than moving the map. */
  drags: (x: number, y: number) => boolean;
  /** Use the tool: press, drag and let go, as with a mouse. A tap is a press and a release. */
  press: (x: number, y: number) => void;
  drag: (x: number, y: number) => void;
  release: () => void;
  pan: (dx: number, dy: number) => void;
  /** Make the map `by` times as big, leaving what is at (x, y) where it is. */
  zoom: (by: number, x: number, y: number) => void;
}

/** How far a finger may stray and still be tapping. */
const TAP_PX = 10;

/**
 * Tells a tap, a drag with one finger and a pinch with two apart. Nothing is pressed until it is clear that no second
 * finger is coming, so moving the map never builds anything.
 */
export class Touch {
  private fingers = new Map<number, { x: number; y: number }>();
  /** `wait`: one finger is down, and may yet do anything. `done`: what they did is over, until all are up. */
  private doing: 'wait' | 'tool' | 'pan' | 'pinch' | 'done' = 'done';

  constructor(private actions: TouchActions) {}

  down(id: number, x: number, y: number) {
    this.fingers.set(id, { x, y });
    if (this.fingers.size === 1) this.doing = 'wait';
    else {
      if (this.doing === 'tool') this.actions.release();
      this.doing = this.fingers.size === 2 ? 'pinch' : 'done';
    }
  }

  move(id: number, x: number, y: number) {
    const finger = this.fingers.get(id);
    if (!finger) return;
    const { actions } = this;
    if (this.doing === 'wait') {
      if (Math.hypot(x - finger.x, y - finger.y) < TAP_PX) return;
      this.doing = actions.drags(finger.x, finger.y) ? 'tool' : 'pan';
      if (this.doing === 'tool') actions.press(finger.x, finger.y);
    }
    const before = this.span();
    this.fingers.set(id, { x, y });
    if (this.doing === 'tool') actions.drag(x, y);
    else if (this.doing === 'pan') actions.pan(x - finger.x, y - finger.y);
    else if (this.doing === 'pinch') {
      const after = this.span();
      actions.pan(after.x - before.x, after.y - before.y);
      if (before.apart > 0 && after.apart > 0) actions.zoom(after.apart / before.apart, after.x, after.y);
    }
  }

  up(id: number) {
    const finger = this.fingers.get(id);
    if (!finger) return;
    if (this.doing === 'wait') {
      this.actions.press(finger.x, finger.y);
      this.actions.release();
    }
    this.cancel(id);
  }

  /** The finger is gone, but not because it was lifted: the system took it for something else. */
  cancel(id: number) {
    if (!this.fingers.delete(id)) return;
    if (this.doing === 'tool') this.actions.release();
    this.doing = 'done';
  }

  /** The middle between the fingers, and how far apart they are. */
  private span() {
    const [a, b] = [...this.fingers.values()];
    if (!a || !b) return { x: 0, y: 0, apart: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  }
}
