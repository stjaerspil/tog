import { describe, expect, it } from 'vitest';
import { N, OE, S, Spor, SporTraek, V, ternPaaVejen, type Tern } from './spor';

const alt = () => true;

/** Træk fingeren gennem ternene og slip. */
function traek(foer: Spor, sti: Tern[], kanLigge: (k: number, r: number) => boolean = alt): Spor {
  const t = new SporTraek(foer, kanLigge);
  t.start(sti[0][0], sti[0][1]);
  for (const [k, r] of sti.slice(1)) t.til(k, r);
  return t.slut();
}

/** En lige vej fra a til b (samme række eller kolonne). */
function lige(a: Tern, b: Tern): Tern[] {
  const ud: Tern[] = [];
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  for (let i = 0; i <= n; i++) ud.push([a[0] + Math.sign(b[0] - a[0]) * i, a[1] + Math.sign(b[1] - a[1]) * i]);
  return ud;
}

/** Forbindelserne er gensidige, og skifterne er hele. */
function helt(s: Spor): void {
  expect(Spor.laes(s.gem(), s.n)).not.toBeNull();
}

describe('Spor', () => {
  it('forbindelser er gensidige og kan tages af igen', () => {
    const s = new Spor(5);
    s.forbind(1, 1, OE);
    expect(s.sider(1, 1)).toEqual([OE]);
    expect(s.sider(2, 1)).toEqual([V]);
    s.afbryd(2, 1, V);
    expect(s.antal()).toBe(0);
  });

  it('kan ikke gå ud over kortets kant', () => {
    const s = new Spor(3);
    expect(s.forbind(0, 0, N)).toBe(false);
    expect(s.antal()).toBe(0);
  });

  it('gemmes og læses igen', () => {
    const s = traek(new Spor(8), lige([1, 1], [5, 1]));
    const igen = Spor.laes(JSON.parse(JSON.stringify(s.gem())), 8);
    expect(igen?.lig(s)).toBe(true);
  });

  it('afviser et ødelagt gemt spor', () => {
    expect(Spor.laes(null, 8)).toBeNull();
    expect(Spor.laes({ n: 9, tern: [] }, 8)).toBeNull();
    expect(Spor.laes({ n: 8, tern: [[1, 1, 2]] }, 8)).toBeNull(); // naboen forbinder ikke tilbage
    expect(Spor.laes({ n: 8, tern: [[0, 0, 1], [0, 1, 4]] }, 8)).toBeNull(); // ud over kanten
    expect(Spor.laes({ n: 8, tern: [[1, 1, 7]] }, 8)).toBeNull(); // tre forbindelser uden naboer
    // et sporskifte (nord, øst, syd) med stammen, hvor der intet spor er, er gået i stykker
    const skifte = (m: number) => ({ n: 8, tern: [[3, 3, m], [3, 2, 4], [4, 3, 8], [3, 4, 1]] });
    expect(Spor.laes(skifte(7), 8)).not.toBeNull();
    expect(Spor.laes(skifte(7 | (3 << 4)), 8)).toBeNull(); // det gamle format: stammen i vest, hvor der intet spor er
    expect(Spor.laes({ n: 8, tern: [[3, 2, 4 | 64], [3, 3, 1]] }, 8)).toBeNull(); // skiftebits på et almindeligt stykke
    expect(Spor.laes({ n: 8, tern: [[9, 1, 2]] }, 8)).toBeNull();
    expect(Spor.laes({ n: 8, tern: [[1, 1, 2], [2, 1, 8]] }, 8, (k) => k !== 2)).toBeNull(); // på vand
  });
});

