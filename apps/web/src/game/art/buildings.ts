/** Buildings, each standing on the middle of its footprint. */
import { INK, ownerColour, PAPER } from '../palette.ts';
import type { Sprite } from './bake.ts';
import { css, mix, shade, type Brush } from './brush.ts';
import { drawGood, goodColour } from './goods.ts';
import { heart } from './goods/kit.ts';
import { drawSleeper, looks } from './hogs.ts';
import { at, blob, both, curve, disc, drum, ellipse, fluff, hash, line, move, poly, rect, tiles, type Outline, type Pt } from './shapes.ts';

export const HILL = 0x8fd058;
const BUSH = 0x6cc04a;
const EARTH = 0xd19a62;
export const BRICK = 0xe8835a;
const STRAW = 0xf6d79c;
export const CREAM = 0xfff6e0;
export const GLASS = 0xbfe6f5;
export const LAMPLIGHT = 0xffd24d;
export const SUNNY = 0xffc93c;
const BLOOMS = [0xff7f9f, 0xffffff, 0xffd94f];
const RIBBONS = [0xff5f86, 0xffc93c, 0x3fb4ea, 0xff8748, 0x7ccf4f, 0xa97be6];

const flower = (b: Brush, x: number, y: number, colour: number, r = 2.6) => {
  for (let i = 0; i < 5; i++) b.shape(ellipse(x + r * Math.cos(i * 1.257 + 0.3), y + r * 0.9 * Math.sin(i * 1.257 + 0.3), r * 0.84), colour, { ink: 0.9, flat: true });
  b.dab(x, y, r * 0.66, SUNNY);
};
const tuft = (b: Brush, x: number, y: number, colour = 0x3f7d36) => {
  for (const [dx, up] of [[-2.6, 3.4], [0, 5], [2.6, 3.4]] as const) b.line(curve([x + dx * 0.4, y], [x + dx, y - up]), { w: 1.5, colour });
};
/** Which way (dx, dy) in tiles a rotation faces. */
const FACING = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

// ---------- burrow ----------

export function burrowSprite(player: number, night: boolean): Sprite {
  return { name: `burrow ${player} ${night}`, box: [-78, -112, 78, 44], draw: (b) => burrow(b, ownerColour(player), night) };
}

function burrow(b: Brush, colour: number, night: boolean) {
  // Two round bushes give the hill its ears.
  for (const s of [-1, 1]) b.shape(ellipse(s * 37, -60, 14, 14.6), BUSH, { ink: 1.8, inside: () => b.shape(ellipse(s * 37.6, -57.6, 7.6, 8.6), 0xffa9b8, { ink: 0 }) });
  b.shape(rect(-15, -90, 19, 34, 2), BRICK, { ink: 1.8 });
  b.shape(rect(-18.4, -94, 25.8, 9, 3), shade(BRICK, 0.35), { ink: 1.8 });
  b.line(line([22, -60], [22, -103]), { w: 3, taper: 0 });
  b.shape(blob([23.4, -103], [33, -104.6], [42, -99.4], [50, -100], [43.4, -93], [47, -86.4], [34, -87.6], [23.4, -86]), colour, { ink: 1.7 });
  b.shape(both([0, -67], [31, -60], [53, -43], [65, -20], [68, 3], [55, 21], [28, 31.4], [0, 34.4]), HILL, { ink: 2.2 });
  tuft(b, -22, -46);
  tuft(b, 18, -52);
  tuft(b, -56, 14);
  tuft(b, 55, 15);
  [[-38, -38], [-4, -52], [36, -40]].forEach(([x, y], i) => flower(b, x!, y!, BLOOMS[i]!, 3.2));
  // The round front door, in the player's colour.
  b.shape(ellipse(0, 7, 25.6, 26), STRAW, { ink: 1.9 });
  b.shape(ellipse(0, 8.2, 19, 19.6), colour, { ink: 1.7 });
  for (const s of [-1, 1]) b.line(line([s * 7.6, 13], [s * 7.6, 24]), { w: 1.4 });
  b.shape(ellipse(0, 0.6, 7, 6.6), night ? LAMPLIGHT : GLASS, { ink: 1.5, flat: night });
  b.line(line([0, -5.6], [0, 6.8]), { w: 1.3, taper: 0 });
  b.shape(ellipse(12.4, 11, 2.3), SUNNY, { ink: 1.2, flat: true });
  // Windows set wide, like eyes, over boxes of flowers.
  for (const s of [-1, 1]) {
    const x = s * 43;
    b.shape(ellipse(x, -14, 12.4, 13), STRAW, { ink: 1.7 });
    b.shape(ellipse(x, -14, 8.4, 9), night ? LAMPLIGHT : GLASS, { ink: 1.4, flat: night, gloss: !night });
    b.line(line([x, -23], [x, -5]), { w: 1.4, taper: 0 });
    b.shape(rect(x - 12.4, -4.6, 24.8, 7, 2), 0xb8733f, { ink: 1.5 });
    BLOOMS.forEach((c, i) => flower(b, x - 7.6 + i * 7.6, -6, c, 2.5));
  }
}

