import { describe, expect, it } from 'vitest';
import { BANE_LAENGDE, baneTern, flyPunkt, HOEJDE, laesBaner, OMGANG, paaBane, placerBane, type Landingsbane } from './fly';

const bane: Landingsbane = { k: 10, r: 20, ret: 'oe', side: 1 };

describe('landingsbane og fly', () => {
  it('banen ligger på frit græs, mod øst om muligt, ellers mod syd', () => {
    const alt = () => true;
    expect(placerBane(12, 12, 48, alt)).toEqual({ k: 10, r: 12, ret: 'oe', side: 1 });
    // Noget i vejen mod øst: så skubbes banen, eller den lægges mod syd.
    expect(placerBane(12, 12, 48, (k) => k !== 14 && k !== 9 && k !== 11)).toMatchObject({ ret: 's', k: 12 });
    expect(placerBane(12, 12, 48, (k, r) => r !== 12 || k < 12)).toMatchObject({ ret: 's' });
    expect(placerBane(12, 12, 48, () => false)).toBeNull();
    // Runden flyves mod kortets midte.
    expect(placerBane(12, 40, 48, alt)!.side).toBe(-1);
    expect(baneTern({ k: 1, r: 2, ret: 's' })).toHaveLength(BANE_LAENGDE);
  });

  it('flyet venter, starter, flyver en runde i luften og lander på banen igen', () => {
    let hoejest = 0;
    let iLuften = 0;
    let forrige = flyPunkt(bane, 0);
    expect(forrige).toMatchObject({ z: 0, iLuften: false, motor: false });
    for (let t = 0; t <= OMGANG; t += 0.05) {
      const p = flyPunkt(bane, t);
      hoejest = Math.max(hoejest, p.z);
      if (p.iLuften) iLuften += 0.05;
      else expect(paaBane([bane], Math.round(p.x), Math.round(p.y)) || Math.hypot(p.x - 10, p.y - 20) < 1).toBe(true);
      // Ingen spring: flyet flytter sig jævnt.
      expect(Math.hypot(p.x - forrige.x, p.y - forrige.y)).toBeLessThan(0.3);
      expect(Math.hypot(p.rx, p.ry)).toBeCloseTo(1);
      forrige = p;
    }
    expect(hoejest).toBe(HOEJDE);
    expect(iLuften).toBeGreaterThan(OMGANG / 3);
    // Og en ny runde begynder samme sted.
    expect(flyPunkt(bane, OMGANG)).toEqual(flyPunkt(bane, 0));
  });

  it('runden flyves på banens side, og to fly en halv runde fra hinanden er ikke på banen samtidig', () => {
    let side = 0;
    for (let t = 0; t < OMGANG; t += 0.1) {
      const a = flyPunkt(bane, t);
      const b = flyPunkt(bane, t + OMGANG / 2);
      if (a.iLuften) side = Math.max(side, a.y - 20);
      expect(!a.iLuften && !b.iLuften && Math.hypot(a.x - b.x, a.y - b.y) < 1).toBe(false);
    }
    expect(side).toBeGreaterThan(6);
  });

  it('gemte baner læses igen, men ikke oven i hinanden eller på optagede tern', () => {
    const b2 = { k: 12, r: 18, ret: 's', side: -1 };
    expect(laesBaner([bane, b2, { k: 'x' }, null, { ...bane, r: 30 }], () => true)).toEqual([bane, { ...bane, r: 30 }]);
    expect(laesBaner([bane], (k) => k !== 12)).toEqual([]);
    expect(laesBaner('nej', () => true)).toEqual([]);
  });
});
