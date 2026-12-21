/** Isometric projection: a tile is a 64×32 diamond. */
export const TW = 64;
export const TH = 32;

/** Screen position of the tile-grid vertex (x, y): the top corner of tile (x, y). */
export function vertex(x: number, y: number) {
  return { x: ((x - y) * TW) / 2, y: ((x + y) * TH) / 2 };
}

/** Screen position of the centre of tile (x, y), accepting fractional tiles. */
export function centre(x: number, y: number) {
  return vertex(x + 0.5, y + 0.5);
}

/** Fractional tile coordinates under a screen point (inverse of vertex). */
export function toTile(px: number, py: number) {
  const a = px / (TW / 2);
  const b = py / (TH / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