// ---------- groundhog hole ----------

/** Who lives in a hole: one groundhog, twins, or a hauler who carries two goods. */
export type Household = 'single' | 'twins' | 'hauler';

/** A mound with its door on the side the groundhog leaves by, and a sign pointing the way. `home` picks who sleeps there. */
export function holeSprite(player: number, rot: number, home: number, night: boolean, who: Household = 'single'): Sprite {
  return {
    name: `hole ${who} ${player} ${rot} ${night ? home % looks.length : ''}`,
    box: [-36, -47, 36, 16],
    draw: (b) => hole(b, rot, player, night ? home : null, who),
  };
}

/** The arrow on a signpost, pointing the way out: one head for every groundhog that comes. */
export function arrowSign(b: Brush, rot: number, y: number, colour: number, heads: 1 | 2 = 1) {
  const [dx, dy] = FACING[rot & 3]!;
  const [ex, ey] = at(dx, dy);
  const arrow: Pt[] =
    heads === 1
      ? [[-9.6, -3.8], [1, -3.8], [1, -8.4], [12, 0], [1, 8.4], [1, 3.8], [-9.6, 3.8]]
      : [[-12, -3.6], [-5, -3.6], [-5, -8.2], [2.6, -2.6], [2.6, -8.2], [13.4, 0], [2.6, 8.2], [2.6, 2.6], [-5, 8.2], [-5, 3.6], [-12, 3.6]];
  b.shape(move(poly(arrow, heads === 1 ? 1.6 : 1.3), 0, y, Math.atan2(ey, ex)), colour, { ink: 1.5 });
}

function hole(b: Brush, rot: number, player: number, sleeper: number | null, who: Household) {
  const colour = ownerColour(player);
  const [dx, dy] = FACING[rot & 3]!;
  const [ex, ey] = at(dx, dy);
  const side = ex > 0 ? 1 : -1;
  const towardsUs = ey > 0;
  const mat = () => {
    const spot = (u: number, v: number) => [dx * u + dy * v, dy * u + dx * v] as const;
    b.shape(tiles([spot(0.2, -0.2), spot(0.56, -0.2), spot(0.56, 0.2), spot(0.2, 0.2)], 2), colour, { ink: 1.4 });
  };
  const doze = (x: number, y: number, other = 0) => sleeper !== null && drawSleeper(b, x, y, sleeper + other, player, side);
  if (!towardsUs) {
    mat();
    doze(side * 10, -19);
  }
  if (who === 'twins') {
    // The other one's room, up the hill.
    const upstairs = (o: Outline) => move(o, -side * 12.4, -8, 0, 0.84);
    b.shape(upstairs(both([0, -19], [11.4, -17], [20, -9.6], [23.4, 1.6], [15, 9.4], [0, 12])), EARTH, {
      ink: 1.8,
      inside: () => b.shape(upstairs(both([0, -24], [16, -20], [26, -8], [19, -5], [13, -9.4], [6.6, -5], [0, -9.4])), HILL, { ink: 1.5 }),
    });
    b.shape(ellipse(-side * 25.6, -4.6, 3.4, 3.8), sleeper === null ? GLASS : LAMPLIGHT, { ink: 1.5 });
  }
  b.shape(both([0, -19], [11.4, -17], [20, -9.6], [23.4, 1.6], [15, 9.4], [0, 12]), EARTH, {
    ink: 1.8,
    inside: () => b.shape(both([0, -24], [16, -20], [26, -8], [19, -5], [13, -9.4], [6.6, -5], [0, -9.4]), HILL, { ink: 1.5 }),
  });
  if (towardsUs) {
    b.shape(ellipse(side * 8.6, 0.4, 10, 9.8), STRAW, { ink: 1.6 });
    b.shape(ellipse(side * 9, 1, 6.6, 6.8), 0x4a2a32, { ink: 1, flat: true });
    mat();
    doze(side * 11, 1);
  } else b.shape(ellipse(-side * 8, 0.4, 4.6, 4.8), sleeper === null ? GLASS : LAMPLIGHT, { ink: 1.6 });
  if (who === 'hauler') {
    // Parcels piled up at the door.
    const parcel = (x: number, y: number, w: number, h: number, paint: number) =>
      b.shape(rect(x - w / 2, y - h, w, h, 1.8), paint, { ink: 1.5, inside: () => b.shape(rect(x - 1.8, y - h - 2, 3.6, h + 4), CREAM, { ink: 0, flat: true }) });
    parcel(-side * 17, 11, 16, 12.4, 0xe0a060);
    parcel(-side * 18, -1.6, 11.4, 9, colour);
  }
  b.tubes([[line([0, -15], [0, -31]), 2.6]], 0xd9a066, 1.3);
  arrowSign(b, rot, -34.6, colour, who === 'twins' ? 2 : 1);
}

