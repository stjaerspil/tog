import { describe, expect, it } from 'vitest';
import { Bomme, BOM_TID } from './bomme';
import { tilfaeldig } from './kort';
import { OE, S, Spor, V } from './spor';
import { sporLinje } from './sporLinje';
import { antalTil, bilPunkt, KOERETOEJ, MAKS, STOP_T, Trafik, type Koeretoej } from './trafik';
import { paaSporet } from './tog';

const alt = () => true;
/** En lige vej fra (1, r) til (k1, r). */
const vandret = (n: number, r: number, k1: number, foer = new Spor(n)) => sporLinje(foer, [1, r], { x: k1, y: r }, alt).spor;

/** Et køretøj sat et bestemt sted. */
function bil(t: Trafik, slags: Koeretoej['slags'], k: number, r: number, ind: number, ud: number, tt = 0.5): Koeretoej {
  const b: Koeretoej = { id: 100 + t.koeretoejer.length, slags, farve: 0, p: { k, r, ind: ind as never, ud: ud as never, t: tt }, venter: 0, holder: false };
  t.koeretoejer.push(b);
  return b;
}

describe('trafikken', () => {
  it('mere vej giver flere køretøjer, højst MAKS', () => {
    expect(antalTil(new Spor(10))).toBe(0);
    expect(antalTil(vandret(10, 2, 2))).toBe(0);
    expect(antalTil(vandret(10, 2, 3))).toBe(1);
    expect(antalTil(vandret(20, 2, 18))).toBe(3);
    let stor = new Spor(48);
    for (let r = 1; r < 48; r += 2) stor = vandret(48, r, 46, stor);
    expect(antalTil(stor)).toBe(MAKS);
  });

  it('køretøjer dukker op på vejen, når der tegnes vej, og forsvinder med den', () => {
    const t = new Trafik(tilfaeldig(3));
    let vej = vandret(30, 4, 24);
    const nye = t.tilpas(vej);
    expect(nye.length).toBe(antalTil(vej));
    for (const b of t.koeretoejer) expect(paaSporet(vej, b.p)).toBe(true);
    // Ikke to oven i hinanden.
    for (const a of t.koeretoejer) for (const b of t.koeretoejer) if (a !== b) expect(Math.hypot(a.p.k - b.p.k, a.p.r - b.p.r)).toBeGreaterThanOrEqual(1.5);
    vej = new Spor(30);
    t.tilpas(vej);
    expect(t.koeretoejer.length).toBe(0);
  });

  it('nye køretøjer kun hvor det er tilladt', () => {
    const t = new Trafik(tilfaeldig(5));
    t.tilpas(vandret(30, 4, 24), (k) => k > 20);
    expect(t.koeretoejer.length).toBeGreaterThan(0);
    for (const b of t.koeretoejer) expect(b.p.k).toBeGreaterThan(20);
  });

  it('kører i højre side af vejen', () => {
    const vej = vandret(10, 4, 8);
    // Mod øst: højre side er mod syd (større række).
    expect(bilPunkt(vej, { k: 4, r: 4, ind: V, ud: OE, t: 0.5 }).y).toBeGreaterThan(4);
    expect(bilPunkt(vej, { k: 4, r: 4, ind: OE, ud: V, t: 0.5 }).y).toBeLessThan(4);
  });

  it('vender ved en ende og kører tilbage', () => {
    const vej = vandret(10, 4, 4);
    const t = new Trafik(tilfaeldig(1));
    const b = bil(t, 'bil', 3, 4, V, OE, 0.5);
    for (let i = 0; i < 60; i++) t.opdater(vej, 1 / 30);
    // Efter to sekunder er bilen vendt ved (4, 4) og kører mod vest.
    expect(b.p.ud).toBe(V);
    for (let i = 0; i < 600; i++) {
      t.opdater(vej, 1 / 30);
      expect(paaSporet(vej, b.p)).toBe(true);
    }
  });

  it('vælger selv vej i et kryds, men aldrig tilbage', () => {
    let vej = vandret(12, 5, 10);
    vej = sporLinje(vej, [5, 5], { x: 5, y: 10 }, alt).spor;
    const ud = new Set<number>();
    for (let froe = 1; froe < 40; froe++) {
      const t = new Trafik(tilfaeldig(froe));
      const b = bil(t, 'bil', 4, 5, V, OE, 0.9);
      t.opdater(vej, 0.2);
      expect(b.p.k).toBe(5);
      ud.add(b.p.ud);
    }
    expect([...ud].sort()).toEqual([OE, S]);
  });

  it('holder tilbage for en traktor foran', () => {
    const vej = vandret(30, 4, 28);
    const t = new Trafik(tilfaeldig(1));
    const traktor = bil(t, 'traktor', 6, 4, V, OE, 0.5);
    const b = bil(t, 'bil', 5, 4, V, OE, 0.2);
    for (let i = 0; i < 90; i++) t.opdater(vej, 1 / 30);
    const a = bilPunkt(vej, traktor.p);
    const c = bilPunkt(vej, b.p);
    expect(a.x - c.x).toBeGreaterThanOrEqual((KOERETOEJ.bil.laengde + KOERETOEJ.traktor.laengde) / 2);
    // Bilen ligger lige bag traktoren og kører i dens fart.
    expect(a.x - c.x).toBeLessThan((KOERETOEJ.bil.laengde + KOERETOEJ.traktor.laengde) / 2 + 0.2);
  });

  it('venter før en lukket overkørsel og kører, når den er åben', () => {
    const vej = vandret(12, 4, 10);
    const t = new Trafik(tilfaeldig(1));
    const b = bil(t, 'bil', 3, 4, V, OE, 0);
    let lukket = true;
    for (let i = 0; i < 90; i++) t.opdater(vej, 1 / 30, (k, r) => lukket && k === 5 && r === 4);
    expect(b.p.k).toBe(4);
    expect(b.p.t).toBeCloseTo(STOP_T);
    expect(b.holder).toBe(true);
    lukket = false;
    for (let i = 0; i < 30; i++) t.opdater(vej, 1 / 30, (k, r) => lukket && k === 5 && r === 4);
    expect(b.p.k).toBe(5);
  });

  it('er det allerede forbi stoppestedet, kører det over', () => {
    const vej = vandret(12, 4, 10);
    const t = new Trafik(tilfaeldig(1));
    const b = bil(t, 'bil', 4, 4, V, OE, 0.8);
    for (let i = 0; i < 30; i++) t.opdater(vej, 1 / 30, (k, r) => k === 5 && r === 4);
    expect(b.p.k).toBeGreaterThanOrEqual(5);
  });

  it('venter ikke for evigt på hinanden', () => {
    const vej = vandret(12, 4, 10);
    const t = new Trafik(tilfaeldig(1));
    // To biler lige over for hinanden i samme bane (kan ikke ske, men må ikke låse).
    const a = bil(t, 'bil', 4, 4, V, OE, 0.5);
    bil(t, 'bil', 4, 4, V, OE, 0.7);
    const start = a.p.t;
    for (let i = 0; i < 150; i++) t.opdater(vej, 1 / 30);
    expect(a.p.k !== 4 || a.p.t !== start).toBe(true);
  });
});

