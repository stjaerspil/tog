import { describe, expect, it } from 'vitest';
import { N, OE, S, Spor, V } from './spor';
import { kanBygges, retning, sporLinje } from './sporLinje';

const alt = () => true;
const bit = (...s: number[]) => s.reduce((m, x) => m | (1 << x), 0);

/** Træk en streg fra ternet a til fingeren b og tryk på hammeren. */
function streg(foer: Spor, a: [number, number], b: { x: number; y: number }, kanLigge = alt): Spor {
  return sporLinje(foer, a, b, kanLigge).spor;
}

describe('retning', () => {
  it('låses vandret eller lodret efter, hvor fingeren mest peger', () => {
    expect(retning([5, 5], { x: 5.2, y: 4.9 })).toBeNull();
    expect(retning([5, 5], { x: 9, y: 6.5 })).toBe(OE);
    expect(retning([5, 5], { x: 1, y: 3 })).toBe(V);
    expect(retning([5, 5], { x: 6, y: 9 })).toBe(S);
    expect(retning([5, 5], { x: 4, y: 0 })).toBe(N);
  });
});

describe('sporLinje', () => {
  it('en skrå finger giver en lige streg, ikke en trappe', () => {
    const l = sporLinje(new Spor(12), [2, 2], { x: 7.2, y: 4.4 }, alt);
    expect(l.tern).toEqual([[2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2]]);
    expect(l.ok).toBe(6);
    expect(l.spor.maske(2, 2)).toBe(bit(OE));
    expect(l.spor.maske(4, 2)).toBe(bit(OE, V));
    expect(l.spor.maske(7, 2)).toBe(bit(V));
    expect(l.spor.antal()).toBe(6);
  });

  it('et tryk uden træk bygger intet', () => {
    const l = sporLinje(new Spor(12), [2, 2], { x: 2.3, y: 2.1 }, alt);
    expect(l.tern).toEqual([[2, 2]]);
    expect(kanBygges(l)).toBe(false);
    expect(l.spor.antal()).toBe(0);
  });

  it('stopper ved kortets kant', () => {
    const l = sporLinje(new Spor(6), [3, 1], { x: 3, y: 12 }, alt);
    expect(l.tern.at(-1)).toEqual([3, 5]);
    expect(l.ok).toBe(5);
  });

  it('stopper ved første forhindring: resten er rødt, og stykket før kan bygges', () => {
    const skov = (k: number) => k !== 5;
    const l = sporLinje(new Spor(12), [1, 1], { x: 8, y: 1 }, (k) => skov(k));
    expect(l.tern.length).toBe(8);
    expect(l.ok).toBe(4); // (1..4, 1)
    expect(kanBygges(l)).toBe(true);
    expect(l.spor.maske(4, 1)).toBe(bit(V));
    expect(l.spor.harSpor(6, 1)).toBe(false);
  });

  it('starter stregen i en forhindring, kan intet bygges', () => {
    const l = sporLinje(new Spor(12), [1, 1], { x: 6, y: 1 }, (k) => k !== 1);
    expect(l.ok).toBe(0);
    expect(kanBygges(l)).toBe(false);
  });

  it('en ny streg fra en ende i en anden retning giver et sving', () => {
    let s = streg(new Spor(12), [1, 1], { x: 5, y: 1 });
    s = streg(s, [5, 1], { x: 5, y: 6 });
    expect(s.maske(5, 1)).toBe(bit(V, S));
    expect(s.erSkifte(5, 1)).toBe(false);
  });

  it('en ny streg fra midten af et spor giver et sporskifte', () => {
    let s = streg(new Spor(12), [1, 1], { x: 8, y: 1 });
    s = streg(s, [4, 1], { x: 4, y: 6 });
    expect(s.erSkifte(4, 1)).toBe(true);
    expect(s.sider(4, 1).sort()).toEqual([OE, S, V]);
    // Det gamle spor er helt.
    expect(s.maske(3, 1) & 0xff).toBe(bit(OE, V));
    expect(s.maske(5, 1) & 0xff).toBe(bit(OE, V));
  });

  it('en streg lige hen over et spor giver en krydsning', () => {
    let s = streg(new Spor(12), [1, 4], { x: 8, y: 4 });
    s = streg(s, [4, 1], { x: 4, y: 8 });
    expect(s.erKrydsning(4, 4)).toBe(true);
  });

  it('en streg, der ender ved en løs ende, kobles på', () => {
    let s = streg(new Spor(12), [1, 1], { x: 4, y: 1 });
    s = streg(s, [5, 5], { x: 5, y: 1 }); // ender i (5, 1), lige ved siden af enden i (4, 1)
    expect(s.maske(4, 1)).toBe(bit(OE, V));
    expect(s.maske(5, 1)).toBe(bit(S, V));
  });

  it('fire streger hjørne til hjørne bliver en rundbane uden løse ender', () => {
    let s = new Spor(12);
    s = streg(s, [2, 2], { x: 7, y: 2 });
    s = streg(s, [7, 2], { x: 7, y: 6 });
    s = streg(s, [7, 6], { x: 2, y: 6 });
    s = streg(s, [2, 6], { x: 2, y: 2 });
    const tern = s.gem().tern;
    expect(tern.length).toBe(18);
    for (const [k, r] of tern) expect(s.sider(k, r).length).toBe(2);
  });

  it('ændrer ikke det gamle spor, før hammeren trykkes', () => {
    const foer = streg(new Spor(12), [1, 1], { x: 8, y: 1 });
    const kopi = foer.kopi();
    sporLinje(foer, [4, 1], { x: 4, y: 6 }, alt);
    expect(foer.lig(kopi)).toBe(true);
  });
});
