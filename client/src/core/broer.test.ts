import { describe, expect, it } from 'vitest';
import { Kort } from './kort';
import { Broer, findBroer, VIPPE_TID } from './broer';
import { Spor } from './spor';
import { sporLinje } from './sporLinje';

/** Et kort med en sø fra kol k0 til k1 og en vej på række 5 fra kol 1 til 14. */
function opstil(k0: number, k1: number) {
  const kort = new Kort(16);
  for (let r = 0; r < 16; r++) for (let k = k0; k <= k1; k++) kort.saet(k, r, 'vand');
  const vej = sporLinje(new Spor(16), [1, 5], { x: 14, y: 5 }, () => true).spor;
  return { kort, vej };
}

describe('vejbroer', () => {
  it('en kort bro er en vippebro, en lang en højbro', () => {
    const kort = opstil(5, 7);
    const [b] = findBroer(kort.vej, kort.kort);
    expect(b.type).toBe('vippe');
    expect(b.tern).toEqual([[5, 5], [6, 5], [7, 5]]);
    const lang = opstil(3, 10);
    const [h] = findBroer(lang.vej, lang.kort);
    expect(h.type).toBe('hoej');
    expect(h.tern).toHaveLength(8);
  });

  it('vippebroen åbner for en båd, når der ingen bil er på den, og lukker igen', () => {
    const { kort, vej } = opstil(5, 7);
    const broer = new Broer();
    broer.saet(vej, kort);
    expect(broer.lukket(6, 5)).toBe(false);
    expect(broer.kanSejle(6, 5)).toBe(false);
    // En båd kommer, men en bil er på broen: bilerne må ikke køre ud på den, og den venter.
    const baad = [{ x: 6, y: 6.5 }];
    expect(broer.opdater(0.5, baad, [{ x: 6, y: 5 }])).toEqual([]);
    expect(broer.lukket(5, 5)).toBe(true);
    expect(broer.liste[0].aaben).toBe(0);
    // Bilen er kørt: broen går op.
    expect(broer.opdater(0.1, baad, [])).toHaveLength(1);
    for (let i = 0; i < 20; i++) broer.opdater(VIPPE_TID / 10, baad, []);
    expect(broer.liste[0].aaben).toBe(1);
    expect(broer.kanSejle(6, 5)).toBe(true);
    // Båden er væk: ned igen, og bilerne kører.
    for (let i = 0; i < 20; i++) broer.opdater(VIPPE_TID / 10, [{ x: 6, y: 12 }], []);
    expect(broer.liste[0].aaben).toBe(0);
    expect(broer.lukket(6, 5)).toBe(false);
  });

  it('en højbro åbner aldrig, og bådene sejler under den', () => {
    const { kort, vej } = opstil(3, 10);
    const broer = new Broer();
    broer.saet(vej, kort);
    broer.opdater(1, [{ x: 6, y: 6 }], []);
    expect(broer.lukket(6, 5)).toBe(false);
    expect(broer.kanSejle(6, 5)).toBe(true);
  });
});
