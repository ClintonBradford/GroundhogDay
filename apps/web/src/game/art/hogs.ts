/** The groundhogs: country folk in neckerchiefs of their player's colour. */
import { INK, ownerColour, PAPER, SHADOW } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { mix, shade, type Brush } from './brush.ts';
import { blob, curve, ellipse, fluff, line, move, poly, rect, type Outline } from './shapes.ts';

const CREAM = 0xfff6e0;
const NOSE = 0x7a3b4d;
const BLUSH = 0xff8478;
const WHITE = 0xffffff;
const STRAW = 0xf7d06a;

const [AMBER, RUSSET, GOLDEN, TAN, COCOA, SILVER] = [0xf4a750, 0xe38c48, 0xfcc06a, 0xd18c5a, 0xa9714f, 0xc9bcc6] as const;

type Hat = 'straw' | 'acorn' | 'bobble' | 'beret' | 'sprig' | 'pillbox' | 'cap' | 'helmet';
type Face = 'daisy' | 'glasses' | 'moustache';
/** `hat` comes off for a load on the head; what it wears on its face stays. */
interface Look {
  fur: number;
  hat?: Hat;
  face?: Face;
}

/** Everyone in a village looks a little different, and the same every day. */
export const looks: readonly Look[] = [
  { fur: AMBER },
  { fur: RUSSET, hat: 'straw' },
  { fur: GOLDEN },
  { fur: TAN, face: 'daisy' },
  { fur: AMBER, face: 'glasses' },
  { fur: COCOA },
  { fur: GOLDEN, hat: 'acorn' },
  { fur: SILVER, face: 'moustache' },
  { fur: RUSSET, hat: 'bobble' },
  { fur: TAN, hat: 'sprig' },
  { fur: COCOA, hat: 'beret' },
  { fur: RUSSET },
];
const lookOf = (home: number) => looks[home % looks.length]!;

/** What a groundhog does for a living. Haulers carry two goods on a tray; the others drive carts. */
export type Job = 'walker' | 'hauler' | 'driver' | 'jumper';
const uniform: Partial<Record<Job, Hat>> = { hauler: 'pillbox', driver: 'cap', jumper: 'helmet' };

export interface HogPose {
  /** The hole it lives in, which settles its looks. */
  home: number;
  player: number;
  /** Walking away from us. */
  back: boolean;
  carrying: boolean;
  /** How far into the air it is: 0 on the ground, 1 on the way, 2 at the top of a hop. */
  air: 0 | 1 | 2;
  job?: Job;
  /** With nowhere to go, or with everything to be glad about. */
  mood?: 'stuck' | 'glad' | undefined;
}

type Arms = 'down' | 'up' | 'wide' | 'think';
/** A pose, boiled down to what makes a difference to the drawing. */
function parts({ home, player, back, carrying, air, job = 'walker', mood }: HogPose) {
  const look = lookOf(home);
  const arms: Arms = carrying ? 'up' : mood === 'glad' ? 'wide' : mood === 'stuck' ? 'think' : 'down';
  return {
    fur: look.fur,
    hat: carrying ? undefined : (uniform[job] ?? look.hat),
    face: look.face,
    kerchief: ownerColour(player),
    back,
    arms,
    air: air / 2,
    /** Dangling from its paws: the tray that the goods go on. */
    tray: carrying && job === 'hauler',
  };
}
type Parts = ReturnType<typeof parts>;
const nameOf = (p: Parts) => `hog ${Object.values(p).join()}`;

/** A groundhog heading right; flip it to head left. */
export function hogSprite(pose: HogPose): Sprite {
  // Whatever it is up to, it looks much as it does standing still.
  const like = nameOf(parts({ ...pose, air: 0, mood: undefined }));
  return { name: nameOf(parts(pose)), like, box: [-27.5, -57, 27.5, 6], draw: (b) => drawHog(b, pose) };
}

export function drawHog(b: Brush, pose: HogPose) {
  const p = parts(pose);
  (p.back ? fromBehind : fromFront)(b, p);
}

const pawOf = (fur: number) => (fur === COCOA ? 0x6f4236 : fur === SILVER ? 0x85606a : 0x8f5543);
const arm = (x: number, y: number, turn: number) => move(ellipse(0, 3.8, 3.3, 5.2), x, y, turn);
/** Arms up beside the head, ready to hold something on top of it. */
const armsUp = (b: Brush, fur: number) =>
  b.tubes([[curve([-8, -17], [-15.6, -22.6], [-17.4, -30.6], [-11, -39]), 4], [curve([8.6, -17], [16.2, -22.6], [18, -30.6], [11.6, -39]), 4]], fur);