// ---------- workshops ----------

const BOARD = 0.11;
/** What each product paints its workshop's roof. */
const roofColour = (makes: string | null) => (makes ? mix(goodColour(makes), 0xffffff, 0.16) : 0xd9cfc4);

export interface WorkshopPlan {
  w: number;
  h: number;
  roles: readonly string[];
}
/** Middle of a footprint tile, in tiles from the middle of the building; dishes huddle in a little from the edge. */
export function dishAt({ w, h }: WorkshopPlan, i: number): Pt {
  const pull = w === 3 ? 0.94 : 0.96;
  return [((i % w) + 0.5 - w / 2) * pull, (Math.floor(i / w) + 0.5 - h / 2) * pull];
}
/** Where a good rests in the dish on tile `i`, in px from the middle of the building. */
export function dishRest(plan: WorkshopPlan, i: number): Pt {
  const [x, y] = at(...dishAt(plan, i), BOARD);
  return [x, y - (plan.roles[i] === 'out' ? 7.4 : 4)];
}

/** The floor of a workshop with a dish for every good it takes (blue) and the one it hands out (sunny). */
export function boardSprite(plan: WorkshopPlan, player: number): Sprite {
  const big = plan.w === 3;
  return {
    name: `board ${plan.w}x${plan.h} ${plan.roles.join()} ${player}`,
    box: big ? [-102, -58, 102, 62] : [-70, -42, 70, 46],
    draw: (b) => board(b, plan, ownerColour(player)),
  };
}

function board(b: Brush, plan: WorkshopPlan, colour: number) {
  const u = plan.w / 2 - 0.05;
  const v = plan.h / 2 - 0.05;
  b.shape(tiles([[-u, v, BOARD], [u, v, BOARD], [u, v, -0.06], [-u, v, -0.06]], 1.5), shade(colour, -0.16), { ink: 1.8, flat: true });
  b.shape(tiles([[u, v, BOARD], [u, -v, BOARD], [u, -v, -0.06], [u, v, -0.06]], 1.5), shade(colour, -0.4), { ink: 1.8, flat: true });
  b.shape(tiles([[-u, -v, BOARD], [u, -v, BOARD], [u, v, BOARD], [-u, v, BOARD]], 4), 0xfbe2b0, {
    ink: 1.8,
    inside: () => { for (let i = 1; i < plan.w * 2; i++) b.line({ pts: [at(-u, -v + (v * i) / plan.w, BOARD), at(u, -v + (v * i) / plan.w, BOARD)], closed: false }, { w: 1.1, colour: 0xe0b878, taper: 0 }); },
  });
  plan.roles.forEach((role, i) => {
    const [x, y] = at(...dishAt(plan, i), BOARD);
    if (role === 'in') {
      b.shape(blob([x - 13, y - 5], [x - 9, y + 2.6], [x, y + 4.8], [x + 9, y + 2.6], [x + 13, y - 5]), 0x3d8fd0, { ink: 1.6 });
      b.shape(ellipse(x, y - 5, 13.2, 6.6), 0x9fdcfa, { ink: 1.6 });
      b.shape(ellipse(x, y - 4.4, 8.8, 4), 0x5fb2e4, { ink: 0, flat: true });
    } else if (role === 'out') {
      b.shape(drum(x, y, 0, 0.14, 0.18, 0.2), 0xe0953a, { ink: 1.6 });
      b.shape(fluff(x, y - 8, 16.4, 8.4, 9, 0.16), SUNNY, { ink: 1.6 });
      b.shape(ellipse(x, y - 8.2, 9.6, 4.6), 0xfff3c4, { ink: 1.2, flat: true });
    }
  });
}

