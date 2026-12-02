import { describe, expect, it } from 'vitest';
import { Kort, lavTogkort, STANDARD_STOERRELSE, tilfaeldig } from './kort';

describe('Kort', () => {
  it('har n x n tern og starter med græs', () => {
    const k = new Kort(5);
    expect(k.stoerrelse).toBe(5);
    expect(k.hent(4, 4)).toBe('graes');
    expect(k.optael().graes).toBe(25);
  });

  it('husker terræn pr. tern', () => {
    const k = new Kort(4);
    k.saet(1, 2, 'vand');
    expect(k.hent(1, 2)).toBe('vand');
    expect(k.hent(2, 1)).toBe('graes');
  });

  it('afviser tern uden for kortet og mærkelige størrelser', () => {
    const k = new Kort(4);
    expect(k.indenfor(4, 0)).toBe(false);
    expect(k.indenfor(-1, 0)).toBe(false);
    expect(k.indenfor(1.5, 0)).toBe(false);
    expect(() => k.hent(4, 0)).toThrow();
    expect(() => k.saet(0, -1, 'skov')).toThrow();
    expect(() => new Kort(0)).toThrow();
    expect(() => new Kort(2.5)).toThrow();
  });
});

describe('tilfaeldig', () => {
  it('giver samme tal for samme frø, og tal mellem 0 og 1', () => {
    const a = tilfaeldig(42);
    const b = tilfaeldig(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('lavTogkort', () => {
  const kort = lavTogkort();

  it('er 48 x 48 tern som standard', () => {
    expect(STANDARD_STOERRELSE).toBe(48);
    expect(kort.stoerrelse).toBe(48);
  });

  it('er det samme hver gang', () => {
    const igen = lavTogkort();
    for (let r = 0; r < 48; r++) for (let k = 0; k < 48; k++) expect(igen.hent(k, r)).toBe(kort.hent(k, r));
  });

  it('er mest græs, med skov langs kanten, en sø og et bjerg', () => {
    const t = kort.optael();
    expect(t.graes / (48 * 48)).toBeGreaterThan(0.6);
    expect(t.skov).toBeGreaterThan(100);
    expect(t.vand).toBeGreaterThan(10);
    expect(t.bjerg).toBeGreaterThan(0);
    expect(kort.hent(0, 0)).toBe('skov');
  });

  it('har en stor eng midt på kortet', () => {
    for (let r = 18; r <= 30; r++) for (let k = 18; k <= 30; k++) expect(kort.hent(k, r), `${k},${r}`).toBe('graes');
  });

  it('kan laves i andre størrelser', () => {
    expect(lavTogkort(24).stoerrelse).toBe(24);
    expect(() => lavTogkort(12)).not.toThrow();
  });
});
