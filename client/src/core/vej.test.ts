import { describe, expect, it } from 'vitest';
import { Kort } from './kort';
import { N, NOE, OE, S, SV, Spor, V } from './spor';
import { sporLinje } from './sporLinje';
import { erOverkoersel, linjeMed, overkoersler, passer, rydVej, vejKanLigge, vejLovlig, vejPaaGraes } from './vej';

const alt = () => true;
const bit = (...s: number[]) => s.reduce((m, x) => m | (1 << x), 0);

/** Et lige spor fra (1, r) til (k1, r). */
function vandret(n: number, r: number, k1: number): Spor {
  return sporLinje(new Spor(n), [1, r], { x: k1, y: r }, alt).spor;
}

describe('veje tegnes som spor', () => {
  it('en ny streg fra midt på en vej giver en sidevej (T-kryds)', () => {
    const vej = vandret(12, 5, 9);
    const l = linjeMed(vej, new Spor(12), [5, 5], { x: 5, y: 9 }, alt);
    expect(l.ok).toBe(5);
    expect(l.spor.sider(5, 5)).toEqual([OE, S, V]);
  });

  it('en streg lige over en vej giver et firvejskryds', () => {
    const vej = vandret(12, 5, 9);
    const l = linjeMed(vej, new Spor(12), [5, 2], { x: 5, y: 9 }, alt);
    expect(l.spor.sider(5, 5)).toEqual([N, OE, S, V]);
  });

  it('på græs, over vand og gennem bjerge, men ikke i skoven', () => {
    const kort = new Kort(6);
    kort.saet(3, 3, 'vand');
    kort.saet(4, 3, 'bjerg');
    kort.saet(1, 1, 'skov');
    const kan = vejKanLigge(kort);
    expect(kan(2, 3)).toBe(true);
    expect(kan(3, 3)).toBe(true);
    expect(kan(4, 3)).toBe(true);
    expect(kan(1, 1)).toBe(false);
    expect(kan(9, 9)).toBe(false);
    expect(vejPaaGraes(kort)(3, 3)).toBe(false);
    expect(vejPaaGraes(kort)(2, 3)).toBe(true);
  });

  it('over vand og gennem bjerge går vejen lige igennem, ellers stopper stregen ved bredden', () => {
    const kort = new Kort(12);
    for (let k = 4; k <= 6; k++) for (let r = 0; r < 12; r++) kort.saet(k, r, 'vand');
    const ok = vejKanLigge(kort, []);
    const graes = vejPaaGraes(kort, []);
    const lovlig = vejLovlig(kort);
    // Lige over søen: en bro fra bred til bred.
    const over = linjeMed(new Spor(12), new Spor(12), [2, 5], { x: 9, y: 5 }, ok, graes, graes, lovlig);
    expect(over.ok).toBe(8);
    // Stregen slutter ude på vandet: den stopper ved bredden.
    const halv = linjeMed(new Spor(12), new Spor(12), [2, 5], { x: 5, y: 5 }, ok, graes, graes, lovlig);
    expect(halv.tern.slice(0, halv.ok).map(([k]) => k)).toEqual([2, 3]);
    // Skråt over vandet: nej.
    const skraat = linjeMed(new Spor(12), new Spor(12), [2, 2], { x: 9, y: 9 }, ok, graes, graes, lovlig);
    expect(skraat.tern.slice(0, skraat.ok).every(([k]) => k < 4)).toBe(true);
  });

  it('en halv bro ryddes væk', () => {
    const kort = new Kort(12);
    for (let r = 0; r < 12; r++) kort.saet(5, r, 'vand');
    const ok = vejKanLigge(kort, []);
    const graes = vejPaaGraes(kort, []);
    const l = linjeMed(new Spor(12), new Spor(12), [2, 5], { x: 8, y: 5 }, ok, graes, graes, vejLovlig(kort));
    const vej = l.spor;
    expect(vej.harSpor(5, 5)).toBe(true);
    vej.fjern(6, 5);
    expect(rydVej(vej, kort)).toBe(true);
    expect(vej.harSpor(5, 5)).toBe(false);
    expect(vej.harSpor(4, 5)).toBe(true);
  });
});