/**
 * The cottage or toadstool in the middle of a workshop, low enough to see the far dish over it, and a signpost
 * with what it makes, planted where no good can cover it.
 */
export function kitchenSprite(plan: WorkshopPlan, makes: string | null, night: boolean): Sprite {
  const big = plan.w === 3;
  /** A thrifty workshop makes do with two goods, and with a tent. */
  const thrifty = plan.roles.filter((role) => role === 'in').length === 2;
  return {
    name: `kitchen ${big} ${thrifty} ${makes} ${night}`,
    box: big ? [-34, -76, 40, 16] : [-26, -66, 34, 8],
    draw: (b) =>
      b.at(0, at(0, 0, BOARD)[1], 0, 1, () => {
        if (big) signpost(b, 22, -17, -55, 12.6, makes);
        else signpost(b, 17, -12, -45, 11.4, makes);
        (big ? cottage : thrifty ? tent : toadstool)(b, makes, night);
      }),
  };
}

function signpost(b: Brush, x: number, foot: number, y: number, r: number, makes: string | null) {
  b.tubes([[line([x, foot], [x, y]), 2.6]], 0xd9a066, 1.3);
  b.shape(ellipse(x, y, r), PAPER, { ink: 1.7, flat: true });
  if (makes) b.at(x, y + r * 0.62, 0, r / 13, () => drawGood(b, makes));
  else {
    // Nothing chosen to make yet.
    b.line(curve([x - r * 0.34, y - r * 0.3], [x, y - r * 0.6], [x + r * 0.36, y - r * 0.24], [x, y + r * 0.16]), { w: 2.6, colour: 0xf0523f, taper: 0 });
    b.dab(x, y + r * 0.56, 1.7, 0xf0523f);
  }
}

function cottage(b: Brush, makes: string | null, night: boolean) {
  b.shape(rect(-20, -31, 9.6, 18, 1.6), BRICK, { ink: 1.5 });
  b.shape(rect(-22, -33.6, 13.6, 5.6, 2), shade(BRICK, 0.35), { ink: 1.5 });
  b.shape(both([0, -14], [21, -13], [22, -4], [19, 4], [10, 8.4], [0, 9.6]), CREAM, { ink: 1.7 });
  b.shape(both([0, -25.4], [13, -23.6], [23.6, -16], [29.4, -7.4], [23, -2.8], [17, -5.8], [10.6, -1.6], [5, -4.6], [0, -1.8]), roofColour(makes), { ink: 1.8 });
  b.shape(both([0, -1.4], [4.8, 0.6], [5.4, 8], [0, 9.2]), 0xb8733f, { ink: 1.4 });
  for (const s of [-1, 1]) b.shape(rect(s * 13.4 - 3.2, -1.4, 6.4, 6, 2), night ? LAMPLIGHT : GLASS, { ink: 1.3, flat: night });
}

function toadstool(b: Brush, makes: string | null, night: boolean) {
  b.shape(both([0, -9], [8.6, -8], [9.4, -1], [7, 3.4], [0, 5]), night ? 0xffe7a8 : CREAM, { ink: 1.6 });
  b.shape(both([0, -20.6], [11, -18.4], [18, -11.6], [18.6, -6.4], [10, -4.6], [0, -3.8]), roofColour(makes), {
    ink: 1.8,
    inside: () => { for (const [x, y, r] of [[-9.6, -12, 2.8], [7, -14.6, 2.8], [12.8, -8.4, 2]] as const) b.dab(x, y, r, PAPER, r * 0.8); },
  });
}

