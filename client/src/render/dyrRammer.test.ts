import { describe, expect, it } from 'vitest';
import { DYR } from '../core/liv';
import { DYRMAAL, hoved, ramme, retning, RETNINGER, udsnit } from './dyrRammer';

/** Filerne i client/public/dyr/ (tegnet af tools/tegn-dyr.mjs). */
const filer = Object.keys(import.meta.glob('../../public/dyr/*.webp', { query: '?url' })).map((sti) => sti.split('/').pop());

describe('dyrenes billedark', () => {
  it('alle dyr i kataloget har et ark, en skygge, et ikon og mål', () => {
    for (const art of DYR) {
      expect(DYRMAAL[art], art).toBeDefined();
      for (const navn of [`${art}.webp`, `${art}-skygge.webp`, `ikon-${art}.webp`]) expect(filer, navn).toContain(navn);
    }
  });

  it('arkene er højst 2048 x 2048, som en iPad kan vise', () => {
    for (const art of DYR) {
      const m = DYRMAAL[art];
      const sidste = udsnit(m, RETNINGER * 3 - 1);
      expect(m.kol * m.w, art).toBeLessThanOrEqual(2048);
      expect((sidste.y + m.h) * m.kol * m.w, art).toBeLessThanOrEqual(2048 * 2048);
      // Foden står inde i rammen.
      expect(m.ax).toBeGreaterThan(0);
      expect(m.ax).toBeLessThan(m.w);
      expect(m.ay).toBeLessThanOrEqual(m.h);
    }
  });

  it('retningen er den nærmeste af de 16', () => {
    expect(retning(1, 0)).toBe(0);
    expect(retning(0, 1)).toBe(4);
    expect(retning(-1, 0)).toBe(8);
    expect(retning(0, -1)).toBe(12);
    expect(retning(1, 1)).toBe(2);
    expect(retning(Math.cos(-0.1), Math.sin(-0.1))).toBe(0);
    expect(retning(Math.cos(-0.3), Math.sin(-0.3))).toBe(15);
  });

  it('hovedet drejer til siden, når dyret ser efter toget, og blafrer ikke på grænsen', () => {
    const mod = (grader: number) => [Math.cos((grader * Math.PI) / 180), Math.sin((grader * Math.PI) / 180)] as const;
    expect(hoved(1, 0, ...mod(0))).toBe(1);
    expect(hoved(1, 0, ...mod(60))).toBe(2);
    expect(hoved(1, 0, ...mod(-60))).toBe(0);
    // Lige under grænsen: hovedet bliver, hvor det var.
    expect(hoved(1, 0, ...mod(25), 1)).toBe(1);
    expect(hoved(1, 0, ...mod(25), 2)).toBe(2);
    expect(hoved(1, 0, ...mod(10), 2)).toBe(1);
    // Kroppen vender en anden vej: det er vinklen mellem krop og hoved, der tæller.
    expect(hoved(0, 1, -1, 0.2)).toBe(2);
  });

  it('rammerne ligger i rækker: hovedet til højre, lige frem og til venstre', () => {
    expect(ramme(0, 0)).toBe(0);
    expect(ramme(3, 1)).toBe(19);
    expect(ramme(15, 2)).toBe(47);
    expect(udsnit({ skala: 3, w: 10, h: 20, ax: 5, ay: 18, kol: 8 }, 19)).toEqual({ x: 30, y: 40, w: 10, h: 20 });
  });
});
