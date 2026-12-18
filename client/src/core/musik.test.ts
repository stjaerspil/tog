// Kopieret fra age-of-stjaer @ 850eb31
import { describe, expect, it } from 'vitest';
import { blandListe, gemMusik, hentMusik, MUSIK_STYRKE, SPILLELISTE } from './musik';
import { memoryStore } from './profil';

describe('musik', () => {
  it('er tændt, til profilen slår den fra, og valget huskes pr. profil', () => {
    const s = memoryStore();
    expect(hentMusik(s, null)).toBe(true);
    gemMusik(s, 'abc-1', false);
    expect(hentMusik(s, 'abc-1')).toBe(false);
    expect(hentMusik(s, 'abc-2')).toBe(true);
    expect(s.getItem('stjaer:tog:abc-1:musik')).toBe('false');
    gemMusik(s, 'abc-1', true);
    expect(hentMusik(s, 'abc-1')).toBe(true);
  });

  it('tåler ødelagt gemt data', () => {
    const s = memoryStore();
    s.setItem('stjaer:tog:gaest:musik', '{ikke json');
    expect(hentMusik(s, null)).toBe(true);
  });

  it('har syv forskellige stykker', () => {
    expect(SPILLELISTE).toHaveLength(7);
    expect(new Set(SPILLELISTE).size).toBe(7);
  });

  it('blander alle stykker én gang pr. runde', () => {
    const runde = blandListe(SPILLELISTE, null, Math.random);
    expect([...runde].sort()).toEqual([...SPILLELISTE].sort());
  });

  it('spiller aldrig samme stykke to gange i træk, når en ny runde blandes', () => {
    for (let k = 0; k < 50; k++) {
      // Fast tal, der ville lægge 'byen' først.
      const runde = blandListe(['byen', 'damptoget', 'urvaerket'], 'byen', () => (k % 7) / 7);
      expect(runde[0]).not.toBe('byen');
      expect(runde).toHaveLength(3);
    }
    expect(blandListe(['a'], 'a', Math.random)).toEqual(['a']);
  });

  it('er lavere end lydeffekterne', () => {
    expect(MUSIK_STYRKE).toBeLessThan(1);
  });
});