function tent(b: Brush, makes: string | null, night: boolean) {
  const cloth = roofColour(makes);
  b.tubes([[line([-3.4, -24], [1.6, -18]), 1.8], [line([3.4, -24], [-1.6, -18]), 1.8]], 0xd9a066, 1.2);
  b.shape(poly([[0, -21], [18.4, 1], [6, 5.6], [-6, 5.6], [-18.4, 1]], 2.4), cloth, { ink: 1.8 });
  b.shape(poly([[0, -12], [6.4, 5.4], [-6.4, 5.4]], 1.4), night ? LAMPLIGHT : shade(cloth, -0.62), { ink: 1.4, flat: true });
  // Mended, and mended again.
  for (const [x, y, turn, paint] of [[-9.6, -3.6, 0.5, SUNNY], [8.8, -6.6, -0.5, 0x7cc6f2]] as const) {
    b.shape(move(rect(-3, -3, 6, 6, 0.8), x, y, turn), paint, { ink: 1.1, flat: true });
    for (const [u, v] of [[-3.2, 0], [3.2, 0], [0, -3.2], [0, 3.2]] as const) b.line(move(u ? line([u - 1.2, v], [u + 1.2, v]) : line([u, v - 1.2], [u, v + 1.2]), x, y, turn), { w: 1, taper: 0 });
  }
}

/** A pot of flowers, on the workshop tiles where nothing happens. */
export function planterSprite(): Sprite {
  return {
    name: 'planter',
    box: [-18, -34, 18, 8],
    draw: (b) =>
      b.at(0, at(0, 0, BOARD)[1], 0, 1, () => {
        b.shape(poly([[-9, -10], [9, -10], [6.8, 1.6], [-6.8, 1.6]], 2), BRICK, { ink: 1.6 });
        b.shape(fluff(0, -14.6, 12.6, 8.6, 7, 0.16), BUSH, { ink: 1.6 });
        [[-5.4, -14.4], [5.2, -13.6], [0, -19]].forEach(([x, y], i) => flower(b, x!, y!, BLOOMS[i]!, 2.5));
      }),
  };
}

// ---------- maypole ----------

/** A giant paintbrush: raising one lets the colour flood in around it. */
export function maypoleSprite(player: number): Sprite {
  return { name: `maypole ${player}`, box: [-42, -126, 42, 24], draw: (b) => maypole(b, ownerColour(player)) };
}

/** The grand one: a gilded brush on a flowery stage, with twice the ribbons and a crown of flowers. */
export function bigMaypoleSprite(player: number): Sprite {
  return { name: `big maypole ${player}`, box: [-54, -186, 54, 34], draw: (b) => bigMaypole(b, ownerColour(player)) };
}

