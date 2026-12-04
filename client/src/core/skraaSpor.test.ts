/** Skrå spor (Martins ønske 3/12): stykker mod ternets hjørner, sving på 45 grader, Y-skifter og toget på skrå. */
import { describe, expect, it } from 'vitest';
import { afstand, gyldig, kanKoere, N, NOE, NV, OE, S, SOE, Spor, SV, V } from './spor';
import { sporLinje } from './sporLinje';
import { koer, paaSporet, punkt, Tog, type Plads } from './tog';

const alt = () => true;
const bit = (...s: number[]) => s.reduce((m, x) => m | (1 << x), 0);
/** Læg en streg fra a til fingeren b og byg den. */
const streg = (foer: Spor, a: [number, number], b: [number, number], kanSkraa = alt) =>
  sporLinje(foer, a, { x: b[0], y: b[1] }, alt, alt, kanSkraa).spor;
const helt = (s: Spor) => expect(Spor.laes(s.gem(), s.n)).not.toBeNull();

describe('Siderne', () => {
  it('otte sider, og toget kan højst dreje et kvart sving i et tern', () => {
    expect(afstand(N, S)).toBe(4);
    expect(afstand(NV, NOE)).toBe(2);
    expect(kanKoere(N, SOE)).toBe(true); // let sving
    expect(kanKoere(N, OE)).toBe(true); // kvart sving
    expect(kanKoere(N, NOE)).toBe(false); // for skarpt
    expect(gyldig(bit(N, NOE))).toBe(false);
    expect(gyldig(bit(NOE, SV, NV, SOE))).toBe(true); // skrå krydsning
    expect(gyldig(bit(N, OE, S, SV))).toBe(false); // fire uden to lige spor
  });
});

describe('Skrå streger', () => {
  it('en streg vandret på skærmen bliver et skråt spor fra hjørne til hjørne', () => {
    // Mod højre på skærmen er kol + 1 og raek - 1.
    const l = sporLinje(new Spor(12), [2, 8], { x: 6.2, y: 3.9 }, alt);
    expect(l.tern).toEqual([[2, 8], [3, 7], [4, 6], [5, 5], [6, 4]]);
    expect(l.spor.maske(4, 6)).toBe(bit(NOE, SV));
    expect(l.spor.maske(2, 8)).toBe(bit(NOE));
    helt(l.spor);
  });

  it('en streg lodret på skærmen bliver også skrå (ned er kol + 1 og raek + 1)', () => {
    const l = sporLinje(new Spor(12), [2, 2], { x: 5, y: 5 }, alt);
    expect(l.tern.at(-1)).toEqual([5, 5]);
    expect(l.spor.maske(3, 3)).toBe(bit(SOE, NV));
  });

  it('en skrå streg fra enden af et lige spor giver et let sving', () => {
    let s = streg(new Spor(12), [2, 6], [6, 6]);
    s = streg(s, [6, 6], [9, 3]);
    expect(s.maske(6, 6)).toBe(bit(NOE, V));
    expect(s.erSkifte(6, 6)).toBe(false);
    helt(s);
  });

  it('en skrå streg fra midten af et lige spor giver et Y-skifte, og et tryk skifter vej', () => {
    let s = streg(new Spor(12), [1, 6], [9, 6]);
    s = streg(s, [5, 6], [8, 3]);
    const sk = s.skifte(5, 6)!;
    expect(sk).toMatchObject({ stamme: V, hoved: OE, gren: NOE, modGrenen: false });
    // Det gamle spor er helt.
    expect(s.maske(4, 6)).toBe(bit(OE, V));
    expect(s.maske(6, 6)).toBe(bit(OE, V));
    expect(s.udgang(5, 6, V)).toBe(OE);
    s.skift(5, 6);
    expect(s.udgang(5, 6, V)).toBe(NOE);
    expect(s.udgang(5, 6, NOE)).toBe(V);
    helt(s);
  });

  it('to skrå streger over hinanden giver en skrå krydsning', () => {
    let s = streg(new Spor(12), [2, 8], [8, 2]);
    s = streg(s, [2, 2], [8, 8]);
    expect(s.erKrydsning(5, 5)).toBe(true);
    expect(s.udgang(5, 5, SV)).toBe(NOE);
    helt(s);
  });

  it('to skrå spor må ikke krydse i et hjørne, hvor der intet tern er', () => {
    // (3, 4) til (4, 3) går gennem hjørnet mellem (3, 3) og (4, 4).
    const s = streg(new Spor(12), [3, 4], [4, 3]);
    expect(s.har(3, 4, NOE)).toBe(true);
    const l = sporLinje(s, [3, 3], { x: 4, y: 4 }, alt);
    expect(l.ok).toBe(1);
    expect(l.spor.lig(s)).toBe(true);
  });

  it('ikke på skrå, hvor kanSkraa siger nej (i et bjerg)', () => {
    const l = sporLinje(new Spor(12), [2, 8], { x: 6, y: 4 }, alt, alt, (k) => k !== 4);
    expect(l.ok).toBe(2);
  });

  it('en rundbane med skrå hjørner (en ottekant) har ingen løse ender', () => {
    let s = new Spor(16);
    s = streg(s, [5, 3], [9, 3]);
    s = streg(s, [9, 3], [11, 5]);
    s = streg(s, [11, 5], [11, 9]);
    s = streg(s, [11, 9], [9, 11]);
    s = streg(s, [9, 11], [5, 11]);
    s = streg(s, [5, 11], [3, 9]);
    s = streg(s, [3, 9], [3, 5]);
    s = streg(s, [3, 5], [5, 3]);
    for (const [k, r] of s.gem().tern) expect(s.sider(k, r).length, `${k},${r}`).toBe(2);
    helt(s);
  });
});

