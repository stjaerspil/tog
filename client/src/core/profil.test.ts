// Kopieret fra age-of-stjaer @ 5732eca
import { describe, expect, it } from 'vitest';
import { GUEST, load, memoryStore, save, storageKey, type KeyValueStore } from './profil';

describe('storageKey', () => {
  it('bruger profilens id', () => {
    expect(storageKey('0193F0D2-7C1E-7A55-9D0A-3F0E8B6C2A11', 'fremskridt')).toBe(
      'stjaer:tog:0193f0d2-7c1e-7a55-9d0a-3f0e8b6c2a11:fremskridt',
    );
  });

  it('bruger gæst uden login eller med mærkeligt id', () => {
    expect(storageKey(null, 'album')).toBe(`stjaer:tog:${GUEST}:album`);
    expect(storageKey(undefined, 'album')).toBe(`stjaer:tog:${GUEST}:album`);
    expect(storageKey('a:b', 'album')).toBe(`stjaer:tog:${GUEST}:album`);
  });

  it('afviser ugyldige navne', () => {
    expect(() => storageKey(null, 'Fremskridt')).toThrow();
    expect(() => storageKey(null, '')).toThrow();
    expect(() => storageKey(null, 'a:b')).toThrow();
  });
});

describe('load og save', () => {
  it('gemmer og henter JSON', () => {
    const store = memoryStore();
    expect(save(store, 'k', { stjerner: 3 })).toBe(true);
    expect(load(store, 'k', { stjerner: 0 })).toEqual({ stjerner: 3 });
  });

  it('giver standardværdien, når data mangler eller er ødelagt', () => {
    const store = memoryStore();
    expect(load(store, 'mangler', 7)).toBe(7);
    store.setItem('ødelagt', '{ikke json');
    expect(load(store, 'ødelagt', 7)).toBe(7);
  });

  it('går ikke i stå, når lageret er fuldt', () => {
    const full: KeyValueStore = {
      ...memoryStore(),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(save(full, 'k', 1)).toBe(false);
  });
});
