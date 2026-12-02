// Kopieret fra age-of-stjaer @ 5732eca
/** Ternkortet ses skråt oppefra: et tern er 64 x 32 pixel på skærmen (se design/README.md). */
export const TILE_W = 64;
export const TILE_H = 32;

/** Midten af ternet (col, row) på skærmen, med tern (0, 0) i (0, 0). */
export function tileToScreen(col: number, row: number): { x: number; y: number } {
  return { x: ((col - row) * TILE_W) / 2, y: ((col + row) * TILE_H) / 2 };
}

/** Det omvendte af tileToScreen, uden afrunding: (0.5, 0) er kanten mellem tern (0, 0) og (1, 0). */
export function screenToTileF(x: number, y: number): { col: number; row: number } {
  return { col: x / TILE_W + y / TILE_H, row: y / TILE_H - x / TILE_W };
}

/** Det tern, et punkt i verden ligger i. */
export function screenToTile(x: number, y: number): { col: number; row: number } {
  const t = screenToTileF(x, y);
  return { col: Math.round(t.col), row: Math.round(t.row) };
}

/** Kortets fire hjørner i verden (spidserne af diamanten) for et kort med n x n tern. */
export function mapCorners(n: number): { top: P; right: P; bottom: P; left: P } {
  const e = 0.5;
  const at = (c: number, r: number) => tileToScreen(c, r);
  return { top: at(-e, -e), right: at(n - e, -e), bottom: at(n - e, n - e), left: at(-e, n - e) };
}

type P = { x: number; y: number };