describe('Et træk med fingeren', () => {
  it('lige ud giver lige spor med en ende i hver side', () => {
    const s = traek(new Spor(10), lige([2, 5], [6, 5]));
    expect(s.sider(2, 5)).toEqual([OE]);
    for (let k = 3; k <= 5; k++) expect(s.sider(k, 5)).toEqual([OE, V]);
    expect(s.sider(6, 5)).toEqual([V]);
    expect(s.antal()).toBe(5);
  });

  it('et drej giver et sving', () => {
    const s = traek(new Spor(10), [...lige([2, 2], [4, 2]), ...lige([4, 3], [4, 5])]);
    expect(s.sider(4, 2)).toEqual([S, V]);
    helt(s);
  });

  it('et tryk uden at flytte fingeren lægger intet spor', () => {
    expect(traek(new Spor(10), [[3, 3]]).antal()).toBe(0);
  });

  it('slutter man, hvor man startede, bliver det en rundbane', () => {
    const t = new SporTraek(new Spor(10), alt);
    t.start(2, 2);
    for (const [k, r] of [[3, 2], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [2, 3]] as Tern[]) expect(t.til(k, r)).toBe('spor');
    expect(t.til(2, 2)).toBe('rundt');
    expect(t.til(1, 2)).toBe('intet'); // lukket
    const s = t.slut();
    expect(s.antal()).toBe(8);
    // hvert tern i ringen har præcis to forbindelser
    for (const [k, r] of t.sti) expect(s.sider(k, r)).toHaveLength(2);
    helt(s);
  });

  it('krydser fingeren sin egen vej, bliver løkken en rundbane, og halen falder væk', () => {
    // Start ude til venstre, kør ind og rundt i en ring, og kom tilbage over (3, 2).
    const t = new SporTraek(new Spor(10), alt);
    t.start(1, 2);
    for (const [k, r] of [[2, 2], [3, 2], [4, 2], [4, 3], [3, 3]] as Tern[]) t.til(k, r);
    expect(t.til(3, 2)).toBe('rundt');
    const s = t.slut();
    expect(s.antal()).toBe(4);
    expect(s.harSpor(1, 2)).toBe(false);
    for (const [k, r] of [[3, 2], [4, 2], [4, 3], [3, 3]] as Tern[]) expect(s.sider(k, r)).toHaveLength(2);
  });

  it('går fingeren tilbage, tages sporet tilbage', () => {
    const t = new SporTraek(new Spor(10), alt);
    t.start(2, 2);
    t.til(3, 2);
    t.til(4, 2);
    expect(t.til(3, 2)).toBe('tilbage');
    expect(t.sti).toEqual([[2, 2], [3, 2]]);
    expect(t.spor.harSpor(4, 2)).toBe(false);
  });

  it('et hurtigt træk springer ingen tern over (fingeren hopper to tern)', () => {
    const t = new SporTraek(new Spor(10), alt);
    t.start(2, 2);
    expect(t.til(4, 2)).toBe('intet');
  });

  it('starter man på en løs ende, kobles sporene sammen', () => {
    const a = traek(new Spor(10), lige([1, 5], [4, 5]));
    const s = traek(a, lige([4, 5], [8, 5]));
    for (let k = 2; k <= 7; k++) expect(s.sider(k, 5)).toEqual([OE, V]);
    helt(s);
  });

  it('slutter man på en løs ende, kobles sporene sammen', () => {
    const a = traek(new Spor(10), lige([5, 1], [5, 4]));
    const s = traek(a, lige([1, 4], [5, 4]));
    expect(s.sider(5, 4)).toEqual([N, V]);
    helt(s);
  });

  it('slippes fingeren lige ved siden af en løs ende, kobles enderne sammen', () => {
    const a = traek(new Spor(10), lige([5, 5], [8, 5]));
    const s = traek(a, lige([1, 5], [4, 5]));
    expect(s.sider(4, 5)).toEqual([OE, V]);
    expect(s.sider(5, 5)).toEqual([OE, V]);
    helt(s);
  });

  it('starter man lige ved siden af en løs ende, kobles enderne også', () => {
    const a = traek(new Spor(10), lige([1, 5], [3, 5]));
    const s = traek(a, lige([4, 5], [7, 5]));
    expect(s.sider(3, 5)).toEqual([OE, V]);
    expect(s.sider(4, 5)).toEqual([OE, V]);
  });

  it('en ende, der allerede har spor ved siden af i en kurve, kobles ikke forkert', () => {
    // to parallelle spor kobles ikke på langs, kun enderne
    const a = traek(new Spor(10), lige([1, 3], [6, 3]));
    const s = traek(a, lige([1, 4], [6, 4]));
    for (let k = 2; k <= 5; k++) expect(s.sider(k, 4)).toEqual([OE, V]);
    helt(s);
  });

  it('et spor lige tværs over et andet bliver en krydsning', () => {
    const a = traek(new Spor(10), lige([5, 1], [5, 8]));
    const s = traek(a, lige([1, 4], [8, 4]));
    expect(s.sider(5, 4)).toEqual([N, OE, S, V]);
    expect(s.erKrydsning(5, 4)).toBe(true);
    expect(s.sider(5, 3)).toEqual([N, S]); // det gamle spor er helt
    expect(s.udgang(5, 4, N)).toBe(S);
    expect(s.udgang(5, 4, V)).toBe(OE);
    helt(s);
  });

  it('drejer stien på et gammelt lige spor, bliver det et sporskifte, når de to veje deler en side', () => {
    const a = traek(new Spor(10), lige([5, 1], [5, 8]));
    // ind fra vest, drej mod nord på (5, 4), og videre: N og V er brugt, S er den gamle. N-V og N-S kan bo i et skifte.
    const s = traek(a, [[3, 4], [4, 4], [5, 4], [5, 3], [5, 2]]);
    expect(s.erSkifte(5, 4)).toBe(true);
    expect(s.skifte(5, 4)?.stamme).toBe(N);
    // to sving, der ikke deler en side, kan ikke være i samme tern: det nye vinder
    const b = traek(new Spor(10), [[5, 2], [5, 3], [5, 4], [6, 4], [7, 4]]);
    expect(b.sider(5, 4)).toEqual([N, OE]);
    const t = traek(b, [[3, 4], [4, 4], [5, 4], [5, 5], [5, 6]]);
    expect(t.sider(5, 4)).toEqual([S, V]);
    helt(t);
  });

  it('starter man midt på et spor og trækker til siden, bliver det et sporskifte', () => {
    const a = traek(new Spor(12), lige([5, 1], [5, 9]));
    const s = traek(a, lige([5, 5], [9, 5]));
    expect(s.sider(5, 5)).toEqual([N, OE, S]);
    const sk = s.skifte(5, 5)!;
    expect(sk.gren).toBe(OE);
    expect([N, S]).toContain(sk.stamme);
    expect(sk.modGrenen).toBe(false);
    // det gamle spor er helt
    expect(s.sider(5, 4)).toEqual([N, S]);
    expect(s.sider(5, 6)).toEqual([N, S]);
    helt(s);
  });

  it('slutter et træk midt på et spor fra siden, bliver det også et sporskifte', () => {
    const a = traek(new Spor(10), lige([5, 1], [5, 8]));
    const s = traek(a, lige([1, 4], [5, 4]));
    expect(s.sider(5, 4)).toEqual([N, S, V]);
    expect(s.skifte(5, 4)?.gren).toBe(V);
    helt(s);
  });

  it('grenen åbner sig den vej, sporet fortsætter: stammen ligger modsat', () => {
    const a = traek(new Spor(12), lige([5, 1], [5, 10]));
    // ud mod øst fra (5, 6), og så op mod nord: stammen er syd
    const s = traek(a, [[5, 6], [6, 6], [7, 6], [7, 5], [7, 4]]);
    expect(s.skifte(5, 6)).toMatchObject({ gren: OE, stamme: S });
    // og ned mod syd: stammen er nord
    const t = traek(a, [[5, 6], [6, 6], [7, 6], [7, 7]]);
    expect(t.skifte(5, 6)?.stamme).toBe(N);
  });

  it('starter man midt i et sving og trækker lige ud, bliver svinget et sporskifte med stammen i svinget', () => {
    // et sving i (5, 5) fra nord til øst
    const a = traek(new Spor(12), [[5, 2], [5, 3], [5, 4], [5, 5], [6, 5], [7, 5]]);
    expect(a.sider(5, 5)).toEqual([N, OE]);
    const s = traek(a, lige([5, 5], [5, 8]));
    expect(s.skifte(5, 5)).toMatchObject({ gren: OE, stamme: N, modGrenen: false });
    helt(s);
  });

  it('et sporskifte skifter vej ved et tryk, og toget kører fra stammen den valgte vej', () => {
    const a = traek(new Spor(12), lige([5, 1], [5, 9]));
    const s = traek(a, [[5, 5], [6, 5], [7, 5], [7, 4]]);
    const sk = s.skifte(5, 5)!;
    expect(sk.stamme).toBe(S);
    expect(s.udgang(5, 5, S)).toBe(N); // lige ud
    expect(s.skift(5, 5)).toBe(true);
    expect(s.udgang(5, 5, S)).toBe(OE); // mod grenen
    // fra de to andre sider kører toget altid ud ad stammen
    expect(s.udgang(5, 5, N)).toBe(S);
    expect(s.udgang(5, 5, OE)).toBe(S);
    expect(s.rute(5, 5, S, OE)).toBe(true);
    expect(s.rute(5, 5, N, S)).toBe(true);
    expect(s.rute(5, 5, N, OE)).toBe(false);
    // tilstanden gemmes
    const igen = Spor.laes(JSON.parse(JSON.stringify(s.gem())), 12)!;
    expect(igen.skifte(5, 5)?.modGrenen).toBe(true);
    expect(s.skift(5, 6)).toBe(false); // ikke et skifte
  });

  it('går stien lige gennem et sporskifte, bliver det ved med at være et skifte', () => {
    const a = traek(new Spor(12), lige([5, 1], [5, 9]));
    let s = traek(a, [[5, 5], [6, 5], [7, 5], [7, 4]]);
    s.skift(5, 5);
    s = traek(s, lige([5, 2], [5, 8]));
    expect(s.skifte(5, 5)).toMatchObject({ gren: OE, stamme: S, modGrenen: true });
    helt(s);
  });

  it('visker man en del af et sporskifte væk, bliver det et almindeligt stykke', () => {
    const a = traek(new Spor(12), lige([5, 1], [5, 9]));
    const s = traek(a, lige([5, 5], [8, 5]));
    s.skift(5, 5);
    s.fjern(6, 5);
    expect(s.sider(5, 5)).toEqual([N, S]);
    expect(s.gem().tern.every(([, , m]) => m < 256)).toBe(true);
    helt(s);
  });

  it('på broer og i tunneler (kanSkifte siger nej) er der højst to forbindelser som før', () => {
    const ikkeHer = (k: number) => k !== 5;
    const traekUden = (foer: Spor, sti: Tern[]) => {
      const t = new SporTraek(foer, alt, ikkeHer);
      t.start(sti[0][0], sti[0][1]);
      for (const [k, r] of sti.slice(1)) t.til(k, r);
      return t.slut();
    };
    const a = traekUden(new Spor(10), lige([5, 1], [5, 8]));
    const s = traekUden(a, lige([1, 4], [8, 4]));
    expect(s.sider(5, 4)).toEqual([OE, V]);
    const t = traekUden(a, lige([1, 4], [5, 4]));
    expect(t.sider(5, 4)).toHaveLength(2);
    expect(Spor.laes(s.gem(), 10, alt, ikkeHer)).not.toBeNull();
    // et gemt skifte, hvor der ikke må være skifter, afvises
    expect(Spor.laes(traek(a, lige([1, 4], [8, 4])).gem(), 10, alt, ikkeHer)).toBeNull();
  });

  it('spor kan kun ligge på græs: fingeren over vand siger nej, og sporet stopper', () => {
    const kanLigge = (k: number) => k !== 5;
    const t = new SporTraek(new Spor(10), kanLigge);
    t.start(2, 2);
    t.til(3, 2);
    t.til(4, 2);
    expect(t.til(5, 2)).toBe('nej');
    expect(t.til(6, 2)).toBe('intet');
    expect(t.slut().antal()).toBe(3);
    expect(new SporTraek(new Spor(10), kanLigge).start(5, 1)).toBe(false);
  });

  it('det gamle spor røres ikke, før trækket er slut', () => {
    const a = traek(new Spor(10), lige([5, 1], [5, 8]));
    const kopi = a.kopi();
    traek(a, lige([1, 4], [8, 4]));
    expect(a.lig(kopi)).toBe(true);
  });

  it('mange tilfældige træk giver altid et helt spor', () => {
    let s = new Spor(12);
    let x = 1;
    const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let n = 0; n < 300; n++) {
      const t = new SporTraek(s, (k, r) => (k + r * 3) % 11 !== 0);
      let p: Tern = [Math.floor(rnd() * 12), Math.floor(rnd() * 12)];
      t.start(p[0], p[1]);
      for (let i = 0; i < 20; i++) {
        const d = Math.floor(rnd() * 4);
        p = [p[0] + [0, 1, 0, -1][d], p[1] + [-1, 0, 1, 0][d]];
        t.til(p[0], p[1]);
      }
      s = t.slut();
      helt(s);
    }
  });
});

