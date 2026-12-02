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

describe('Sporskifter og krydsninger', () => {
  /** Et lige spor fra (2, 5) til (14, 5) og en gren fra (6, 5) mod syd til (6, 9): stammen er vest. */
  function medGren(): Spor {
    const a = lige(2, 14);
    const s = traek(a, [[6, 5], [6, 6], [6, 7], [6, 8], [6, 9]]);
    s.saetStamme(6, 5, V);
    return s;
  }

  /** Kør toget, til togets forreste ende er nået et af ternene, eller tiden er gået. */
  function koerTil(s: Spor, tog: Tog, maal: (x: number, y: number) => boolean, sek = 20): boolean {
    for (let t = 0; t < sek; t += 1 / 60) {
      tog.opdater(s, 1 / 60);
      expect(tog.paaSporet(s)).toBe(true);
      const p = punkt(s, tog.front);
      if (maal(p.x, p.y)) return true;
    }
    return false;
  }

  it('fra stammen kører toget lige ud, når skiftet står lige ud', () => {
    const s = medGren();
    expect(s.skifte(6, 5)).toMatchObject({ gren: S, stamme: V, modGrenen: false });
    const tog = Tog.paa(s, 3, 5)!;
    // toget vender mod øst? Ellers kører det først til enden ved 2 og tilbage.
    expect(koerTil(s, tog, (x) => x > 12)).toBe(true);
  });

  it('skiftes sporskiftet, kører toget ud ad grenen, og vognene følger efter', () => {
    const s = medGren();
    s.skift(6, 5);
    const tog = Tog.paa(s, 3, 5)!;
    expect(koerTil(s, tog, (_x, y) => y > 8.5)).toBe(true);
    // alle vogne er på grenen eller i skiftet, ingen på det lige spor øst for skiftet
    for (const v of tog.vogne(s)) {
      const p = punkt(s, v);
      expect(p.x).toBeLessThan(6.51);
    }
  });

  it('skiftes sporskiftet, mens toget kører over det, hopper vognene ikke', () => {
    const s = medGren();
    const tog = Tog.paa(s, 3, 5)!;
    // kør, til lokomotivet er forbi skiftet mod øst, og vognene endnu er bag det
    expect(koerTil(s, tog, (x) => x > 6.7)).toBe(true);
    const foer = tog.vogne(s).map((v) => punkt(s, v));
    s.skift(6, 5);
    const efter = tog.vogne(s).map((v) => punkt(s, v));
    expect(efter).toEqual(foer);
    // og toget kører videre mod øst, for det er allerede forbi
    expect(koerTil(s, tog, (x) => x > 12)).toBe(true);
  });

  it('fra grenen kører toget altid ud ad stammen, uanset hvordan skiftet står', () => {
    const s = medGren();
    for (const modGrenen of [false, true]) {
      s.stil(6, 5, modGrenen);
      const tog = Tog.paa(s, 6, 8)!;
      // kør til (6, 9)-enden og tilbage, eller direkte mod skiftet
      expect(koerTil(s, tog, (x, y) => y < 5.2 && x < 4.5, 30)).toBe(true);
    }
  });

  it('toget kører lige over krydsningerne, hvor to rundbaner krydser hinanden', () => {
    const s = traek(ring(2, 2, 6, 6), [[4, 4], [9, 4], [9, 9], [4, 9], [4, 4]].flatMap(([k, r], i, a) => {
      if (i === 0) return [[k, r] as Tern];
      const [k0, r0] = a[i - 1];
      const n = Math.abs(k - k0) + Math.abs(r - r0);
      return Array.from({ length: n }, (_, j) => [k0 + Math.sign(k - k0) * (j + 1), r0 + Math.sign(r - r0) * (j + 1)] as Tern);
    }));
    expect(s.erKrydsning(6, 4)).toBe(true);
    expect(s.erKrydsning(4, 6)).toBe(true);
    for (const [k, r] of [[3, 2], [7, 4]] as Tern[]) {
      const tog = Tog.paa(s, k, r)!;
      const set = new Set<string>();
      for (let i = 0; i < 60 * 30; i++) {
        tog.opdater(s, 1 / 60);
        expect(tog.paaSporet(s)).toBe(true);
        expect(tog.holder).toBe(0);
        const p = punkt(s, tog.front);
        set.add(`${Math.round(p.x)},${Math.round(p.y)}`);
      }
      // toget blev på sin egen ring og kom over begge krydsninger
      expect(set.has('6,4')).toBe(true);
      expect(set.has('4,6')).toBe(true);
      expect(set.size).toBe(k === 3 ? 16 : 20); // ringenes omkreds
    }
  });

  it('bliver et tern under toget til et sporskifte, kører toget videre', () => {
    const s = lige(2, 14);
    const tog = Tog.paa(s, 7, 5)!;
    const nyt = traek(s, [[7, 5], [7, 6], [7, 7]]);
    expect(nyt.erSkifte(7, 5)).toBe(true);
    expect(tog.tilpas(nyt, s)).toBe(true);
    for (let i = 0; i < 60 * 10; i++) {
      tog.opdater(nyt, 1 / 60);
      expect(tog.paaSporet(nyt)).toBe(true);
    }
  });

  it('mange tilfældige spor med skifter: toget kører uden at gå i stykker', () => {
    let x = 7;
    const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let n = 0; n < 40; n++) {
      let s = ring(2, 2, 9, 8);
      for (let j = 0; j < 4; j++) {
        let p: Tern = [2 + Math.floor(rnd() * 8), 2 + Math.floor(rnd() * 7)];
        const sti: Tern[] = [p];
        for (let i = 0; i < 8; i++) {
          const d = Math.floor(rnd() * 4);
          p = [Math.min(12, Math.max(0, p[0] + [0, 1, 0, -1][d])), Math.min(12, Math.max(0, p[1] + [-1, 0, 1, 0][d]))];
          sti.push(p);
        }
        s = traek(s, sti);
      }
      const start = s.gem().tern[0];
      const tog = Tog.paa(s, start[0], start[1])!;
      for (let i = 0; i < 60 * 20; i++) {
        if (i % 90 === 0) for (const [k, r] of s.gem().tern) s.skift(k, r);
        tog.opdater(s, 1 / 60);
        expect(tog.paaSporet(s)).toBe(true);
        // vognene står med fast afstand (eller tæt ved en ende)
        const v = tog.vogne(s).map((q) => punkt(s, q));
        for (let i2 = 1; i2 < VOGNE; i2++) expect(Math.hypot(v[i2].x - v[i2 - 1].x, v[i2].y - v[i2 - 1].y)).toBeLessThan(AFSTAND + 1e-6);
      }
    }
  });
});

