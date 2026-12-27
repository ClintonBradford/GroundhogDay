import { ownerColour } from './palette.ts';

/** A name beside a place on the map. */
export interface Label {
  seat: number;
  text: string;
  /** Whether that player is here now. */
  here: boolean;
  /** On the screen. */
  x: number;
  y: number;
}
/** A place somebody points at, and how to get there. */
export type PingLabel = Label & { go: () => void };

type Screen = { width: number; height: number };

/** What a ping out of view keeps clear of, in px: the bars at the top and bottom, and the chat and inspector at the sides. */
const EDGE = { top: 120, bottom: 170, side: 390 };

/** Where to show a place, and if it is out of view, the direction to it in degrees (0: right, 90: down). */
export function clampTo({ width, height }: Screen, x: number, y: number) {
  const [cx, cy] = [width / 2, height / 2];
  if (x >= 20 && x <= width - 20 && y >= 40 && y <= height - 20) return { x, y, turn: null };
  // Along the line from the middle of the screen, as far as the frame.
  const [dx, dy] = [x - cx, y - cy];
  const side = Math.min(EDGE.side, width / 3);
  const room = (d: number, before: number, after: number) => (d === 0 ? Infinity : Math.max(0, d < 0 ? before : after) / Math.abs(d));
  const k = Math.min(1, room(dx, cx - side, cx - side), room(dy, cy - EDGE.top, cy - EDGE.bottom));
  return { x: cx + dx * k, y: cy + dy * k, turn: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/**
 * The words over the map, as elements of the page: they stay the same size however far the map is zoomed out, look
 * like the rest of the interface, and can be clicked.
 */
export class Labels {
  private layer = document.createElement('div');
  private nameTags: HTMLElement[] = [];
  private pingTags = new Map<number, { el: HTMLButtonElement; go: () => void }>();

  constructor(host: HTMLElement) {
    this.layer.className = 'labels';
    host.appendChild(this.layer);
  }

  names(labels: readonly Label[], screen: Screen) {
    const seen = labels.filter((l) => l.x > -200 && l.y > -20 && l.x < screen.width + 200 && l.y < screen.height + 60);
    while (this.nameTags.length < seen.length) {
      const el = document.createElement('div');
      el.append(document.createElement('i'), document.createElement('span'));
      this.nameTags.push(this.layer.appendChild(el));
    }
    this.nameTags.forEach((el, i) => {
      const l = seen[i];
      el.hidden = !l;
      if (l) write(el, l, `name-tag${l.here ? '' : ' away'}`);
    });
  }

  pings(labels: readonly PingLabel[], screen: Screen) {
    for (const [seat, tag] of this.pingTags)
      if (!labels.some((l) => l.seat === seat)) {
        tag.el.remove();
        this.pingTags.delete(seat);
      }
    for (const l of labels) {
      let tag = this.pingTags.get(l.seat);
      if (!tag) {
        const el = document.createElement('button');
        const made = { el, go: l.go };
        el.append(document.createElement('i'), document.createElement('span'));
        el.addEventListener('click', () => made.go());
        this.layer.appendChild(el);
        this.pingTags.set(l.seat, made);
        tag = made;
      }
      tag.go = l.go;
      const { x, y, turn } = clampTo(screen, l.x, l.y);
      write(tag.el, { ...l, x, y }, turn === null ? 'ping' : 'ping far');
      if (turn !== null) tag.el.style.setProperty('--turn', `${turn.toFixed(1)}deg`);
    }
  }

  destroy() {
    this.layer.remove();
  }
}

/** Bring an element up to date, touching only what has changed. */
function write(el: HTMLElement, { seat, text, x, y }: Label, className: string) {
  if (el.className !== className) el.className = className;
  const words = el.lastElementChild!;
  if (words.textContent !== text) words.textContent = text;
  const colour = `#${ownerColour(seat).toString(16).padStart(6, '0')}`;
  if (el.dataset.colour !== colour) {
    el.dataset.colour = colour;
    el.style.setProperty('--owner', colour);
  }
  const place = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  if (el.style.transform !== place) el.style.transform = place;
}
