import { describe, expect, it } from 'vitest';
import { tilfaeldig } from './kort';
import { FOLD, HOP, Liv, MAKS, underlag, type Art, type KanGaa } from './liv';

/** Et kort på 20 x 20: græs, med en sø fra kol 10 til 19 og en bro (spor) i kol 14. */
const kanGaa: KanGaa = (art: Art, k, r) => {
  if (k < 0 || r < 0 || k >= 20 || r >= 20) return false;
  const vand = k >= 10;
  if (vand && k === 14) return false; // broen
  return underlag(art).includes(vand ? 'vand' : 'jord');
};

describe('liv på kortet', () => {
  it('dyr sættes på græs og både på vand, ikke omvendt', () => {
    const liv = new Liv(tilfaeldig(1));
    expect(liv.saet('ko', 3, 3, kanGaa)).not.toBeNull();
    expect(liv.saet('ko', 12, 3, kanGaa)).toBeNull();
    expect(liv.saet('sejlbaad', 12, 3, kanGaa)).not.toBeNull();
    expect(liv.saet('sejlbaad', 3, 3, kanGaa)).toBeNull();
    // Anden kan både gå og svømme.
    expect(liv.saet('and', 3, 5, kanGaa)).not.toBeNull();
    expect(liv.saet('and', 12, 5, kanGaa)).not.toBeNull();
    expect(liv.vaesner.map((v) => v.art)).toEqual(['ko', 'sejlbaad', 'and', 'and']);
  });

  it('der er et loft over, hvor mange der kan være', () => {
    const liv = new Liv(tilfaeldig(2));
    for (let i = 0; i < MAKS; i++) expect(liv.saet('gris', i % 8, Math.floor(i / 8), kanGaa)).not.toBeNull();
    expect(liv.saet('gris', 5, 15, kanGaa)).toBeNull();
  });

  it('et dyr bliver på sit felt, går lidt rundt og siger sin lyd en gang imellem', () => {
    const liv = new Liv(tilfaeldig(3));
    const ko = liv.saet('ko', 8, 8, kanGaa)!;
    const rex = liv.saet('trex', 8, 8, kanGaa)!;
    let lyde = 0;
    for (let t = 0; t < 120; t += 0.05) {
      lyde += liv.opdater(0.05, kanGaa).length;
      for (const d of [ko, rex]) {
        expect(Math.hypot(d.x - 8, d.y - 8)).toBeLessThanOrEqual(FOLD + 1e-9);
        expect([Math.round(d.x), Math.round(d.y)]).toEqual([8, 8]);
      }
    }
    expect(ko.gaaet).toBeGreaterThan(0.5);
    // Højst hvert 8. sekund hver, mindst hvert 25.
    expect(lyde).toBeGreaterThanOrEqual(8);
    expect(lyde).toBeLessThanOrEqual(30);
  });

  it('kører et tog forbi, står dyret stille og drejer hovedet efter det', () => {
    const liv = new Liv(tilfaeldig(10));
    const ko = liv.saet('ko', 5, 5, kanGaa)!;
    ko.rx = ko.hx = 1;
    ko.ry = ko.hy = 0;
    ko.venter = 0;
    ko.maal = { x: 5.3, y: 5 };
    ko.lyd = 1e9;
    // Toget er lige nord for koen (raek - 1): hovedet drejer mod nord, og koen går ikke.
    for (let t = 0; t < 1; t += 0.05) liv.opdater(0.05, kanGaa, [{ x: 5, y: 3 }]);
    expect(ko.kigger).toBe(true);
    expect(ko.x).toBe(5);
    expect(ko.hx).toBeCloseTo(0);
    expect(ko.hy).toBeCloseTo(-1);
    // Bag koen kan hovedet ikke dreje helt om: højst 110 grader fra kroppen.
    for (let t = 0; t < 1; t += 0.05) liv.opdater(0.05, kanGaa, [{ x: 3, y: 5.01 }]);
    expect(Math.acos(ko.hx)).toBeLessThanOrEqual((110 * Math.PI) / 180 + 1e-6);
    // Toget er kørt: hovedet drejer frem igen, og koen går videre.
    for (let t = 0; t < 2; t += 0.05) liv.opdater(0.05, kanGaa, [{ x: 30, y: 30 }]);
    expect(ko.kigger).toBe(false);
    expect(Math.hypot(ko.hx - ko.rx, ko.hy - ko.ry)).toBeLessThan(1e-6);
  });

  it('flere dyr kan stå på samme felt', () => {
    const liv = new Liv(tilfaeldig(9));
    for (const a of ['ko', 'gris', 'trex', 'langhals', 'stegosaurus', 'triceratops'] as const) expect(liv.saet(a, 4, 4, kanGaa)).not.toBeNull();
    expect(liv.vaesner).toHaveLength(6);
  });

  it('en båd sejler rundt på søen, men aldrig ind under broen', () => {
    const liv = new Liv(tilfaeldig(4));
    const b = liv.saet('motorbaad', 17, 10, kanGaa)!;
    for (let t = 0; t < 200; t += 0.05) {
      liv.opdater(0.05, kanGaa);
      expect(Math.round(b.x)).toBeGreaterThanOrEqual(15);
      expect(Math.round(b.x)).toBeLessThan(20);
    }
    expect(b.gaaet).toBeGreaterThan(5);
  });

  it('kommer der spor, hvor dyret er på vej hen, vender det om', () => {
    const liv = new Liv(tilfaeldig(5));
    const ko = liv.saet('ko', 5, 5, kanGaa)!;
    ko.venter = 0;
    ko.hjem = { x: 5.4, y: 5 };
    ko.maal = { x: 5.7, y: 5 };
    // Spor i kol 6 lige nu.
    const medSpor: KanGaa = (a, k, r) => k !== 6 && kanGaa(a, k, r);
    ko.lyd = 1e9;
    for (let t = 0; t < 10; t += 0.05) liv.opdater(0.05, medSpor);
    expect(Math.round(ko.x)).not.toBe(6);
  });

  it('et tryk får dyret til at hoppe, og det står stille imens', () => {
    const liv = new Liv(tilfaeldig(6));
    const ko = liv.saet('ko', 5, 5, kanGaa)!;
    ko.venter = 0;
    ko.maal = { x: 5.3, y: 5 };
    ko.lyd = 1e9;
    expect(liv.tryk(ko.id)).toBe(ko);
    liv.opdater(0.1, kanGaa);
    expect(ko.x).toBe(5);
    expect(ko.hop).toBeCloseTo(HOP - 0.1);
    liv.opdater(HOP, kanGaa);
    expect(ko.hop).toBe(0);
    liv.opdater(0.1, kanGaa);
    expect(ko.x).toBeGreaterThan(5);
  });

  it('viskelæderet fjerner dem på ternet', () => {
    const liv = new Liv(tilfaeldig(7));
    liv.saet('ko', 2, 2, kanGaa);
    liv.saet('gris', 2, 2, kanGaa);
    liv.saet('faar', 3, 2, kanGaa);
    expect(liv.fjern(2, 2)).toBe(2);
    expect(liv.vaesner.map((v) => v.art)).toEqual(['faar']);
  });

  it('gemmes og læses igen, og ødelagte eller forkerte springes over', () => {
    const liv = new Liv(tilfaeldig(8));
    liv.saet('hest', 4, 4, kanGaa)!.x = 4.25;
    liv.saet('sejlbaad', 12, 12, kanGaa);
    const gemt = JSON.parse(JSON.stringify(liv.gem()));
    expect(gemt).toEqual({ v: 1, liv: [['hest', 4.25, 4], ['sejlbaad', 12, 12]] });
    gemt.liv.push(['drage', 1, 1], ['ko', 12, 12], ['ko', 'x', 1], null);
    const igen = Liv.laes(gemt, kanGaa);
    expect(igen.vaesner.map((v) => [v.art, v.x, v.y])).toEqual([['hest', 4.25, 4], ['sejlbaad', 12, 12]]);
    expect(Liv.laes(null, kanGaa).vaesner).toEqual([]);
    expect(Liv.laes({ v: 9 }, kanGaa).vaesner).toEqual([]);
  });
});
