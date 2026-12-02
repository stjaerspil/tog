import { describe, expect, it } from 'vitest';
import { Kort, lavTogkort } from './kort';
import { kanLigge, kanSkifte, sporslags } from './sporTerraen';
import { Spor, SporTraek } from './spor';

describe('Spor på terrænet', () => {
  it('græs er jord, vand er bro, bjerg er tunnel, og i skoven kan der ikke ligge spor', () => {
    expect(sporslags('graes')).toBe('jord');
    expect(sporslags('vand')).toBe('bro');
    expect(sporslags('vadested')).toBe('bro');
    expect(sporslags('bjerg')).toBe('tunnel');
    expect(sporslags('skov')).toBeNull();
    expect(sporslags('lava')).toBeNull();
  });

  it('et spor over en sø bliver en bro, og der kan ikke være et sporskifte på broen', () => {
    const kort = new Kort(10);
    for (let k = 4; k <= 6; k++) kort.saet(k, 5, 'vand');
    const t = new SporTraek(new Spor(10), kanLigge(kort), kanSkifte(kort));
    t.start(1, 5);
    for (let k = 2; k <= 9; k++) expect(t.til(k, 5)).toBe('spor');
    const s = t.slut();
    expect(s.antal()).toBe(9);
    // et træk på tværs af broen skærer ikke en krydsning
    const u = new SporTraek(s, kanLigge(kort), kanSkifte(kort));
    u.start(5, 2);
    for (let r = 3; r <= 8; r++) u.til(5, r);
    expect(u.slut().sider(5, 5)).toHaveLength(2);
  });

  it('i skoven siger sporet stadig nej', () => {
    const kort = new Kort(10);
    kort.saet(5, 5, 'skov');
    const t = new SporTraek(new Spor(10), kanLigge(kort), kanSkifte(kort));
    t.start(3, 5);
    t.til(4, 5);
    expect(t.til(5, 5)).toBe('nej');
  });

  it('togkortet har en bjergryg på engen, som et spor kan gå i tunnel igennem', () => {
    const kort = lavTogkort();
    const vej = Array.from({ length: 12 }, (_, i) => [5 + i, 26] as const);
    expect(vej.some(([k, r]) => kort.hent(k, r) === 'bjerg')).toBe(true);
    expect(vej.every(([k, r]) => kanLigge(kort)(k, r))).toBe(true);
  });
});