function pawsUp(b: Brush, { fur, tray }: Parts) {
  if (tray) {
    b.shape(poly([[-24, -44.6], [24, -44.6], [21, -40.4], [-21, -40.4]], 1.4), 0xb8733f, { ink: 1.5 });
    b.shape(ellipse(0, -45, 24.4, 3.6), 0xe6b06c, { ink: 1.5 });
  }
  b.shape(ellipse(-9.4, -39.6, 3.6, 3.1, 0.4), pawOf(fur), { ink: 1.3 });
  b.shape(ellipse(10, -39.8, 3.6, 3.1, -0.4), pawOf(fur), { ink: 1.3 });
}
/** An arm flung out and up, `s` to the left (-1) or right. */
function armOut(b: Brush, fur: number, s: 1 | -1, air: number) {
  const lift = air * 3;
  b.tubes([[curve([s * 9, -16.4], [s * 16, -19.6], [s * 20.6, -27.4 - lift]), 4.2]], fur);
  b.shape(ellipse(s * 21, -29.4 - lift, 3.5, 3.4), pawOf(fur), { ink: 1.3 });
}

const body = blob([-9, -20], [9.6, -20], [13.6, -10], [11, -2.4], [0, 0], [-11, -2.4], [-13.6, -10]);
const head = blob([1, -41], [10, -39.2], [15.6, -33], [16.4, -25.8], [12.8, -20], [4, -17.4], [-6, -17.6], [-13.6, -21.4], [-16, -28], [-13.4, -35.4], [-7, -39.8]);

function fromFront(b: Brush, p: Parts) {
  const { fur, kerchief, arms, air } = p;
  const dark = shade(fur, -0.36);
  const paw = pawOf(fur);
  b.shape(fluff(-15.6, -7.4, 7.2, 5.6, 6, 0.2, 0.3), dark);
  if (arms === 'down' || arms === 'think') b.shape(arm(11.6, -16.4, -0.5 - air * 0.7), fur, { ink: 1.4 });
  if (arms === 'wide') armOut(b, fur, 1, air);
  b.shape(body, fur, { inside: () => b.shape(ellipse(3.2, -8, 8.8, 8.4), CREAM, { ink: 0 }) });
  b.shape(ellipse(-5.8, -0.6 - air, 5.8, 3.2, -0.06), paw);
  b.shape(ellipse(6.6, -0.2 - air * 2.4, 6, 3.3, 0.05), paw);
  b.shape(poly([[-12.6, -20], [15.4, -20], [13.4, -14.6], [4, -4.8], [-9, -13.8]], 2.4), kerchief, {
    inside: () => { for (const [x, y] of [[-3.4, -13.8], [4, -10], [10.4, -13.6]] as const) b.dab(x, y, 1.5, CREAM); },
  });
  if (arms === 'up') armsUp(b, fur);
  if (arms === 'wide') armOut(b, fur, -1, air);
  b.shape(ellipse(-11, -36, 4.8, 5), dark, { inside: () => b.dab(-10.4, -35, 2.5, mix(0xffa58f, fur, 0.15)) });
  b.shape(ellipse(12.6, -36.8, 4.1, 4.6), dark);
  b.shape(head, fur, { ink: 1.7, inside: () => b.shape(ellipse(7.4, -23, 9.8, 6.4), CREAM, { ink: 0 }) });
  b.dab(-7, -24.6, 3.2, BLUSH, 2.2);
  if (arms === 'wide') {
    // Laughing, with its eyes shut.
    b.shape(blob([3.4, -22.8], [8.2, -21.8], [13, -23], [11.6, -18.8], [8, -17.6], [4.6, -18.8]), 0xa8394c, { ink: 1.2, flat: true });
    b.shape(rect(6, -22.8, 4.4, 3, 0.8), WHITE, { ink: 0.9, flat: true });
  } else {
    b.shape(rect(5.8, -22, 4.8, 4.2, 1), WHITE, { ink: 1.1, flat: true });
    b.line(line([8.2, -21.6], [8.2, -18.4]), { w: 0.9, taper: 0 });
    b.line(curve([2.4, -23.6], [4.8, -21.7], [8.2, -23.8], [11.4, -21.7], [13.8, -23.6]), { w: 1.4 });
  }
  b.shape(blob([4.6, -27.6], [8.2, -28.9], [11.8, -27.6], [10.4, -24.9], [8.2, -24], [6, -24.9]), NOSE, { ink: 1 });
  if (arms === 'wide') for (const [x, r] of [[-0.2, 3.2], [12.4, 2.6]] as const) b.line(curve([x - r, -29.6], [x, -33.4], [x + r, -29.6]), { w: 1.9 });
  else
    for (const [x, r] of [[0.4, 2.2], [12.6, 1.8]] as const) {
      b.dab(x, -31, r, INK, r * 1.4);
      // Lost ones look up at where the answer ought to be.
      if (arms === 'think') b.dab(x + 0.5, -32.6, 1.1, WHITE);
      else b.dab(x - 0.6, -32.4, 0.9, WHITE);
    }
  if (arms === 'up') pawsUp(b, p);
  else if (arms === 'down') b.shape(arm(-10.6, -16.4, 0.4 + air * 0.7), fur, { ink: 1.4 });
  else if (arms === 'think') {
    // Scratching its cheek.
    b.tubes([[curve([-10.4, -14.6], [-15.4, -16], [-12.6, -21.4]), 4.2]], fur);
    b.shape(ellipse(-11.6, -22.6, 3.4, 3.2), paw, { ink: 1.3 });
    for (const [x, y0] of [[-1, -37], [12.4, -36.6]] as const) b.line(curve([x - 2, y0 + 0.8], [x, y0], [x + 2.2, y0 + 1]), { w: 1.4 });
  }
  if (p.face === 'glasses') {
    const rim = (o: Outline) => b.line(o, { w: 1.5, taper: 0 });
    rim(ellipse(0.4, -31, 4.6, 4.8));
    rim(ellipse(13, -31, 3.7, 4.6));
    rim(line([5, -31.6], [9.3, -31.6]));
  } else if (p.face === 'moustache') {
    for (const s of [-1, 1]) b.shape(move(blob([0, -1.6], [4.6, -2], [8.4, 1.6], [4, 3], [0, 1.6]), 8.2 + s * 0.2, -23.4, s * 0.16, s, 1), PAPER, { ink: 1.2 });
    for (const [x, turn] of [[-0.6, -0.16], [13, 0.16]] as const) b.shape(ellipse(x, -36.2, 3.4, 1.5, turn), PAPER, { ink: 1.1, flat: true });
  } else if (p.face === 'daisy') daisy(b);
  if (p.hat) wear(b, p.hat, kerchief);
}

