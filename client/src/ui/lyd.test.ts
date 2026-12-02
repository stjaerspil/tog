// Kopieret fra age-of-stjaer @ 5732eca (kun lydbanken)
/** Lydbanken uden browser: hver lyd er kort, ikke for høj og har gyldige toner. */
import { describe, expect, it } from 'vitest';
import { LYDE, erLyd, varighed } from './lyde';

describe('Lydbanken', () => {
  it.each(Object.entries(LYDE))('%s er kort, ikke for høj og har gyldige toner', (_navn, l) => {
    expect(l.dele.length).toBeGreaterThan(0);
    expect(varighed(l)).toBeLessThanOrEqual(1.5);
    for (const d of l.dele) {
      expect(d.varighed).toBeGreaterThan(0);
      expect(d.styrke).toBeGreaterThan(0);
      expect(d.styrke).toBeLessThanOrEqual(0.3);
      if ('f' in d) {
        expect(d.f).toBeGreaterThanOrEqual(20);
        expect(d.f).toBeLessThanOrEqual(8000);
      }
    }
  });

  it('erLyd kender kun lydbankens navne', () => {
    expect(erLyd('floejt')).toBe(true);
    expect(erLyd('toString')).toBe(false);
    expect(erLyd(42)).toBe(false);
  });

  it('toget har sine egne lyde', () => {
    for (const n of ['klik', 'rundt', 'visk', 'saet', 'floejt', 'puf']) expect(erLyd(n), n).toBe(true);
  });
});
