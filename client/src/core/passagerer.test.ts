import { describe, expect, it } from 'vitest';
import { afstandTilBy, byPaa, byTern, byVed, TOGKORT_BYER, type By } from './byer';
import { tilfaeldig } from './kort';
import { Spor, SporTraek, type Tern } from './spor';
import { STATIONSHOLD, Tog } from './tog';
import { ligeStykke, MAKS_VENTENDE, NY_PASSAGER, PLADSER, Passagerer } from './passagerer';

function traek(foer: Spor, sti: Tern[]): Spor {
  const t = new SporTraek(foer, () => true);
  t.start(sti[0][0], sti[0][1]);
  for (const [k, r] of sti.slice(1)) t.til(k, r);
  return t.slut();
}

/** To byer på et lille kort, med et lige spor i række 5 fra kol 1 til 18 forbi dem begge. */
const BYER: By[] = [
  { id: 0, farve: 'roed', k: 3, r: 2 },
  { id: 1, farve: 'blaa', k: 14, r: 2 },
];
const linje = () => traek(new Spor(20), Array.from({ length: 18 }, (_, i) => [1 + i, 5] as Tern));

describe('Byerne', () => {
  it('fylder 2 x 2 tern, og afstanden måles også på skrå', () => {
    const b = BYER[0];
    expect(byTern(b)).toEqual([[3, 2], [4, 2], [3, 3], [4, 3]]);
    expect(afstandTilBy(b, 4, 3)).toBe(0);
    expect(afstandTilBy(b, 5, 4)).toBe(1);
    expect(afstandTilBy(b, 6, 5)).toBe(2);
    expect(afstandTilBy(b, 3, 6)).toBe(3);
    expect(byPaa(BYER, 15, 3)?.id).toBe(1);
    expect(byPaa(BYER, 15, 4)).toBeUndefined();
  });

  it('en station hører til den nærmeste by højst to tern væk, aldrig inde i en by', () => {
    expect(byVed(BYER, 4, 5)?.id).toBe(0);
    expect(byVed(BYER, 13, 4)?.id).toBe(1);
    expect(byVed(BYER, 9, 5)).toBeUndefined();
    expect(byVed(BYER, 3, 2)).toBeUndefined();
  });

  it('togkortets byer ligger på græs med græs hele vejen rundt, langt fra hinanden', async () => {
    const { lavTogkort } = await import('./kort');
    const kort = lavTogkort();
    for (const b of TOGKORT_BYER) {
      for (let r = b.r - 1; r <= b.r + 2; r++) for (let k = b.k - 1; k <= b.k + 2; k++) expect(kort.hent(k, r)).toBe('graes');
      for (const c of TOGKORT_BYER) if (c !== b) expect(afstandTilBy(b, c.k, c.r)).toBeGreaterThan(6);
    }
    expect(new Set(TOGKORT_BYER.map((b) => b.farve)).size).toBe(TOGKORT_BYER.length);
  });
});

describe('Stationer', () => {
  it('bygges på et lige stykke spor ved en by, og en by har højst én', () => {
    const spor = linje();
    const t = new Passagerer(BYER);
    expect(t.byg(spor, 9, 5)).toBeUndefined(); // for langt fra byerne
    expect(t.byg(spor, 4, 6)).toBeUndefined(); // intet spor
    expect(t.byg(spor, 4, 5)).toEqual({ by: 0, k: 4, r: 5 });
    expect(t.byg(spor, 5, 5)).toEqual({ by: 0, k: 5, r: 5 });
    expect(t.stationer).toEqual([{ by: 0, k: 5, r: 5 }]);
    expect(t.byg(spor, 13, 5)?.by).toBe(1);
    expect(t.stationer).toHaveLength(2);
  });

  it('ikke på en ende, et sving eller et sporskifte, men gerne på et skråt lige stykke', () => {
    const spor = traek(linje(), [[4, 5], [4, 6], [4, 7]]); // et sporskifte i (4, 5)
    const t = new Passagerer(BYER);
    expect(ligeStykke(spor, 4, 5)).toBe(false);
    expect(t.byg(spor, 4, 5)).toBeUndefined();
    expect(t.byg(spor, 1, 5)).toBeUndefined(); // en ende
    const skraa = traek(new Spor(20), [[2, 7], [3, 6], [4, 5], [5, 4]]);
    expect(ligeStykke(skraa, 4, 5)).toBe(true);
    expect(t.byg(skraa, 4, 5)?.by).toBe(0);
  });

  it('forsvinder, når sporet under den bliver visket ud eller bliver til et sporskifte', () => {
    const spor = linje();
    const t = new Passagerer(BYER);
    t.byg(spor, 4, 5);
    t.byg(spor, 13, 5);
    t.tik(1);
    expect(t.venter(0)).toHaveLength(1);
    const nyt = traek(spor, [[13, 5], [13, 6], [13, 7]]);
    expect(t.tilpas(nyt)).toEqual([{ by: 1, k: 13, r: 5 }]);
    nyt.fjern(4, 5);
    expect(t.tilpas(nyt)).toEqual([{ by: 0, k: 4, r: 5 }]);
    expect(t.stationer).toEqual([]);
    expect(t.venter(0)).toEqual([]);
  });

  it('gemmes og læses igen, og det, der ikke passer, springes over', () => {
    const spor = linje();
    const t = new Passagerer(BYER);
    t.byg(spor, 4, 5);
    t.byg(spor, 13, 5);
    const ny = new Passagerer(BYER);
    ny.laes([...t.gem(), [1, 9, 5], 'x', [0, 4]], spor);
    expect(ny.gem()).toEqual([[0, 4, 5], [1, 13, 5]]);
    ny.laes(null, spor);
    expect(new Passagerer(BYER).gem()).toEqual([]);
  });
});

