import { describe, expect, it } from 'vitest';
import { KATALOG } from '../core/togtyper';
import { moerk, TEGNINGER, vognFlader, vognTegning } from './togTegning';

describe('Togenes tegninger', () => {
  it('gør farver mørkere ved at sænke lysheden (HSL), som Phaser', () => {
    expect(moerk(0xffffff, 25)).toBe(0xbfbfbf);
    expect(moerk(0xff0000, 25)).toBe(0x800000);
    expect(moerk(0x808080, 100)).toBe(0x000000);
    // Farvetonen bliver: blå er stadig mest blå.
    const b = moerk(0x2f6fd6, 18);
    expect(b & 255).toBeGreaterThan((b >> 16) & 255);
  });

  it('har en tegning til hvert tog i kataloget', () => {
    for (const t of KATALOG) {
      expect(TEGNINGER[t.type]).toBeDefined();
      for (let nr = 0; nr < 6; nr++) expect(vognTegning(t.type, nr).length).toBeGreaterThan(1);
    }
  });

  it('en vogn har skygge, sider og top i alle retninger', () => {
    for (let v = 0; v < 16; v++) {
      const a = (v / 16) * Math.PI * 2;
      const f = vognFlader(3, 4, Math.cos(a), Math.sin(a), vognTegning('cirkus', 1));
      expect(f[0].alfa).toBeCloseTo(0.18);
      expect(f.length).toBeGreaterThan(5);
      for (const fl of f) for (const p of fl.pkt) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });
});
