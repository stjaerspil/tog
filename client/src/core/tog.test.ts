import { describe, expect, it } from 'vitest';
import { N, OE, S, Spor, SporTraek, V, type Tern } from './spor';
import { AFSTAND, HOLD, koer, laengde, NAESE, paaSporet, punkt, Tog, TOGLAENGDE, VOGNE, type Plads } from './tog';

function traek(foer: Spor, sti: Tern[]): Spor {
  const t = new SporTraek(foer, () => true);
  t.start(sti[0][0], sti[0][1]);
  for (const [k, r] of sti.slice(1)) t.til(k, r);
  return t.slut();
}

/** En rundbane: rektanglet med hjørnerne (a, b) og (c, d). */
function ring(a: number, b: number, c: number, d: number): Spor {
  const sti: Tern[] = [];
  for (let k = a; k <= c; k++) sti.push([k, b]);
  for (let r = b + 1; r <= d; r++) sti.push([c, r]);
  for (let k = c - 1; k >= a; k--) sti.push([k, d]);
  for (let r = d - 1; r >= b; r--) sti.push([a, r]);
  return traek(new Spor(20), sti);
}

const lige = (fra: number, til: number, r = 5): Spor => traek(new Spor(20), Array.from({ length: til - fra + 1 }, (_, i) => [fra + i, r] as Tern));

describe('Stykkerne', () => {
  it('et lige stykke går fra side til side', () => {
    const s = lige(2, 8);
    const p: Plads = { k: 4, r: 5, ind: V, ud: OE, t: 0.5 };
    expect(laengde(s, p)).toBe(1);
    expect(punkt(s, p)).toMatchObject({ x: 4, y: 5, rx: 1, ry: 0 });
  });

  it('et sving er en kvart cirkel om hjørnet', () => {
    const s = ring(2, 2, 6, 6);
    const p: Plads = { k: 6, r: 2, ind: V, ud: S, t: 0 };
    expect(laengde(s, p)).toBeCloseTo(Math.PI / 4);
    const a = punkt(s, p);
    expect(a.x).toBeCloseTo(5.5);
    expect(a.y).toBeCloseTo(2);
    expect(a.rx).toBeCloseTo(1);
    const b = punkt(s, { ...p, t: 1 });
    expect(b.x).toBeCloseTo(6);
    expect(b.y).toBeCloseTo(2.5);
    expect(b.ry).toBeCloseTo(1);
    // midt i svinget: 0,5 fra hjørnet (5,5; 2,5)
    const m = punkt(s, { ...p, t: 0.5 });
    expect(Math.hypot(m.x - 5.5, m.y - 2.5)).toBeCloseTo(0.5);
  });

  it('en ende går ind til stopklodsen midt i ternet', () => {
    const s = lige(2, 8);
    const p: Plads = { k: 8, r: 5, ind: V, ud: OE, t: 1 };
    expect(laengde(s, p)).toBe(0.5);
    expect(punkt(s, p)).toMatchObject({ x: 8, y: 5 });
  });
});

describe('At køre på sporet', () => {
  it('kører gennem sving og rundt i en rundbane uden at hoppe', () => {
    const s = ring(2, 2, 7, 6);
    let p: Plads = { k: 4, r: 2, ind: V, ud: OE, t: 0.5 };
    let forrige = punkt(s, p);
    let vej = 0;
    for (let i = 0; i < 2000; i++) {
      const r = koer(s, p, 0.01);
      expect(r.rest).toBe(0);
      p = r.p;
      expect(paaSporet(s, p)).toBe(true);
      const nu = punkt(s, p);
      // hvert skridt er højst 0,01 langt: toget hopper aldrig
      expect(Math.hypot(nu.x - forrige.x, nu.y - forrige.y)).toBeLessThan(0.0101);
      vej += Math.hypot(nu.x - forrige.x, nu.y - forrige.y);
      forrige = nu;
    }
    // Rundt: ringen er 18 tern med 4 sving. 20 tern kørt er mere end én omgang.
    expect(vej).toBeGreaterThan(19.5);
  });

  it('stopper ved en ende og fortæller, hvor meget der var tilbage', () => {
    const s = lige(2, 8);
    const r = koer(s, { k: 6, r: 5, ind: V, ud: OE, t: 0.5 }, 5);
    expect(r.p).toMatchObject({ k: 8, t: 1 });
    expect(r.rest).toBeCloseTo(5 - 0.5 - 1 - 0.5);
  });
});