describe('Ternene på fingerens vej', () => {
  it('går fra tern til nabotern, også på skrå', () => {
    const v = ternPaaVejen({ x: 0, y: 0 }, { x: 3.2, y: 2.9 });
    expect(v.at(-1)).toEqual([3, 3]);
    let forrige: Tern = [0, 0];
    for (const t of v) {
      expect(Math.abs(t[0] - forrige[0]) + Math.abs(t[1] - forrige[1])).toBe(1);
      forrige = t;
    }
    expect(v).toHaveLength(6);
  });

  it('går aldrig forbi målet, heller ikke når fingeren slutter lige på et hjørne', () => {
    for (const [a, b] of [
      [{ x: 0, y: 0 }, { x: 0.5, y: -0.5 }],
      [{ x: 3.25, y: 4 }, { x: 3.5, y: 3.5 }],
      [{ x: 2, y: 2 }, { x: 1.5, y: 2.5 }],
      [{ x: 2, y: 2 }, { x: -0.5, y: -1.5 }],
    ]) {
      const v = ternPaaVejen(a, b);
      const slut: Tern = [Math.round(b.x) + 0, Math.round(b.y) + 0];
      const start: Tern = [Math.round(a.x), Math.round(a.y)];
      expect(v.length).toBe(Math.abs(slut[0] - start[0]) + Math.abs(slut[1] - start[1]));
      if (v.length) expect(v.at(-1)).toEqual(slut);
    }
  });

  it('giver intet, når fingeren bliver i samme tern', () => {
    expect(ternPaaVejen({ x: 2.1, y: 2.1 }, { x: 2.4, y: 1.7 })).toEqual([]);
  });

  it('følger fingeren tæt på hjørnet', () => {
    // lige over hjørnet ved (0,5; 0,5): fingeren rammer først kanten til højre, så den nederste
    expect(ternPaaVejen({ x: 0, y: 0.1 }, { x: 1, y: 0.8 })).toEqual([[1, 0], [1, 1]]);
  });
});