function bigMaypole(b: Brush, colour: number) {
  const GOLD = 0xffc62e;
  // A round stage in two steps, the lower one in the player's colour.
  b.shape(drum(0, 0, -0.1, 0.12, 0.66), shade(colour, 0.12), { ink: 1.9 });
  b.shape(disc(0, 0, 0.12, 0.66), CREAM, { ink: 1.7 });
  b.shape(drum(0, 0, 0.12, 0.34, 0.42), 0xb77a4a, { ink: 1.7 });
  b.shape(disc(0, 0, 0.34, 0.42), 0xe0a86c, { ink: 1.6 });
  const top = -112;
  const ribbon = (i: number) => {
    const a = (i + 0.5) * (Math.PI / 5);
    const [x, y] = [Math.cos(a) * 42, Math.sin(a) * 18];
    const sway = i % 2 ? 3.4 : -3.4;
    const mid: Pt[] = [[x * 0.3, top + 6 + y * 0.3], [x * 0.62, top + 20 + y * 0.3], [x * 0.74 + sway, -62 + y * 0.5], [x * 0.96, -26 + y * 0.8], [x - sway, y - 2]];
    const edge = (s: number) => curve(...mid.map(([u, v], j): Pt => [u + s * (1.6 + j * 0.4), v + (s > 0 ? 0.6 : 0)])).pts;
    b.shape({ pts: [...edge(-1), ...[...edge(1)].reverse()], closed: true }, RIBBONS[i % 6]!, { ink: 1.3 });
  };
  // Ribbons 5 to 9 hang behind the handle.
  for (const i of [5, 6, 7, 8, 9]) ribbon(i);
  // The handle, with a white stripe winding up it.
  b.shape(both([0, top], [5, top], [4.8, -70], [6.2, -34], [5.4, -10], [0, -8]), colour, {
    ink: 1.9,
    inside: () => {
      for (let y = -4; y > top; y -= 17) b.shape(poly([[-9, y], [9, y - 9], [9, y - 16], [-9, y - 7]]), 0xffffff, { ink: 0, flat: true });
    },
  });
  // Gold ferrule with a jewel, and the brush, dipped in paint.
  b.shape(rect(-9.6, top - 24, 19.2, 24, 2), GOLD, { ink: 1.8 });
  for (const y of [-19, -5]) b.line(line([-9, top + y], [9, top + y]), { w: 1.4, taper: 0 });
  const bristles = top - 23.6;
  b.shape(blob([-9.6, bristles], [-18, bristles - 13], [-15.6, bristles - 28], [-3.6, bristles - 34], [6, bristles - 46], [8.8, bristles - 33], [17, bristles - 26], [18, bristles - 13], [9.6, bristles]), 0xf0cf98, {
    ink: 2,
    inside: () => b.shape(blob([-23, bristles - 19], [-19, bristles - 41], [7, bristles - 54], [25, bristles - 36], [23, bristles - 17], [13, bristles - 25], [5.4, bristles - 16], [-2, bristles - 24], [-10, bristles - 15]), colour, { ink: 1.6 }),
  });
  b.shape(move(ellipse(0, 0, 2.8, 6.2), -7, bristles - 28, 0.5), 0xffffff, { ink: 0, flat: true });
  b.shape(poly([[0, top - 18], [5, top - 12], [0, top - 6], [-5, top - 12]], 0.8), PAPER, { ink: 1.3 });
  for (const i of [0, 1, 2, 3, 4]) ribbon(i);
  // The crown of leaves and flowers that the ribbons hang from.
  b.shape(fluff(0, top + 6, 21, 9, 11, 0.16), BUSH, { ink: 1.8 });
  [[-14.6, 4.4], [-5.2, 8.4], [5.2, 8.4], [14.6, 4.4]].forEach(([x, y], i) => flower(b, x!, top + y!, [...BLOOMS, 0xa97be6][i]!, 3.5));
  // Posies round the front of the stage.
  [0.35, 0.95, 1.57, 2.19, 2.79].forEach((a, i) => flower(b, Math.cos(a) * 28.4, 2 + Math.sin(a) * 14.2, BLOOMS[i % 3]!, 3));
}

function maypole(b: Brush, colour: number) {
  b.shape(disc(0, 0, 0, 0.4), 0xb77a4a, { ink: 1.7 });
  const ribbon = (i: number) => {
    const a = i * (Math.PI / 3) + 0.35;
    const [x, y] = [Math.cos(a) * 32, Math.sin(a) * 14];
    const sway = i % 2 ? 3 : -3;
    const mid: Pt[] = [[0, -66], [x * 0.5, -57], [x * 0.64 + sway, -38 + y * 0.3], [x * 0.94, -16 + y * 0.7], [x - sway, y]];
    const left = curve(...mid.map(([u, v], j): Pt => [u - 1.4 - j * 0.35, v])).pts;
    const right = curve(...mid.map(([u, v], j): Pt => [u + 1.4 + j * 0.35, v + 0.6])).pts;
    b.shape({ pts: [...left, ...[...right].reverse()], closed: true }, RIBBONS[i]!, { ink: 1.3 });
  };
  // Ribbons 3 to 5 hang behind the handle.
  for (const i of [3, 4, 5]) ribbon(i);
  b.shape(both([0, -64], [4, -64], [3.6, -46], [4.6, -22], [3.4, 1], [0, 2.4]), colour, { ink: 1.8 });
  b.line(line([-1.6, -12], [-1.4, -46]), { w: 1.7, colour: 0xffffff });
  b.shape(rect(-7, -78, 14, 16, 1.6), 0xcfd3e2, { ink: 1.7 });
  b.line(line([-6.6, -71], [6.6, -71]), { w: 1.4, taper: 0 });
  b.shape(blob([-7, -77.6], [-13.4, -87.6], [-11.4, -99], [-2.6, -108], [4.4, -119], [6.4, -108], [12.4, -98], [13.2, -87.6], [7, -77.6]), 0xf0cf98, {
    ink: 1.9,
    inside: () => b.shape(blob([-17, -92], [-14, -108], [5, -126], [18, -104], [17, -90], [9.6, -96], [4, -89.4], [-1.6, -95], [-7.6, -88.6]), colour, { ink: 1.5 }),
  });
  b.shape(move(ellipse(0, 0, 2.2, 4.8), -5.2, -99.6, 0.5), 0xffffff, { ink: 0, flat: true });
  for (const i of [0, 1, 2]) ribbon(i);
  for (const s of [-1, 1]) b.shape(move(heart, 0, -65, s * 1.5, 1.24), PAPER, { ink: 1.3 });
  b.shape(ellipse(0, -65, 3), SUNNY, { ink: 1.2, flat: true });
}