describe('bommene', () => {
  it('går ned, når toget nærmer sig, og op, når det er kørt', () => {
    const b = new Bomme();
    b.saet([[5, 5]]);
    expect(b.lukket(5, 5)).toBe(false);
    expect(b.opdater(0.1, [{ x: 10, y: 5 }])).toEqual([]);
    const lukker = b.opdater(0.1, [{ x: 7.5, y: 5 }]);
    expect(lukker.length).toBe(1);
    expect(b.lukket(5, 5)).toBe(true);
    for (let i = 0; i < 20; i++) b.opdater(0.1, [{ x: 5, y: 5 }]);
    expect(b.liste[0].nede).toBe(1);
    b.opdater(0.1, [{ x: 0, y: 5 }]);
    // Bommene er på vej op: stadig lukket for bilerne.
    expect(b.lukket(5, 5)).toBe(true);
    for (let i = 0; i < Math.ceil(BOM_TID / 0.1) + 1; i++) b.opdater(0.1, []);
    expect(b.liste[0].nede).toBe(0);
    expect(b.lukket(5, 5)).toBe(false);
  });

  it('en overkørsel, der stadig findes, beholder sine bomme', () => {
    const b = new Bomme();
    b.saet([[5, 5]]);
    b.opdater(0.5, [{ x: 5, y: 5 }]);
    b.saet([[5, 5], [8, 8]]);
    expect(b.liste.find((o) => o.k === 5)!.nede).toBeGreaterThan(0);
    b.saet([[8, 8]]);
    expect(b.lukket(5, 5)).toBe(false);
    expect(b.liste.length).toBe(1);
  });
});
