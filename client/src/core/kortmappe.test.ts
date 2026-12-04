import { describe, expect, it } from 'vitest';
import { memoryStore, storageKey } from './profil';
import {
  aftryk,
  flytGaestensKort,
  gemKort,
  harIndhold,
  hentKort,
  huskEfterLogin,
  kortTitel,
  laesIndsendt,
  MAKS_KORT,
  markerSendt,
  mineKort,
  nuvaerendeKort,
  saetKort,
  sletKort,
  tagEfterLogin,
  tilPortal,
} from './kortmappe';

const BARN = '0193f0d2-7c1e-7a55-9d0a-3f0e8b6c2a11';
const spor = (n: number) => ({ n: 48, v: 2, tern: Array.from({ length: n }, (_, i) => [i, 3, 5]) });

function medKort(spiller: string | null = BARN) {
  const s = memoryStore();
  s.setItem(storageKey(spiller, 'spor'), JSON.stringify(spor(4)));
  s.setItem(storageKey(spiller, 'vej'), JSON.stringify({ n: 48, v: 2, tern: [[1, 1, 2]] }));
  s.setItem(storageKey(spiller, 'liv'), JSON.stringify({ v: 1, liv: [['ko', 3, 4]] }));
  s.setItem(storageKey(spiller, 'musik'), 'false');
  s.setItem(storageKey(spiller, 'togkatalog'), JSON.stringify({ type: 'damp', vogne: 2 }));
  return s;
}

describe('kortet, der spilles på', () => {
  it('er alle spillerens nøgler undtagen musik og togkatalog, også dele, der kommer til senere', () => {
    const s = medKort();
    s.setItem(storageKey(BARN, 'landskab'), JSON.stringify({ v: 1, tern: [[2, 2, 'vand']] }));
    s.setItem(storageKey(null, 'spor'), JSON.stringify(spor(9)));
    s.setItem('stjaer:aos:noget', '1');
    expect(Object.keys(nuvaerendeKort(s, BARN))).toEqual(['landskab', 'liv', 'spor', 'vej']);
    expect(Object.keys(nuvaerendeKort(s, null))).toEqual(['spor']);
  });

  it('kan skiftes: det gamle forsvinder, musik og togkatalog bliver', () => {
    const s = medKort();
    saetKort(s, BARN, { spor: spor(1) });
    expect(nuvaerendeKort(s, BARN)).toEqual({ spor: spor(1) });
    expect(s.getItem(storageKey(BARN, 'musik'))).toBe('false');
    expect(s.getItem(storageKey(BARN, 'togkatalog'))).not.toBeNull();
  });

  it('er tomt, når listerne er tomme', () => {
    expect(harIndhold({})).toBe(false);
    expect(harIndhold({ spor: { n: 48, v: 2, tern: [] }, liv: { v: 1, liv: [] } })).toBe(false);
    expect(harIndhold({ spor: spor(1) })).toBe(true);
  });

  it('har samme fingeraftryk uanset rækkefølgen af nøglerne', () => {
    expect(aftryk({ a: { x: 1, y: [2] }, b: [] })).toBe(aftryk({ b: [], a: { y: [2], x: 1 } }));
    expect(aftryk({ spor: spor(1) })).not.toBe(aftryk({ spor: spor(2) }));
  });
});

