/** The colours of the drawn world (RULES §10): bright watercolours on cream paper, outlined in plum ink. */
export const INK = 0x4a2f45;
export const PAPER = 0xfffcf4;

/** Each player's own colour: neckerchiefs, doors, mats, signs and maypoles. Eight that colour-blind players can tell apart too. */
export const ownerColours = [0xf4502f, 0x3a6fd0, 0xffbe2e, 0xaa6af2, 0x52e0d4, 0xf08fbc, 0x429a5a, 0x40386e];
export const ownerColour = (player: number) => ownerColours[player % ownerColours.length]!;

/** Soft violet shadows, falling away from the light at the upper left. */
export const SHADOW = { color: 0x3d3a8c, alpha: 0.24 };

/** Marks over the map, and the light of the night. */
export const colours = {
  selected: 0xffd83d,
  /** Tiles of a planned building: those that take a good, that hand one out, any other, and those it cannot have. */
  input: 0x6fc3f2,
  output: 0xffd24d,
  free: 0xffffff,
  bad: 0xf0523f,
  badTint: 0xffa79b,
  nightGround: 0xc4d1f0,
  night: 0xb4bdf6,
};

/**
 * Resources on frozen ground are drawn in one coloured pencil each: the colour of what they give, kept pale so
 * they never compete with anything alive, but far enough apart to tell at a glance (RULES §10).
 */
export const frozenPencils: Record<string, { line: number; light: number; dark: number }> = {
  shrub: { line: 0xa0764b, light: 0xf6e6cd, dark: 0xc99a6a },
  rock: { line: 0x6b6f88, light: 0xe2e3ec, dark: 0x9195aa },
  puddle: { line: 0x5a99c8, light: 0xdff4ff, dark: 0x9cd6f6 },
  clover_patch: { line: 0x5f9d5f, light: 0xe0f4d4, dark: 0x9ccb8c },
  vein: { line: 0xa06fbb, light: 0xf9ebfb, dark: 0xcb9fdf },
};

/** Each player's land: its grass, the paint gathered at its edge, the line around it and the blades growing on it. */
export const meadows = [
  { grass: 0xbdea70, edge: 0xa2d75a, line: 0x5b9a45, blade: 0x549640 },
  { grass: 0x8fead0, edge: 0x6fd5b9, line: 0x3b9787, blade: 0x37907f },
  { grass: 0xf5ec86, edge: 0xe2d25c, line: 0xa58b34, blade: 0xa38a33 },
  { grass: 0xd0b8f5, edge: 0xb79fe6, line: 0x7b62b8, blade: 0x7d64ba },
  { grass: 0xc2e3ff, edge: 0xa2cdf2, line: 0x4f86b8, blade: 0x5a8fc0 },
  { grass: 0xf8adb9, edge: 0xe98ea0, line: 0xb0526c, blade: 0xb75c74 },
  { grass: 0x84be72, edge: 0x6aa95c, line: 0x37753f, blade: 0x37753f },
  { grass: 0xeebc92, edge: 0xdaa074, line: 0x9a6238, blade: 0x9c663c },
];
export const meadow = (player: number) => meadows[player % meadows.length]!;
