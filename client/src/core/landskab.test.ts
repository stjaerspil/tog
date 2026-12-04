import { describe, expect, it } from 'vitest';
import { Kort } from './kort';
import { bjergHoejde, gemLandskab, kopierLandskab, laesLandskab, mal, penselTern, vandDybde } from './landskab';

describe('landskabets pensel', () => {
  it('maler 1 x 1, 2 x 2 og 3 x 3 tern omkring fingeren', () => {
    expect(penselTern(5, 5, 1)).toEqual([[5, 5]]);
    expect(penselTern(5, 5, 2)).toHaveLength(4);
    const tre = penselTern(5.2, 4.9, 3);
    expect(tre).toHaveLength(9);
    expect(tre[0]).toEqual([4, 4]);
    expect(tre[8]).toEqual([6, 6]);
  });

  it('maler kun, hvor det er tilladt, og ikke over guld og lava', () => {
    const kort = new Kort(8);
    kort.saet(1, 1, 'guld');
    const aendret = mal(kort, penselTern(1, 1, 3), 'skov', (k) => k !== 2);
    expect(aendret).toEqual([[0, 0], [1, 0], [0, 1], [0, 2], [1, 2]]);
    expect(kort.hent(1, 1)).toBe('guld');
    expect(kort.hent(2, 2)).toBe('graes');
    // Græs fjerner skoven igen.
    expect(mal(kort, [[0, 0]], 'graes', () => true)).toEqual([[0, 0]]);
    expect(kort.hent(0, 0)).toBe('graes');
    // Uden for kortet sker intet.
    expect(mal(kort, [[-1, 0], [9, 9]], 'vand', () => true)).toEqual([]);
  });

  it('gemmes og læses igen', () => {
    const kort = new Kort(6);
    mal(kort, penselTern(2, 2, 2), 'vand', () => true);
    kort.saet(5, 5, 'bjerg');
    const gemt = gemLandskab(kort);
    const nyt = new Kort(6);
    expect(laesLandskab(nyt, gemt)).toHaveLength(5);
    expect(gemLandskab(nyt)).toBe(gemt);
    // Noget, der ikke passer, ændrer intet.
    expect(laesLandskab(nyt, 'xyz')).toEqual([]);
    expect(laesLandskab(nyt, gemLandskab(new Kort(5)))).toEqual([]);
    expect(laesLandskab(nyt, null)).toEqual([]);
    // Tilbage til et andet kort (en ny profil starter fra det oprindelige).
    expect(kopierLandskab(nyt, new Kort(6))).toHaveLength(5);
    expect(nyt.optael().graes).toBe(36);
  });

  it('bjerge er højest midt i en stor gruppe, vand dybest midt i en sø', () => {
    const kort = new Kort(12);
    for (let r = 1; r <= 7; r++) for (let k = 1; k <= 7; k++) kort.saet(k, r, 'bjerg');
    expect(bjergHoejde(kort, 0, 0)).toBe(0);
    expect(bjergHoejde(kort, 1, 4)).toBe(1);
    expect(bjergHoejde(kort, 2, 4)).toBe(2);
    expect(bjergHoejde(kort, 4, 4)).toBe(3);
    expect(bjergHoejde(kort, 3, 3)).toBe(3);
    for (let r = 9; r <= 11; r++) for (let k = 0; k <= 3; k++) kort.saet(k, r, 'vand');
    expect(vandDybde(kort, 1, 10)).toBe(2);
    expect(vandDybde(kort, 3, 10)).toBe(1);
    expect(vandDybde(kort, 5, 10)).toBe(0);
  });
});
