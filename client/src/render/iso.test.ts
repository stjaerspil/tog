// Kopieret fra age-of-stjaer @ 5732eca
import { describe, expect, it } from 'vitest';
import { mapCorners, screenToTile, screenToTileF, tileToScreen, TILE_H, TILE_W } from './iso';

describe('iso', () => {
  it('tern er 64 x 32 som i designet', () => {
    expect([TILE_W, TILE_H]).toEqual([64, 32]);
  });

  it('går frem og tilbage mellem tern og skærm', () => {
    for (const [c, r] of [[0, 0], [3, 7], [95, 0], [0, 95], [50, 51]]) {
      const p = tileToScreen(c, r);
      expect(screenToTile(p.x, p.y)).toEqual({ col: c, row: r });
      const f = screenToTileF(p.x, p.y);
      expect(f.col).toBeCloseTo(c);
      expect(f.row).toBeCloseTo(r);
    }
  });

  it('rammer det rigtige tern nær kanten af en diamant', () => {
    const p = tileToScreen(10, 10);
    expect(screenToTile(p.x + TILE_W / 2 - 2, p.y)).toEqual({ col: 10, row: 10 });
    expect(screenToTile(p.x + TILE_W / 2 + 2, p.y)).toEqual({ col: 11, row: 9 }); // ternet til højre
    expect(screenToTile(p.x, p.y - TILE_H / 2 + 2)).toEqual({ col: 10, row: 10 });
    expect(screenToTile(p.x, p.y - TILE_H / 2 - 2)).toEqual({ col: 9, row: 9 });
  });

  it('kender kortets hjørner', () => {
    const h = mapCorners(96);
    expect(h.top).toEqual({ x: 0, y: -16 });
    expect(h.bottom).toEqual({ x: 0, y: 96 * 32 - 16 });
    expect(h.left.x).toBe(-96 * 32);
    expect(h.right.x).toBe(96 * 32);
  });
});
