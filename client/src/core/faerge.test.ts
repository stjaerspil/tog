import { describe, expect, it } from 'vitest';
import { Faerger, FAERGE_LAENGDE, findRute, type Vognpunkt } from './faerge';
import { OE, Spor } from './spor';
import { punkt, Tog } from './tog';

/** Et lige spor mod øst i række 5 fra kol 1 til 18. Vandet er kol 6 til 12. */
function lavSpor(): Spor {
  const s = new Spor(20);
  for (let k = 1; k < 18; k++) s.forbind(k, 5, OE);
  return s;
}
const vand = (k: number, r: number) => k >= 6 && k <= 12 && r >= 0 && r < 20;
const vogne = (s: Spor, t: Tog): Vognpunkt[] => t.vogne(s).map((p) => punkt(s, p));

describe('færger', () => {
  it('en lige bro over vandet er en rute, fra den ene kyst til den anden', () => {
    const s = lavSpor();
    const r = findRute(s, 9, 5, vand)!;
    expect(r.tern.map(([k]) => k)).toEqual([6, 7, 8, 9, 10, 11, 12]);
    expect(r.ret).toBe(OE);
    expect(findRute(s, 3, 5, vand)).toBeNull();
    expect(findRute(s, 9, 6, vand)).toBeNull();
  });

  it('et tryk skifter mellem bro og færge, og gemmes', () => {
    const s = lavSpor();
    const f = new Faerger();
    expect(f.skift(s, 8, 5, vand)).toBe('faerge');
    expect(f.erFaerge(12, 5)).toBe(true);
    expect(f.erFaerge(13, 5)).toBe(false);
    expect(Faerger.laes(JSON.parse(JSON.stringify(f.gem())), s, vand).ruter).toHaveLength(1);
    expect(f.skift(s, 11, 5, vand)).toBe('bro');
    expect(f.ruter).toHaveLength(0);
    expect(f.skift(s, 3, 5, vand)).toBeNull();
  });

  it('viskes broen ud, forsvinder færgen', () => {
    const s = lavSpor();
    const f = new Faerger();
    f.skift(s, 8, 5, vand);
    s.fjern(9, 5);
    f.tilpas(s, vand);
    expect(f.ruter).toHaveLength(0);
  });

  it('toget venter ved kajen, til færgen er sejlet over, og færgen bærer det over vandet', () => {
    const s = lavSpor();
    const f = new Faerger();
    f.skift(s, 8, 5, vand);
    const [cA, cB] = Faerger.ender(f.ruter[0]);
    expect(cB - cA).toBeCloseTo(7 - FAERGE_LAENGDE);
    // Toget kommer fra øst (kører mod vest), men færgen ligger i vest (ende A).
    const tog = Tog.paa(s, 16, 5)!;
    if (vogne(s, tog)[0].rx > 0) {
      // Kører mod øst først: lad det vende ved enden.
      for (let i = 0; i < 100 && vogne(s, tog)[0].rx > 0; i++) tog.opdater(s, 0.05);
    }
    let ventede = 0;
    let fulgte = false;
    let over = false;
    for (let t = 0; t < 30; t += 0.05) {
      const v = vogne(s, tog);
      const [maa] = f.opdater(0.05, [v]);
      if (!maa) ventede += 0.05;
      else tog.opdater(s, 0.05);
      const c = f.liste[0].c;
      const midt = v.reduce((a, p) => a + p.x, 0) / v.length - 6;
      if (v.every((p) => p.x < 5.6)) over = true;
      if (midt > cA + 0.1 && midt < cB - 0.1 && Math.abs(c - midt) < 1e-9) fulgte = true;
      // Toget er aldrig ude over vandet uden færgen under sig.
      for (const p of v) if (p.x > 5.6 && p.x < 12.4) expect(Math.abs(p.x - 6 - c)).toBeLessThan(FAERGE_LAENGDE / 2 + 0.05);
    }
    // Færgen skulle sejle 4,4 tern over for at hente toget.
    expect(ventede).toBeGreaterThan(2);
    expect(fulgte).toBe(true);
    // Toget er kommet over på vestsiden.
    expect(over).toBe(true);
  });
});