describe('Passagerer', () => {
  it('kommer først, når der er to stationer, og højst fire venter', () => {
    const spor = linje();
    const t = new Passagerer(BYER, tilfaeldig(3));
    t.byg(spor, 4, 5);
    expect(t.tik(10)).toEqual([]);
    t.byg(spor, 13, 5);
    for (let i = 0; i < 40; i++) t.tik(NY_PASSAGER);
    expect(t.venter(0)).toHaveLength(MAKS_VENTENDE);
    expect(t.venter(1)).toHaveLength(MAKS_VENTENDE);
    expect(t.venter(0).every((p) => p.til === 1)).toBe(true);
    expect(t.venter(1).every((p) => p.til === 0)).toBe(true);
  });

  it('stiger på ved deres by og af ved den by, de skal til', () => {
    const spor = linje();
    const t = new Passagerer(BYER, tilfaeldig(3));
    t.byg(spor, 4, 5);
    t.byg(spor, 13, 5);
    for (let i = 0; i < 10; i++) t.tik(NY_PASSAGER);
    const ved0 = t.holdVed(4, 5)!;
    expect(ved0.af).toEqual([]);
    expect(ved0.paa).toHaveLength(Math.min(PLADSER, MAKS_VENTENDE));
    expect(t.iToget).toHaveLength(ved0.paa.length);
    const ved1 = t.holdVed(13, 5)!;
    expect(ved1.af.map((p) => p.nr)).toEqual(ved0.paa.map((p) => p.nr));
    expect(t.leveret).toBe(ved0.paa.length);
    expect(t.iToget.every((p) => p.til === 0)).toBe(true);
    expect(t.holdVed(9, 5)).toBeUndefined();
  });

  it('kan ikke være flere i toget end der er pladser', () => {
    const byer: By[] = [...BYER, { id: 2, farve: 'gul', k: 8, r: 7 }];
    const spor = linje();
    const t = new Passagerer(byer, tilfaeldig(5));
    t.byg(spor, 4, 5);
    t.byg(spor, 13, 5);
    t.byg(spor, 9, 5);
    for (let i = 0; i < 10; i++) t.tik(NY_PASSAGER);
    t.holdVed(4, 5);
    t.holdVed(9, 5);
    expect(t.iToget.length).toBeLessThanOrEqual(PLADSER);
  });
});

describe('Toget ved en station', () => {
  it('holder, når midten af toget når stationen, og kører videre bagefter', () => {
    const spor = linje();
    const tog = Tog.paa(spor, 6, 5)!;
    const station = (k: number, r: number) => k === 10 && r === 5;
    let ved: [number, number] | null = null;
    let tid = 0;
    while (!ved && tid < 20) {
      ved = tog.opdater(spor, 0.05, station);
      tid += 0.05;
    }
    expect(ved).toEqual([10, 5]);
    const m = tog.midte(spor);
    expect(m.k).toBe(10);
    expect(m.t).toBeGreaterThanOrEqual(0.5);
    expect(m.t).toBeLessThan(0.6);
    // Det holder stille ved stationen ...
    for (let t = 0; t < STATIONSHOLD - 0.1; t += 0.05) expect(tog.opdater(spor, 0.05, station)).toBeNull();
    expect(tog.midte(spor)).toEqual(m);
    // ... og kører så videre uden at holde igen samme sted.
    for (let t = 0; t < 1; t += 0.05) expect(tog.opdater(spor, 0.05, station)).toBeNull();
    expect(tog.midte(spor).k).toBeGreaterThan(10);
  });

  it('holder igen, når det kommer tilbage fra enden', () => {
    const spor = linje();
    const tog = Tog.paa(spor, 6, 5)!;
    const station = (k: number, r: number) => k === 10 && r === 5;
    let gange = 0;
    for (let t = 0; t < 40; t += 0.05) if (tog.opdater(spor, 0.05, station)) gange++;
    expect(gange).toBeGreaterThanOrEqual(2);
  });

  it('holder også ved en station lige ved enden af sporet', () => {
    const spor = linje(); // fra kol 1 til 18, og toget kører mod vest
    const tog = Tog.paa(spor, 12, 5)!;
    const station = (k: number, r: number) => k === 2 && r === 5;
    let ved: [number, number] | null = null;
    for (let t = 0; t < 10 && !ved; t += 0.05) ved = tog.opdater(spor, 0.05, station);
    expect(ved).toEqual([2, 5]);
  });

  it('uden stationer kører toget som før', () => {
    const spor = linje();
    const a = Tog.paa(spor, 6, 5)!;
    const b = Tog.paa(spor, 6, 5)!;
    for (let t = 0; t < 5; t += 0.05) {
      a.opdater(spor, 0.05);
      b.opdater(spor, 0.05, () => false);
    }
    expect(a.front).toEqual(b.front);
  });
});

describe('Veje og byer', () => {
  it('veje kan ikke ligge i byernes huse', async () => {
    const { lavTogkort } = await import('./kort');
    const { vejKanLigge } = await import('./vej');
    const kan = vejKanLigge(lavTogkort());
    for (const b of TOGKORT_BYER) {
      for (const [k, r] of byTern(b)) expect(kan(k, r)).toBe(false);
      expect(kan(b.k - 1, b.r)).toBe(true);
    }
  });
});
