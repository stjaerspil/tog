import { describe, expect, it } from 'vitest';
import { tilfaeldig } from './kort';
import { friLinje, Liv, MAKS_LIV, naermesteFri, paaVand, type Fri } from './liv';

/** En eng på 20 x 20 med en sø i (10..14, 3..6) og et spor i række 15. */
const soe = (k: number, r: number) => k >= 10 && k <= 14 && r >= 3 && r <= 6;
const lavFri = (spor = new Set<number>()): Fri => (vand) => (k, r) =>
  k >= 0 && r >= 0 && k < 20 && r < 20 && !spor.has(k * 100 + r) && (vand ? soe(k, r) : !soe(k, r));

describe('liv på kortet', () => {
  it('dyr sættes kun på land, og både og ænder kun på vand', () => {
    const liv = new Liv(tilfaeldig(1));
    const fri = lavFri();
    expect(liv.saet('ko', 3, 3, fri)).not.toBeNull();
    expect(liv.saet('ko', 11, 4, fri)).toBeNull();
    expect(liv.saet('sejlbaad', 11, 4, fri)).not.toBeNull();
    expect(liv.saet('and', 3, 4, fri)).toBeNull();
    expect(paaVand('motorbaad')).toBe(true);
    expect(paaVand('hest')).toBe(false);
  });

  it('der er et loft over, hvor mange væsner der kan være', () => {
    const liv = new Liv(tilfaeldig(2));
    const fri = lavFri();
    for (let i = 0; i < MAKS_LIV; i++) expect(liv.saet('hoene', i % 8, Math.floor(i / 8), fri)).not.toBeNull();
    expect(liv.saet('hoene', 2, 12, fri)).toBeNull();
  });

  it('dyrene går rundt tæt ved hjemmet og aldrig ud på spor eller vand', () => {
    const spor = new Set([...Array(20).keys()].map((k) => k * 100 + 9));
    const fri = lavFri(spor);
    const liv = new Liv(tilfaeldig(3));
    const ko = liv.saet('ko', 5, 7, fri)!;
    const baad = liv.saet('sejlbaad', 12, 5, fri)!;
    const steder = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      liv.opdater(0.05, fri);
      expect(fri(false)(Math.round(ko.x), Math.round(ko.y))).toBe(true);
      expect(fri(true)(Math.round(baad.x), Math.round(baad.y))).toBe(true);
      expect(Math.hypot(ko.x - 5, ko.y - 7)).toBeLessThan(3.2);
      steder.add(`${Math.round(ko.x)},${Math.round(ko.y)}`);
    }
    // Koen er ikke stået stille.
    expect(steder.size).toBeGreaterThan(3);
    expect(ko.gaaet).toBeGreaterThan(2);
    expect(baad.gaaet).toBeGreaterThan(2);
  });

  it('bygges et spor, hvor et dyr står, går det væk, og uden plads forsvinder det', () => {
    const spor = new Set<number>();
    const liv = new Liv(tilfaeldig(4));
    const ko = liv.saet('ko', 5, 5, lavFri(spor))!;
    spor.add(5 * 100 + 5);
    for (let i = 0; i < 200; i++) liv.opdater(0.05, lavFri(spor));
    expect(Math.round(ko.x) * 100 + Math.round(ko.y)).not.toBe(505);
    expect(liv.vaesner).toContain(ko);
    // Nu er hele engen spor: koen forsvinder.
    const alt: Fri = () => () => false;
    expect(liv.opdater(0.05, alt)).toEqual([ko]);
    expect(liv.vaesner).toEqual([]);
  });

  it('viskelæderet fjerner væsnet på ternet, og et tryk finder det nærmeste', () => {
    const liv = new Liv(tilfaeldig(5));
    const fri = lavFri();
    const gris = liv.saet('gris', 2, 2, fri)!;
    liv.saet('faar', 6, 6, fri);
    expect(liv.ved(2.2, 2.1)).toBe(gris);
    expect(liv.ved(4, 4)).toBeNull();
    expect(liv.fjern(2, 2)).toBe(true);
    expect(liv.fjern(2, 2)).toBe(false);
    expect(liv.vaesner.map((v) => v.slags)).toEqual(['faar']);
  });

  it('gemmes og læses igen, og noget forkert springes over', () => {
    const liv = new Liv(tilfaeldig(6));
    const fri = lavFri();
    liv.saet('hest', 1, 2, fri);
    liv.saet('motorbaad', 13, 4, fri);
    const gemt = JSON.parse(JSON.stringify(liv.gem()));
    expect(Liv.laes(gemt).gem()).toEqual(gemt);
    gemt.liv.push(['kat', 1, 1], ['ko', 1.5, 2], 'x');
    expect(Liv.laes(gemt).vaesner).toHaveLength(2);
    expect(Liv.laes(null).vaesner).toHaveLength(0);
    expect(Liv.laes({ v: 9, liv: [] }).vaesner).toHaveLength(0);
  });

  it('friLinje og naermesteFri', () => {
    const fri = lavFri()(false);
    expect(friLinje({ x: 8, y: 4 }, { x: 16, y: 4 }, fri)).toBe(false);
    expect(friLinje({ x: 8, y: 8 }, { x: 16, y: 8 }, fri)).toBe(true);
    expect(naermesteFri(12, 4, fri)).toEqual([12, 2]);
    expect(naermesteFri(12, 4, () => false)).toBeNull();
  });
});
