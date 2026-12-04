import { describe, expect, it } from 'vitest';
import { Spor, SporTraek, type Tern } from './spor';
import { punkt, Tog } from './tog';
import { MAKS_TOG, Togflok, VENT, vognPunkter } from './togflok';

function traek(foer: Spor, sti: Tern[]): Spor {
  const t = new SporTraek(foer, () => true);
  t.start(sti[0][0], sti[0][1]);
  for (const [k, r] of sti.slice(1)) t.til(k, r);
  return t.slut();
}

function ring(a: number, b: number, c: number, d: number): Spor {
  const sti: Tern[] = [];
  for (let k = a; k <= c; k++) sti.push([k, b]);
  for (let r = b + 1; r <= d; r++) sti.push([c, r]);
  for (let k = c - 1; k >= a; k--) sti.push([k, d]);
  for (let r = d - 1; r >= b; r--) sti.push([a, r]);
  return traek(new Spor(30), sti);
}

const lige = (fra: number, til: number, r = 5): Spor => traek(new Spor(30), Array.from({ length: til - fra + 1 }, (_, i) => [fra + i, r] as Tern));

/** Den mindste afstand mellem to togs vogne. */
function afstand(s: Spor, a: Tog, b: Tog): number {
  let m = Infinity;
  for (const p of vognPunkter(s, a)) for (const q of vognPunkter(s, b)) m = Math.min(m, Math.hypot(p.x - q.x, p.y - q.y));
  return m;
}

function koerTid(flok: Togflok, s: Spor, sek: number, hver?: () => void): void {
  for (let i = 0; i < sek * 60; i++) {
    flok.opdater(s, 1 / 60);
    hver?.();
  }
}

describe('Flere tog', () => {
  it('et tog kan ikke sættes oven i et andet', () => {
    const s = ring(2, 2, 14, 10);
    const flok = new Togflok();
    expect(flok.tilfoej(s, Tog.paa(s, 6, 2)!)).toBe(true);
    expect(flok.tilfoej(s, Tog.paa(s, 7, 2)!)).toBe(false);
    expect(flok.tilfoej(s, Tog.paa(s, 12, 10)!)).toBe(true);
    expect(flok.tog).toHaveLength(2);
  });

  it('det ældste tog forsvinder, når der er for mange', () => {
    const s = lige(0, 29, 5);
    const flok = new Togflok();
    const fjernet: Tog[] = [];
    const alle = Array.from({ length: MAKS_TOG + 1 }, (_, i) => Tog.paa(s, 1 + i * 3, 5)!);
    for (const t of alle) expect(flok.tilfoej(s, t, (g) => fjernet.push(g))).toBe(true);
    expect(fjernet).toEqual([alle[0]]);
    expect(flok.tog).toHaveLength(MAKS_TOG);
  });

  it('to tog på en rundbane kører rundt uden at støde sammen', () => {
    const s = ring(2, 2, 12, 8);
    const flok = new Togflok();
    flok.tilfoej(s, Tog.paa(s, 5, 2)!);
    flok.tilfoej(s, Tog.paa(s, 12, 5)!);
    const [a, b] = flok.tog;
    const start = punkt(s, a.front);
    let flyttet = 0;
    koerTid(flok, s, 30, () => {
      expect(afstand(s, a, b)).toBeGreaterThan(0.5);
      const p = punkt(s, a.front);
      flyttet = Math.max(flyttet, Math.hypot(p.x - start.x, p.y - start.y));
    });
    expect(flyttet).toBeGreaterThan(3);
  });

  it('et hurtigt tog venter bag et tog, der holder stille', () => {
    const s = ring(2, 2, 14, 8);
    const flok = new Togflok();
    flok.tilfoej(s, Tog.paa(s, 10, 2)!);
    flok.tilfoej(s, Tog.paa(s, 5, 2)!);
    const [foerst, efter] = flok.tog;
    foerst.tryk(); // stoppet
    // Uanset hvilken vej det andet tog kører rundt, når det frem til det stoppede tog og venter tæt bag det.
    let ventede = false;
    koerTid(flok, s, 30, () => {
      expect(afstand(s, foerst, efter)).toBeGreaterThan(0.5);
      if (flok.ventetid(efter) > 0.5 && afstand(s, foerst, efter) < 1.2) ventede = true;
    });
    expect(ventede).toBe(true);
  });

  it('venter det for længe, kører det tilbage', () => {
    const s = lige(1, 25, 5);
    const flok = new Togflok();
    flok.tilfoej(s, Tog.paa(s, 14, 5)!);
    flok.tilfoej(s, Tog.paa(s, 8, 5)!);
    const [foran, bag] = flok.tog;
    foran.tryk();
    // Det bagerste tog kører mod det stoppede (hvis det kører den anden vej, vender det ved enden og kommer tilbage).
    const retning = () => punkt(s, bag.front).rx;
    koerTid(flok, s, 40, () => expect(afstand(s, foran, bag)).toBeGreaterThan(0.5));
    // Efter så lang tid har det vendt flere gange: både ved enden og foran det stoppede tog.
    expect(Math.abs(retning())).toBeCloseTo(1);
    expect(flok.ventetid(bag)).toBeLessThan(VENT);
  });

  it('to tog, der kører mod hinanden, vender begge og støder aldrig sammen', () => {
    const s = lige(1, 25, 5);
    const flok = new Togflok();
    const a = Tog.paa(s, 6, 5)!;
    const b = Tog.paa(s, 18, 5)!;
    // a kører mod øst, b mod vest
    if (punkt(s, a.front).rx < 0) a.holder = 0.01;
    flok.tilfoej(s, a);
    flok.tilfoej(s, b);
    koerTid(flok, s, 0.1);
    if (punkt(s, a.front).rx < 0) throw new Error('a skulle køre mod øst');
    if (punkt(s, b.front).rx > 0) {
      b.holder = 0.01;
      koerTid(flok, s, 0.1);
    }
    let vendt = false;
    koerTid(flok, s, 15, () => {
      expect(afstand(s, a, b)).toBeGreaterThan(0.5);
      if (punkt(s, a.front).rx < 0 && punkt(s, a.front).x < 12) vendt = true;
    });
    expect(vendt).toBe(true);
  });

  it('i en krydsning venter det ene tog på det andet', () => {
    // Et plus-tegn: to rundbaner, der krydser hinanden midt på.
    let s = ring(2, 6, 14, 10);
    s = traek(s, Array.from({ length: 13 }, (_, i) => [8, i] as Tern));
    s = traek(s, [[8, 0], [9, 0], [10, 0], [10, 1], [10, 2], [10, 3]]);
    const flok = new Togflok();
    flok.tilfoej(s, Tog.paa(s, 4, 6)!);
    flok.tilfoej(s, Tog.paa(s, 8, 2)!);
    const [a, b] = flok.tog;
    koerTid(flok, s, 30, () => expect(afstand(s, a, b)).toBeGreaterThan(0.45));
  });
});