function fromBehind(b: Brush, p: Parts) {
  const { fur, kerchief, arms, air } = p;
  const dark = shade(fur, -0.36);
  const paw = pawOf(fur);
  b.shape(ellipse(-5, -0.8 - air * 2.4, 5.4, 3), paw);
  b.shape(ellipse(6.4, -1.4 - air, 5.2, 2.9), paw);
  if (arms === 'down' || arms === 'think') b.shape(arm(11.6, -16.4, -0.5 - air * 0.7), fur, { ink: 1.4 });
  if (arms === 'down') b.shape(arm(-11, -16.4, 0.4 + air * 0.7), fur, { ink: 1.4 });
  if (arms === 'wide') {
    armOut(b, fur, 1, air);
    armOut(b, fur, -1, air);
  }
  b.shape(body, fur);
  b.shape(fluff(-6.6, -6, 7.8, 6.2, 6, 0.2, 0.3), dark);
  if (arms === 'up') armsUp(b, fur);
  if (arms === 'think') b.tubes([[curve([-9, -16], [-17.6, -21.6], [-17.6, -30], [-9.4, -36.4]), 4.2]], fur);
  b.shape(ellipse(-11, -36, 4.8, 5), dark);
  b.shape(ellipse(12.2, -37, 4.4, 4.8), dark);
  b.shape(blob([12, -30.4], [18.4, -29], [20.8, -24.4], [18, -20], [12, -19]), CREAM, { ink: 1.4 });
  b.dab(19.2, -27.4, 1.7, NOSE, 1.5);
  if (p.face === 'moustache') b.shape(blob([14, -23], [20, -23.4], [23, -19.6], [17, -18.6], [13, -20]), PAPER, { ink: 1.2 });
  b.shape(head, fur, { ink: 1.7 });
  for (const [x, y] of [[-3, -35], [1.6, -36], [6, -34.6]] as const) b.line(line([x, y], [x + 0.3, y + 3.6]), { w: 1.5, colour: shade(fur, -0.5) });
  if (arms === 'up') pawsUp(b, p);
  if (arms === 'think') b.shape(ellipse(-7.6, -37, 3.5, 3.2), paw, { ink: 1.3 });
  b.shape(blob([-11, -20.6], [0, -17.8], [11.6, -20.2], [12.4, -16.8], [0, -13.8], [-11.6, -17]), kerchief);
  b.shape(blob([-0.6, -15.6], [-6.6, -12], [-7, -7.6], [-2.8, -8.8]), kerchief, { ink: 1.3 });
  b.shape(blob([0.6, -15.6], [4.8, -11.4], [3.8, -6.8], [0.2, -9]), kerchief, { ink: 1.3 });
  b.shape(ellipse(0, -15.8, 2.6, 2.4), kerchief, { ink: 1.3 });
  if (p.hat) wear(b, p.hat, kerchief);
}

