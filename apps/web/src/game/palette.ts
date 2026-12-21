/**
 * Placeholder colours until the art pass. The intended style (RULES §10) is simple, friendly cartoon line
 * art in 3D isometric: flat fills with a dark ink outline.
 */
export const INK = 0x4a3426;

export const colours = {
  sky: 0xcfe3f2,
  snow: 0xeef4fa,
  snowEdge: 0xd8e4ef,
  grass: 0x9ccc65,
  grassAlt: 0x93c25e,
  grassEdge: 0x7cab4a,
  dirt: 0xa47148,
  flagstone: 0xa9a59c,
  burrow: 0x8d6e63,
  burrowTop: 0xa1887f,
  home: 0x6d4c41,
  workshop: 0xc9a66b,
  workshopTop: 0xe0c48c,
  pole: 0xf6e7c8,
  ribbons: [0xf06292, 0x4fc3f7, 0xffd54f],
  altar: 0x90a4ae,
  altarTop: 0xcfd8dc,
  ice: 0xe3f2fd,
  hog: 0x8b5a2b,
  hogBelly: 0xd7b48a,
  ghostOk: 0xffffff,
  ghostBad: 0xff5252,
  night: 0x1a2340,
};

export const nodeColours: Record<string, number> = {
  shrub: 0x558b2f,
  rock: 0x8a8f98,
  puddle: 0x64b5f6,
  clover_patch: 0x43a047,
  vein: 0xab47bc,
};

const goodPalette: Record<string, number> = {
  twig: 0x8d6e63,
  pebble: 0x9e9e9e,
  dew: 0x4fc3f7,
  clover: 0x66bb6a,
  quartz: 0xf5f5f5,
  mica: 0xb0bec5,
  garnet: 0xc62828,
  jasper: 0xef6c00,
};

/** Colour for a good id; crafted goods get a stable colour from their id. */
export function goodColour(id: string): number {
  const known = goodPalette[id];
  if (known !== undefined) return known;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  // HSL(hue, 65%, 55%) to RGB.
  const s = 0.65;
  const l = 0.55;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