// ---------- night ----------

/** Lamplight spilling from a window. */
export const glowSprite = (): Sprite => ({
  name: 'glow',
  box: [-26, -26, 26, 26],
  soft: true,
  draw: ({ ctx }) => {
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    light.addColorStop(0, css(0xffc860, 0.6));
    light.addColorStop(0.4, css(0xffb450, 0.25));
    light.addColorStop(1, css(0xffaa50, 0));
    ctx.fillStyle = light;
    ctx.fillRect(-26, -26, 52, 52);
  },
});

/** The Zs over a sleeping groundhog. */
export const snoozeSprite = (): Sprite => ({
  name: 'snooze',
  box: [-10, -34, 26, 6],
  draw: (b) => {
    for (const [x, y, size] of [[-3, 0, 2.6], [5, -9, 3.6], [14.6, -21, 4.8]] as const) b.line(line([x - size, y - size], [x + size, y - size], [x - size, y + size], [x + size, y + size]), { w: size * 0.72, colour: PAPER, taper: 0 });
  },
});

// ---------- altars ----------

export interface AltarState {
  def: string;
  /** Frozen altars take nothing yet. */
  melted: boolean;
  /** One entry for every good wanted, in order: what it is and whether it is there yet. */
  offerings: ReadonlyArray<{ good: string; given: boolean }>;
}

const altarName = ({ def, melted, offerings }: AltarState) => `${def} ${melted} ${offerings.map((o) => `${o.good}${o.given ? '+' : '-'}`).join()}`;
const altarPencil = { line: 0xa8874c, light: 0xfaf0d6, dark: 0xe2c98c };
const isDone = (a: AltarState) => a.melted && a.offerings.every((o) => o.given);

/** The altar's open paintbox: a pan of paint for every good it wants, filled in as they arrive. */
export function paintboxSprite(a: AltarState): Sprite {
  return {
    name: `paintbox ${altarName(a)}`,
    box: [-118, -66, 118, 72],
    pencil: a.melted ? undefined : altarPencil,
    under: isDone(a) ? splash : undefined,
    draw: (b) => paintbox(b, a),
  };
}

const splash = (b: Brush) => {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.2 * hash(i, 71);
    const far = 0.94 + 0.2 * hash(i, 72);
    b.shape(fluff(Math.cos(a) * 88 * far, Math.sin(a) * 46 * far + 2, 7 + 7 * hash(i, 73), 4 + 4 * hash(i, 73), 5, 0.2, i), RIBBONS[i % 6]!, { ink: 0 });
  }
};

function paintbox(b: Brush, a: AltarState) {
  const k = 1.42;
  const z = 0.14;
  const done = isDone(a);
  b.shape(tiles([[-k, k, z], [k, k, z], [k, k, -0.06], [-k, k, -0.06]], 1.5), done ? 0xf59a3c : 0x9aa0bd, { ink: 1.8, flat: true });
  b.shape(tiles([[k, k, z], [k, -k, z], [k, -k, -0.06], [k, k, -0.06]], 1.5), done ? 0xe07a35 : 0x7f84a6, { ink: 1.8, flat: true });
  b.shape(tiles([[-k, -k, z], [k, -k, z], [k, k, z], [-k, k, z]], 5), done ? 0xffd15c : 0xeeecf5, { ink: 1.9 });
  b.shape(tiles([[-1.22, -1.22, z], [0.84, -1.22, z], [0.84, 0.84, z], [-1.22, 0.84, z]], 5), PAPER, { ink: 1.5, flat: true });
  // The pans run along the two front edges.
  const n = a.offerings.length;
  const half = Math.ceil(n / 2);
  a.offerings.forEach(({ good, given }, i) => {
    const left = i < half;
    const count = left ? half : n - half;
    const along = -1.02 + (2.04 * ((left ? i : i - half) + 0.5)) / count;
    const len = Math.min(0.2, 0.9 / count);
    const wide = 0.18;
    const [x, y] = left ? [along, 1.13] : [1.13, along];
    const [rx, ry] = left ? [len, wide] : [wide, len];
    const pan = tiles([[x - rx, y - ry, z], [x + rx, y - ry, z], [x + rx, y + ry, z], [x - rx, y + ry, z]], 2);
    b.shape(pan, given ? goodColour(good) : PAPER, { ink: 1.4, flat: !given, gloss: given });
    if (!given && a.melted) b.dab(...at(x, y, z), 2.6, goodColour(good), 1.6);
  });
}

