import { describe, expect, it } from 'vitest';
import { tilfaeldig } from './kort';
import { baneFod, baneTern, Lufthavn, MAKS_BANER } from './lufthavn';

/** En eng på 40 x 40, hvor kolonne 20 er et spor. */
const fri = (k: number, r: number) => k >= 0 && r >= 0 && k < 40 && r < 40 && k !== 20;

describe('landingsbaner', () => {
  it('en bane er fem tern langs kolonnerne, eller langs rækkerne, hvis der ikke er plads', () => {
    const l = new Lufthavn(tilfaeldig(1));
    const a = l.byg(10, 10, fri)!;
    expect(a.retning).toBe('k');
    expect(baneTern(a)).toEqual([[8, 10], [9, 10], [10, 10], [11, 10], [12, 10]]);
    // Ved sporet i kolonne 20 er der kun plads på langs af rækkerne.
    const b = l.byg(22, 30, fri)!;
    expect(b.retning).toBe('r');
    expect(baneFod(b).every(([k, r]) => fri(k, r))).toBe(true);
    // Ovenpå en anden bane eller helt op ad sporet: nej.
    expect(l.byg(20, 5, fri)).toBeNull();
    expect(l.optager(9, 10)).toBe(a);
    expect(l.optager(9, 11)).toBeNull();
    expect(l.optager(8, 11)).toBe(a); // pladsen til et fly ved enden
    expect(l.fly).toHaveLength(4);
  });

  it('der er et loft over antallet af baner, og viskelæderet fjerner en bane med dens fly', () => {
    const l = new Lufthavn(tilfaeldig(2));
    for (let i = 0; i < MAKS_BANER; i++) expect(l.byg(5, 3 + i * 5, fri)).not.toBeNull();
    expect(l.byg(30, 30, fri)).toBeNull();
    expect(l.fjern(4, 3)).toBe(true);
    expect(l.baner).toHaveLength(MAKS_BANER - 1);
    expect(l.fly).toHaveLength((MAKS_BANER - 1) * 2);
    expect(l.fjern(30, 30)).toBe(false);
  });

  it('en bane drejes, hvis der er plads', () => {
    const l = new Lufthavn(tilfaeldig(3));
    const ledig = (k: number, r: number) => fri(k, r) && !l.optager(k, r);
    const b = l.byg(10, 10, ledig)!;
    expect(l.drej(b, ledig)).toBe(true);
    expect(l.baner[0].retning).toBe('r');
    const c = l.byg(18, 10, (k, r) => fri(k, r) && !l.optager(k, r))!;
    expect(c.retning).toBe('r');
    // Den kan ikke ligge langs kolonnerne hen over sporet.
    expect(l.drej(c, ledig)).toBe(false);
  });

  it('flyene starter, flyver en runde, lander og parkerer ved den anden ende, men aldrig to på banen', () => {
    const l = new Lufthavn(tilfaeldig(4));
    const b = l.byg(20 - 8, 20, fri)!;
    const [f0, f1] = l.fly;
    const tilstande = new Set<string>();
    let hoejest = 0;
    let landinger = 0;
    let foer = f0.tilstand;
    for (let i = 0; i < 20 * 200; i++) {
      l.opdater(0.05);
      expect(f0.brugerBanen && f1.brugerBanen).toBe(false);
      tilstande.add(f0.tilstand);
      hoejest = Math.max(hoejest, f0.pose.z);
      if (foer === 'ind' && f0.tilstand === 'parkeret') landinger++;
      foer = f0.tilstand;
      for (const f of l.fly) {
        expect(Number.isFinite(f.pose.x) && Number.isFinite(f.pose.y)).toBe(true);
        expect(Math.hypot(f.pose.rx, f.pose.ry)).toBeCloseTo(1, 5);
        // På jorden er flyet altid på banen eller ved siden af den.
        if (f.pose.z === 0) expect(Math.abs(f.pose.x - b.k) + Math.abs(f.pose.y - b.r)).toBeLessThan(4.5);
      }
    }
    expect([...tilstande].sort()).toEqual(['flyver', 'ind', 'parkeret', 'ud']);
    expect(hoejest).toBeGreaterThan(60);
    expect(landinger).toBeGreaterThan(1);
  });

  it('flyet parkerer på sin plads ved hver ende med næsen mod banen', () => {
    const l = new Lufthavn(tilfaeldig(5));
    l.byg(10, 10, fri);
    const f = l.fly[0];
    const pladser = new Set<string>();
    let foer = f.tilstand;
    for (let i = 0; i < 20 * 300; i++) {
      l.opdater(0.05);
      if (f.tilstand === 'parkeret' && foer !== 'parkeret') {
        pladser.add(`${Math.round(f.pose.x)},${Math.round(f.pose.y)}`);
        // Næsen peger på tværs mod banen (række 10).
        expect(Math.round(f.pose.y + f.pose.ry)).toBe(10);
      }
      foer = f.tilstand;
    }
    expect([...pladser].sort()).toEqual(['12,9', '8,9']);
  });

  it('gemmes og læses igen, og en bane, der ikke kan ligge der mere, springes over', () => {
    const l = new Lufthavn(tilfaeldig(6));
    l.byg(10, 10, fri);
    l.byg(22, 30, fri);
    const gemt = JSON.parse(JSON.stringify(l.gem()));
    expect(Lufthavn.laes(gemt, fri).gem()).toEqual(gemt);
    expect(Lufthavn.laes(gemt, (k, r) => fri(k, r) && r < 20).baner).toHaveLength(1);
    expect(Lufthavn.laes({ v: 1, baner: [[1.5, 2, 'k'], [10, 10, 'x'], 'x'] }, fri).baner).toHaveLength(0);
    expect(Lufthavn.laes(null, fri).baner).toHaveLength(0);
  });
});