describe('mine kort', () => {
  it('gemmer, henter og sletter et kort', () => {
    const s = medKort();
    const dele = nuvaerendeKort(s, BARN);
    const svar = gemKort(s, BARN, dele, 'data:image/png;base64,AA', 1000);
    expect(svar.ok && svar.nyt).toBe(true);
    if (!svar.ok) return;
    expect(mineKort(s, BARN).map((k) => k.id)).toEqual([svar.kort.id]);
    expect(hentKort(s, BARN, svar.kort.id)).toEqual(dele);
    // Mappen og de gemte kort er ikke en del af kortet.
    expect(Object.keys(nuvaerendeKort(s, BARN))).toEqual(['liv', 'spor', 'vej']);
    sletKort(s, BARN, svar.kort.id);
    expect(mineKort(s, BARN)).toEqual([]);
    expect(hentKort(s, BARN, svar.kort.id)).toBeNull();
  });

  it('gemmer ikke samme kort to gange og ikke et tomt kort', () => {
    const s = medKort();
    const dele = nuvaerendeKort(s, BARN);
    const a = gemKort(s, BARN, dele, 'b', 1000);
    const b = gemKort(s, BARN, dele, 'b', 2000);
    expect(b.ok && !b.nyt && a.ok && b.kort.id === a.kort.id).toBe(true);
    expect(gemKort(s, BARN, { spor: { n: 48, v: 2, tern: [] } }, 'b')).toEqual({ ok: false, grund: 'tomt' });
  });

  it('er fuld ved MAKS_KORT, og nyeste står først', () => {
    const s = memoryStore();
    for (let i = 0; i < MAKS_KORT; i++) expect(gemKort(s, BARN, { spor: spor(i + 1) }, 'b', 1000 + i).ok).toBe(true);
    expect(gemKort(s, BARN, { spor: spor(99) }, 'b', 5000)).toEqual({ ok: false, grund: 'fuld' });
    const l = mineKort(s, BARN);
    expect(l).toHaveLength(MAKS_KORT);
    expect(l[0].tid).toBe(1000 + MAKS_KORT - 1);
  });

  it('husker, at et kort er sendt til Borgmesteren', () => {
    const s = medKort();
    const svar = gemKort(s, BARN, nuvaerendeKort(s, BARN), 'b', 1000);
    if (!svar.ok) throw new Error('ikke gemt');
    markerSendt(s, BARN, svar.kort.id, 'p-1');
    expect(mineKort(s, BARN)[0].sendt).toBe('p-1');
  });

  it('tåler en ødelagt mappe', () => {
    const s = memoryStore();
    s.setItem(storageKey(BARN, 'mine-kort'), '{ikke json');
    expect(mineKort(s, BARN)).toEqual([]);
    s.setItem(storageKey(BARN, 'mine-kort'), JSON.stringify([{ id: 'ØØ' }, 7, null]));
    expect(mineKort(s, BARN)).toEqual([]);
  });
});

describe('kort til portalen', () => {
  it('sendes med version og læses igen, og ukendte eller farlige navne springes over', () => {
    const dele = { spor: spor(2), liv: { v: 1, liv: [] } };
    expect(laesIndsendt(tilPortal(dele))).toEqual(dele);
    expect(laesIndsendt({ version: 1, dele: { spor: 1, musik: false, 'kort-abc': 1, '../x': 1, 'Store': 1 } })).toEqual({ spor: 1 });
    for (const d of [null, 7, { version: 2, dele: {} }, { version: 1, dele: [] }, { version: 1 }]) expect(laesIndsendt(d)).toBeNull();
  });

  it('får en titel ud fra figuren og det, der er på kortet', () => {
    const dele = { spor: spor(84), vej: { tern: [[1, 1, 1]] }, liv: { v: 1, liv: [['ko', 1, 1]] } };
    expect(kortTitel(dele, 'Enhjørning')).toBe('Enhjørnings kort: 84 spor, 1 vej, 1 dyr');
    expect(kortTitel({}, null)).toBe('Et kort');
    expect(kortTitel(dele, 'x'.repeat(80)).length).toBeLessThanOrEqual(60);
  });
});

describe('efter login', () => {
  it('husker handlingen i et kvarter og kun én gang', () => {
    const s = memoryStore();
    huskEfterLogin(s, 'send', 1000);
    expect(tagEfterLogin(s, 2000)).toBe('send');
    expect(tagEfterLogin(s, 2000)).toBeNull();
    huskEfterLogin(s, 'gem', 1000);
    expect(tagEfterLogin(s, 1000 + 16 * 60 * 1000)).toBeNull();
  });

  it('flytter gæstens kort til spilleren og gemmer spillerens eget kort i mappen først', () => {
    const s = medKort(null);
    s.setItem(storageKey(BARN, 'spor'), JSON.stringify(spor(1)));
    const gaest = flytGaestensKort(s, BARN, () => 'b', 1000);
    expect(gaest).not.toBeNull();
    expect(nuvaerendeKort(s, BARN)).toEqual(gaest);
    const l = mineKort(s, BARN);
    expect(l).toHaveLength(1);
    expect(hentKort(s, BARN, l[0].id)).toEqual({ spor: spor(1) });
  });

  it('flytter intet, når gæstens kort er tomt', () => {
    const s = memoryStore();
    s.setItem(storageKey(BARN, 'spor'), JSON.stringify(spor(1)));
    expect(flytGaestensKort(s, BARN, () => 'b')).toBeNull();
    expect(nuvaerendeKort(s, BARN)).toEqual({ spor: spor(1) });
  });
});