describe('jernbaneoverkørsler', () => {
  it('en vej lige på tværs af et lige spor bliver en overkørsel', () => {
    const spor = vandret(12, 5, 9);
    const l = linjeMed(new Spor(12), spor, [5, 2], { x: 5, y: 8 }, alt);
    expect(l.ok).toBe(7);
    expect(l.spor.maske(5, 5)).toBe(bit(N, S));
    expect(erOverkoersel(spor, l.spor, 5, 5)).toBe(true);
    expect(overkoersler(spor, l.spor)).toEqual([[5, 5]]);
    expect(passer(spor, l.spor)).toBe(true);
    expect(passer(l.spor, spor)).toBe(true);
  });

  it('en vej må ikke ende eller dreje på sporet: stregen stopper før', () => {
    const spor = vandret(12, 5, 9);
    const l = linjeMed(new Spor(12), spor, [5, 2], { x: 5, y: 5 }, alt);
    expect(l.ok).toBe(3);
    expect(l.spor.harSpor(5, 5)).toBe(false);
    expect(l.spor.maske(5, 4)).toBe(bit(N));
  });

  it('en vej starter ikke på et spor', () => {
    const spor = vandret(12, 5, 9);
    expect(linjeMed(new Spor(12), spor, [5, 5], { x: 5, y: 9 }, alt).ok).toBe(0);
  });

  it('en vej langs et spor stopper, hvor den rammer det', () => {
    const spor = vandret(12, 5, 9);
    const l = linjeMed(new Spor(12), spor, [0, 5], { x: 9, y: 5 }, alt);
    expect(l.ok).toBe(1);
  });

  it('ikke over et sporskifte eller et sving', () => {
    let spor = vandret(12, 5, 9);
    spor = sporLinje(spor, [5, 5], { x: 5, y: 9 }, alt).spor;
    expect(spor.erSkifte(5, 5)).toBe(true);
    expect(linjeMed(new Spor(12), spor, [5, 1], { x: 5, y: 3 }, alt).ok).toBe(3);
    expect(linjeMed(new Spor(12), spor, [2, 1], { x: 2, y: 9 }, alt).ok).toBe(9);
    expect(linjeMed(new Spor(12), spor, [5, 1], { x: 5, y: 11 }, alt).ok).toBe(4);
  });

  it('et spor på tværs af en vej bliver også en overkørsel, og en streg fra vejen giver intet sporskifte', () => {
    const vej = vandret(12, 5, 9);
    const l = linjeMed(new Spor(12), vej, [3, 1], { x: 3, y: 9 }, alt);
    expect(erOverkoersel(l.spor, vej, 3, 5)).toBe(true);
    // Et spor fra overkørslen og ud til siden: stopper før.
    const fra = linjeMed(l.spor, vej, [3, 5], { x: 7, y: 5 }, alt);
    expect(fra.ok).toBe(0);
  });

  it('skråt hen over hinanden: kun når begge er skrå og på tværs', () => {
    // Et skråt spor fra (2, 8) mod nordøst.
    const spor = sporLinje(new Spor(12), [2, 8], { x: 8, y: 2 }, alt).spor;
    expect(spor.sider(4, 6)).toEqual([NOE, SV]);
    // En skrå vej mod sydøst på tværs: overkørsel i (4, 6).
    const l = linjeMed(new Spor(12), spor, [2, 4], { x: 7, y: 9 }, alt);
    expect(l.ok).toBe(6);
    expect(erOverkoersel(spor, l.spor, 4, 6)).toBe(true);
    // En lige vej hen over det skrå spor: stopper.
    expect(linjeMed(new Spor(12), spor, [4, 1], { x: 4, y: 9 }, alt).ok).toBe(5);
  });

  it('en skrå vej må ikke krydse et skråt spor i et hjørne', () => {
    // Skråt spor fra (3, 4) til (4, 3), og en skrå vej fra (3, 3) til (4, 4): de krydser i hjørnet.
    const spor = sporLinje(new Spor(8), [3, 4], { x: 4, y: 3 }, alt).spor;
    expect(spor.sider(3, 4)).toEqual([NOE]);
    const l = linjeMed(new Spor(8), spor, [2, 2], { x: 5, y: 5 }, alt);
    expect(l.ok).toBe(2);
    expect(passer(l.spor, spor)).toBe(true);
  });

  it('et vejnet, der ikke passer til sporet, opdages', () => {
    const spor = vandret(12, 5, 9);
    const vej = new Spor(12);
    vej.forbind(5, 5, N);
    expect(passer(spor, vej)).toBe(false);
    vej.forbind(5, 5, S);
    expect(passer(spor, vej)).toBe(true);
    vej.forbind(5, 5, OE);
    expect(passer(spor, vej)).toBe(false);
  });
});
