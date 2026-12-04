// Kopieret fra age-of-stjaer @ 850eb31
import { describe, expect, it } from 'vitest';
import { gemMusik, hentMusik, MUSIK_STYRKE, naesteStykke, SPILLELISTE } from './musik';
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

  it('spiller stykkerne efter hinanden og starter forfra', () => {
    expect(SPILLELISTE[0]).toBe('boernemarch');
    expect(naesteStykke(0)).toBe(1);
    expect(naesteStykke(SPILLELISTE.length - 1)).toBe(0);
  });

  it('er lavere end lydeffekterne', () => {
    expect(MUSIK_STYRKE).toBeLessThan(1);
  });
});