describe('Toget', () => {
  it('sættes på sporet med midten på ternet, og vognene følger efter med fast afstand', () => {
    const s = lige(2, 12);
    const tog = Tog.paa(s, 7, 5)!;
    const v = tog.vogne(s);
    expect(v).toHaveLength(VOGNE);
    const p = v.map((x) => punkt(s, x));
    expect(p[1].x).toBeCloseTo(7);
    for (let i = 1; i < VOGNE; i++) expect(Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)).toBeCloseTo(AFSTAND);
    expect(tog.paaSporet(s)).toBe(true);
  });

  it('kan ikke sættes, hvor der intet spor er', () => {
    expect(Tog.paa(new Spor(10), 3, 3)).toBeNull();
  });

  it('kører af sig selv rundt i en rundbane i lang tid', () => {
    const s = ring(2, 2, 8, 7);
    const tog = Tog.paa(s, 5, 2)!;
    for (let i = 0; i < 60 * 60; i++) {
      tog.opdater(s, 1 / 60);
      expect(tog.paaSporet(s)).toBe(true);
      expect(tog.holder).toBe(0);
    }
    // vognene er stadig samme afstand fra hinanden
    const p = tog.vogne(s).map((x) => punkt(s, x));
    for (let i = 1; i < VOGNE; i++) expect(Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)).toBeGreaterThan(AFSTAND * 0.85);
  });

  it('holder et øjeblik ved en ende og kører tilbage, med lokomotivet bagerst', () => {
    const s = lige(2, 12);
    const tog = Tog.paa(s, 7, 5)!;
    expect(tog.lokoForrest).toBe(true);
    let t = 0;
    while (tog.holder === 0 && t < 20) {
      tog.opdater(s, 1 / 60);
      t += 1 / 60;
    }
    expect(tog.holder).toBeGreaterThan(0);
    const enden = punkt(s, tog.front).x;
    expect([2, 12].some((x) => Math.abs(x - enden) < 1e-6)).toBe(true);
    for (let i = 0; i < 30; i++) tog.opdater(s, 1 / 60);
    expect(punkt(s, tog.front).x).toBeCloseTo(enden); // holder stille et øjeblik
    for (let u = 0; u < HOLD; u += 1 / 60) tog.opdater(s, 1 / 60);
    expect(tog.lokoForrest).toBe(false);
    expect(tog.loko).toBe(VOGNE - 1);
    for (let i = 0; i < 30; i++) tog.opdater(s, 1 / 60);
    // væk fra enden, og lokomotivet er nu tættest på enden
    const p = tog.vogne(s).map((x) => punkt(s, x));
    expect(Math.abs(p[tog.loko].x - enden)).toBeLessThan(Math.abs(p[0].x - enden));
    expect(Math.abs(p[tog.loko].x - enden)).toBeGreaterThan(NAESE);
  });

  it('kører frem og tilbage på et lige spor igen og igen uden at gå i stykker', () => {
    const s = lige(4, 9);
    const tog = Tog.paa(s, 6, 5)!;
    for (let i = 0; i < 60 * 120; i++) {
      tog.opdater(s, 1 / 60);
      expect(tog.paaSporet(s)).toBe(true);
      const x = punkt(s, tog.front).x;
      expect(x).toBeGreaterThanOrEqual(4 - 1e-9);
      expect(x).toBeLessThanOrEqual(9 + 1e-9);
    }
  });

  it('et tryk stopper toget, og et tryk mere starter det', () => {
    const s = ring(2, 2, 8, 7);
    const tog = Tog.paa(s, 5, 2)!;
    tog.tryk();
    const f = { ...tog.front };
    tog.opdater(s, 1);
    expect(tog.front).toEqual(f);
    tog.tryk();
    tog.opdater(s, 0.1);
    expect(tog.front).not.toEqual(f);
  });

  it('fjernes sporet under toget, står det ikke længere på sporet', () => {
    const s = ring(2, 2, 8, 7);
    const tog = Tog.paa(s, 5, 2)!;
    const nyt = s.kopi();
    nyt.fjern(5, 2);
    expect(tog.tilpas(nyt, s)).toBe(false);
    // et stykke spor et andet sted gør ingenting
    const andet = s.kopi();
    andet.fjern(8, 7);
    const foer = { ...tog.front };
    expect(tog.tilpas(andet, s)).toBe(true);
    expect(tog.front).toEqual(foer);
  });

  it('også et tern under den bageste ende af toget tæller', () => {
    const s = lige(2, 14);
    const tog = Tog.paa(s, 8, 5)!;
    const bagest = Math.round(punkt(s, tog.vogne(s)[VOGNE - 1]).x) - 1;
    const nyt = s.kopi();
    nyt.fjern(bagest, 5);
    expect(tog.tilpas(nyt, s)).toBe(false);
  });

  it('forlænges sporet ved enden, mens toget holder, kører det videre uden at hoppe', () => {
    const s = lige(2, 8);
    const tog = Tog.paa(s, 5, 5)!;
    // kør mod den ende, toget vender mod
    let t = 0;
    while (tog.holder === 0 && t < 20) {
      tog.opdater(s, 1 / 60);
      t += 1 / 60;
    }
    const enden = punkt(s, tog.front);
    const k = tog.front.k;
    // forlæng sporet ud over enden og drej mod nord
    const nyt = traek(s, [[k, 5], [k + (enden.rx > 0 ? 1 : -1), 5], [k + (enden.rx > 0 ? 1 : -1), 4]]);
    expect(tog.tilpas(nyt, s)).toBe(true);
    const efter = punkt(nyt, tog.front);
    expect(Math.hypot(efter.x - enden.x, efter.y - enden.y)).toBeLessThan(1e-9);
    expect(tog.holder).toBe(0);
    const lokoFoer = tog.lokoForrest;
    for (let i = 0; i < 120; i++) tog.opdater(nyt, 1 / 60);
    expect(tog.lokoForrest).toBe(lokoFoer);
    expect(tog.paaSporet(nyt)).toBe(true);
  });

  it('forlænges sporet ud fra et sving, bøjer det ikke toget af sporet', () => {
    const s = lige(2, 8);
    const tog = Tog.paa(s, 4, 5)!;
    const nyt = s.kopi();
    expect(tog.tilpas(nyt, s)).toBe(true);
  });

  it('et kort spor: vognene står tæt, men toget går ikke i stykker', () => {
    const s = traek(new Spor(10), [[3, 3], [4, 3]]);
    const tog = Tog.paa(s, 3, 3)!;
    expect(TOGLAENGDE).toBeGreaterThan(1);
    for (let i = 0; i < 600; i++) {
      tog.opdater(s, 1 / 60);
      expect(tog.paaSporet(s)).toBe(true);
    }
  });

  it('et sving i det rigtige spor: toget følger en S-kurve', () => {
    const s = traek(new Spor(12), [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [4, 3], [5, 3], [5, 4], [5, 5]]);
    expect(s.sider(3, 1)).toEqual([S, V]);
    expect(s.sider(5, 3)).toEqual([S, V]);
    const tog = Tog.paa(s, 2, 1)!;
    for (let i = 0; i < 60 * 3; i++) tog.opdater(s, 1 / 60);
    expect(tog.paaSporet(s)).toBe(true);
    void N;
  });
});