function daisy(b: Brush) {
  for (let i = 0; i < 5; i++) b.shape(ellipse(-9 + 3.4 * Math.cos(i * 1.257), -37.4 + 3.4 * Math.sin(i * 1.257), 2.7), WHITE, { ink: 1.1, flat: true });
  b.shape(ellipse(-9, -37.4, 2.2), 0xffc533, { ink: 1, flat: true });
}

/** Hats sit the same way seen from the front and from behind. */
function wear(b: Brush, hat: Hat, kerchief: number) {
  const dome = blob([-13, -33.6], [-10.8, -39.6], [-4, -43], [4, -43.2], [10.8, -40.4], [14.2, -34.6], [7, -35.6], [0.4, -34.6], [-6, -35.2]);
  switch (hat) {
    case 'straw':
      b.shape(ellipse(0.4, -35.4, 17, 4.6), STRAW);
      b.shape(blob([-9, -36], [-8, -42.6], [0.4, -45], [8.8, -42.6], [9.8, -36], [0.4, -34]), STRAW, {
        inside: () => b.shape(blob([-12, -38.4], [0.4, -36.4], [12, -38.4], [12, -34], [0.4, -32], [-12, -34]), kerchief, { ink: 1.2 }),
      });
      return;
    case 'acorn':
      b.tubes([[line([1, -42], [2, -46]), 1.8]], 0x7a5230, 1.2);
      b.shape(dome, 0x9a6a3e);
      b.line(curve([-8.6, -38], [0.6, -40], [10, -38.6]), { w: 1.3, colour: 0x6e4526 });
      return;
    case 'bobble':
      b.shape(blob([-13, -34.6], [-11, -42], [-3, -47], [4, -47], [11.6, -42.4], [14, -35]), kerchief, {
        inside: () => { for (const x of [-7, 0.4, 7.8]) b.line(curve([x, -35], [x * 0.8, -42], [x * 0.3, -48]), { w: 1.2, colour: shade(kerchief, -0.4), taper: 0 }); },
      });
      b.shape(blob([-14, -36.4], [0.4, -39.4], [15, -36.8], [14.6, -32.6], [0.4, -35], [-13.6, -32.2]), CREAM);
      b.shape(fluff(0.6, -49, 4.6, 4.4, 7), CREAM);
      return;
    case 'beret':
      b.tubes([[line([-3, -45], [-3.6, -48.4]), 1.6]], kerchief, 1.2);
      b.shape(blob([-15.4, -37.6], [-12, -44], [-1, -46], [9, -43.4], [13, -37.4], [7, -34.8], [-6, -34.4]), kerchief);
      return;
    case 'sprig':
      // Fresh out of the hedge.
      b.tubes([[curve([1, -40], [1.4, -44], [3, -46.6]), 1.7]], 0x5f8f3a, 1.2);
      for (const [x, y, turn] of [[2.6, -45, 1.1], [1.4, -44, -0.8]] as const) b.shape(move(blob([0, 0], [-3.3, -3.2], [-3.2, -7.4], [0, -10.4], [3.2, -7.4], [3.3, -3.2]), x, y, turn, 0.92), 0x7fce48, { ink: 1.4 });
      return;
    case 'pillbox':
      b.shape(poly([[-9.4, -37], [-8.6, -46.4], [9, -47.4], [10.6, -37.8], [0.6, -35.8]], 2.4), kerchief);
      b.shape(ellipse(0.2, -46.8, 8.9, 2.5, -0.05), shade(kerchief, 0.3), { ink: 1.3 });
      b.line(curve([-9.2, -39.6], [0.6, -38.2], [10.4, -40.2]), { w: 1.9, colour: 0xffd24d, taper: 0 });
      return;
    case 'cap':
      b.shape(blob([-13.4, -35.6], [-14.6, -42.4], [-5, -47], [6, -47], [14.8, -42.6], [13.8, -36]), 0xf4f1fb, {
        inside: () => { for (const x of [-9, -3, 3, 9]) b.line(line([x, -34], [x * 1.2, -49]), { w: 1.7, colour: 0x6d86c9, taper: 0 }); },
      });
      b.shape(blob([-13.6, -38], [0.4, -40.4], [14.4, -38.4], [14, -34.8], [0.4, -36.4], [-13.4, -34.2]), kerchief, { ink: 1.3 });
      return;
    case 'helmet':
      b.shape(blob([-15.4, -32], [-14.6, -40.4], [-7, -46], [1, -47.4], [9.4, -45.8], [16, -39.6], [16.6, -32], [8, -34.8], [0.6, -35.4], [-7.4, -34.8]), 0xfff3d8, {
        gloss: true,
        inside: () => b.shape(poly([[-3.4, -50], [4.4, -50], [5.4, -34], [-4, -34]], 1), kerchief, { ink: 1.1 }),
      });
  }
}