/** The standing stone on an altar: a groundhog that is coloured in part by part as offerings arrive. */
export function statueSprite(a: AltarState): Sprite {
  return {
    name: `statue ${altarName(a)}`,
    box: [-40, -112, 40, 24],
    pencil: a.melted ? undefined : altarPencil,
    draw: (b) => {
      const twins = a.def === 'twin_altar';
      b.shape(drum(0, 0, 0.14, 0.3, 0.52, 0.48), isDone(a) ? 0x3fb4ea : 0xcfcbe0, { ink: 1.7 });
      b.shape(disc(0, 0, 0.3, 0.48), isDone(a) ? 0x86d6f7 : 0xeae7f2, { ink: 1.6 });
      const [, y] = at(0, 0, 0.3);
      if (twins) {
        b.at(-10.4, y - 1.4, 0, 0.72, () => statue(b, a));
        b.at(10.4, y + 2, 0, 0.72, () => statue(b, a));
      } else b.at(0, y + 1, 0, 0.98, () => statue(b, a));
    },
  };
}

function statue(b: Brush, a: AltarState) {
  const given = a.offerings.filter((o) => o.given).length;
  const done = isDone(a);
  const parts = 8;
  const painted = a.melted ? Math.floor((given / a.offerings.length) * parts) : 0;
  let part = 0;
  /** The next part of the stone, bare until enough has been given. */
  const stone = (shapes: Outline[], colour: number, ink = 1.7) => {
    const bare = part++ >= painted;
    for (const o of shapes) b.shape(o, bare ? PAPER : colour, { ink, inkColour: bare && a.melted ? 0x77738f : INK, flat: bare });
  };
  const pair = (o: Outline) => [o, move(o, 0, 0, 0, -1, 1)];
  stone(pair(ellipse(10.6, -1.4, 9.4, 4.8, -0.06)), 0x8f5543);
  stone([both([0, -38], [11, -38], [19, -27], [21.4, -14], [16, -3], [0, 0])], 0xd18c4c);
  stone([ellipse(0, -15.6, 12.4, 12)], CREAM, 1.3);
  stone(pair(move(ellipse(0, 0, 6, 9.4), 17.6, -20.4, 0.5)), 0xd18c4c);
  stone(pair(ellipse(16, -63, 6.6, 6.8)), 0xa9683a);
  stone([both([0, -71], [12, -68.4], [20, -60], [22, -48.6], [17, -39], [0, -34])], 0xd18c4c, 1.8);
  stone([ellipse(0, -44.6, 13.4, 8.6)], CREAM, 1.3);
  b.shape(rect(-3.4, -43.4, 6.8, 6.4, 1.2), 0xffffff, { ink: 1.3, flat: true });
  b.line(line([0, -43], [0, -37.6]), { w: 1.1, taper: 0 });
  b.line(curve([-8, -45.6], [-4, -43], [0, -46.4], [4, -43], [8, -45.6]), { w: 1.6 });
  stone([both([0, -54.6], [4.8, -53], [3, -49], [0, -47.2])], 0x8a3f52, 1.3);
  for (const s of [-1, 1]) {
    if (!a.melted) b.line(curve([s * 13, -56], [s * 9.6, -53.6], [s * 6.2, -56]), { w: 1.8 });
    else if (done) b.line(curve([s * 13.6, -55], [s * 10, -59.4], [s * 6.4, -55]), { w: 2.2 });
    else {
      b.dab(s * 9.8, -57, 2.6, INK, 3.5);
      b.dab(s * 9.8 - 0.8, -58.6, 1.1, 0xffffff);
    }
    if (done) b.dab(s * 15.8, -49, 3.4, 0xff8478, 2.3);
  }
  if (done) [[-14, -66], [-7.4, -71], [0, -72.6], [7.4, -71], [14, -66]].forEach(([x, y], i) => flower(b, x!, y!, [0xff6f93, 0xffffff, 0xff8f4a, 0xffffff, 0xb58bf0][i]!, 3.6));
}