describe('Toget på skrå', () => {
  it('kører rundt i ottekanten uden at hoppe, og et skråt stykke er længere end et lige', () => {
    let s = new Spor(16);
    const hj: [number, number][] = [[5, 3], [9, 3], [11, 5], [11, 9], [9, 11], [5, 11], [3, 9], [3, 5], [5, 3]];
    for (let i = 1; i < hj.length; i++) s = streg(s, hj[i - 1], hj[i]);
    let p: Plads = { k: 7, r: 3, ind: V, ud: OE, t: 0 };
    let forrige = punkt(s, p);
    let vej = 0;
    const set = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const r = koer(s, p, 0.01);
      expect(r.rest).toBe(0);
      p = r.p;
      expect(paaSporet(s, p)).toBe(true);
      const nu = punkt(s, p);
      const d = Math.hypot(nu.x - forrige.x, nu.y - forrige.y);
      expect(d).toBeLessThan(0.0102);
      vej += d;
      forrige = nu;
      set.add(`${p.k},${p.r}`);
    }
    expect(set.size).toBe(s.gem().tern.length);
    expect(vej).toBeGreaterThan(39);
    // Et skråt lige stykke er en diagonal lang.
    expect(koer(s, { k: 10, r: 4, ind: NV, ud: SOE, t: 0 }, 2).p.k).toBe(11);
  });

  it('toget sættes på et skråt spor, og vognene følger efter på sporet', () => {
    const s = streg(new Spor(16), [2, 12], [12, 2]);
    const tog = Tog.paa(s, 7, 7)!;
    expect(tog).not.toBeNull();
    for (const v of tog.vogne(s)) {
      const p = punkt(s, v);
      expect(Math.abs(p.x + p.y - 14)).toBeLessThan(1e-9);
    }
    tog.opdater(s, 1);
    expect(tog.paaSporet(s)).toBe(true);
  });
});

describe('Det gamle format', () => {
  it('et gemt spor fra før de skrå spor læses om til otte sider', () => {
    // Et lige spor fra (1, 1) til (3, 1) og et sporskifte i (2, 1) med grenen mod syd, stammen mod vest, mod grenen.
    const gammelt = { n: 6, tern: [[1, 1, 2], [2, 1, 2 | 4 | 8 | (3 << 4) | 64], [3, 1, 8], [2, 2, 1]] };
    const s = Spor.laes(gammelt, 6)!;
    expect(s).not.toBeNull();
    expect(s.maske(1, 1)).toBe(bit(OE));
    expect(s.skifte(2, 1)).toMatchObject({ stamme: V, hoved: OE, gren: S, modGrenen: true });
    expect(s.gem().v).toBe(2);
    expect(Spor.laes(JSON.parse(JSON.stringify(s.gem())), 6)!.lig(s)).toBe(true);
  });
});