/** What everyone who walks or rides casts on the ground, to be shown see-through. */
export const shadowSprite = (): Sprite => ({ name: 'shadow', box: [-16, -8, 16, 8], soft: true, draw: (b) => b.dab(0, 0, 14, SHADOW.color, 5.8) });

/** A thought over the head of a groundhog that has nowhere to go. */
export const puzzledSprite = (): Sprite => ({
  name: 'puzzled',
  box: [-11, -22, 12, 6],
  draw: (b) => {
    b.shape(blob([-7.6, -10.6], [-4.6, -17.6], [2, -19.4], [8, -15.8], [8.6, -9], [4.4, -4], [-1, -3], [-5, 2.4], [-5, -4.6]), PAPER, { ink: 1.5, flat: true });
    b.line(curve([-2.4, -13.4], [0.8, -16.4], [4, -13.4], [0.9, -9.6]), { w: 2.4, colour: 0xf4502f, taper: 0 });
    b.dab(0.8, -6.6, 1.5, 0xf4502f);
  },
});

/** Asleep in the doorway with a nightcap on, facing right (`side` 1) or left (-1). */
export function drawSleeper(b: Brush, x: number, y: number, home: number, player: number, side: 1 | -1) {
  const { fur, face } = lookOf(home);
  const colour = ownerColour(player);
  const put = (o: Outline) => move(o, x, y, 0.06 * side, side, 1);
  for (const s of [-1, 1]) b.shape(put(ellipse(s * 9.6, -5.4, 3.4, 3.6)), shade(fur, -0.36), { ink: 1.3 });
  b.shape(put(blob([0, -9.6], [8.4, -8], [12.2, -2.4], [11.4, 4], [5.8, 7.4], [-5.8, 7.4], [-11.4, 4], [-12.2, -2.4], [-8.4, -8])), fur, {
    inside: () => b.shape(put(ellipse(0, 4, 8.4, 5)), CREAM, { ink: 0 }),
  });
  for (const s of [-1, 1]) {
    b.line(put(curve([s * 8.6, -2.6], [s * 6, -0.6], [s * 3.4, -2.6])), { w: 1.6 });
    const [cheek] = put(line([s * 9, 2])).pts;
    b.dab(cheek![0], cheek![1], 2.2, BLUSH, 1.5);
  }
  b.shape(put(blob([-2.8, -0.6], [0, -1.6], [2.8, -0.6], [0, 2])), NOSE, { ink: 0.9 });
  if (face === 'moustache') for (const s of [-1, 1]) b.shape(put(blob([0, 1.6], [s * 3.6, 1.2], [s * 6.6, 4], [s * 3, 5.2], [0, 4])), PAPER, { ink: 1 });
  else b.line(put(curve([-3.4, 3.4], [-1.6, 4.4], [0, 2.8], [1.6, 4.4], [3.4, 3.4])), { w: 1.2 });
  b.shape(put(blob([-10, -6], [-8, -13], [-1, -17.6], [7, -17.4], [14, -12.6], [18, -4.6], [14.4, -3], [9.6, -8.4], [0, -6.4])), colour);
  b.shape(put(blob([-11, -7.4], [0, -10.2], [10.8, -7.6], [10.2, -3.8], [0, -6.4], [-10.6, -3.6])), CREAM, { ink: 1.3 });
  b.shape(put(fluff(16.4, -1.6, 3.8, 3.8, 6)), 0xffc93c, { ink: 1.2 });
}
