/**
 * Sporet: hvert tern kan have spor, der forbinder to af ternets otte sider: fire lige sider (nord, øst, syd, vest)
 * og fire hjørner (nordøst, sydøst, sydvest, nordvest). Et spor mod et hjørne går skråt til nabotern på skrå
 * (Martins ønske 3/12: skrå spor i stedet for trapper af sving). Set på skærmen er de skrå spor vandrette og lodrette.
 *
 * Et stykke med to forbindelser kan være lige, et let sving (45 grader) eller et kvart sving (90 grader). Skarpere
 * kan et tog ikke dreje. Et tern med kun én forbindelse er en ende med en stopklods midt i ternet.
 *
 * Et tern kan også have tre eller fire forbindelser:
 * - Tre er et sporskifte (som på en legetøjsbane): den ene side er stammen, og fra den kan toget køre ud ad begge de to andre.
 *   Den vej, der er mest lige, er "lige ud" (hovedet), den anden er grenen. Kommer toget fra stammen, kører det lige
 *   ud eller ud ad grenen, alt efter hvordan skiftet står. Kommer det fra en af de to andre sider, kører det altid ud
 *   ad stammen.
 * - Fire er en krydsning af to lige spor: toget kører altid lige over.
 *
 * Ingen Phaser og intet DOM her, så reglerne kan testes uden browser.
 *
 * Siderne: nord er raek - 1, øst kol + 1, syd raek + 1, vest kol - 1, og hjørnerne er begge dele. Forbindelser er
 * altid gensidige: forbinder ternet mod øst, forbinder naboen mod vest. To skrå spor må ikke krydse hinanden i et
 * hjørne, hvor intet tern er (`hjoerneOptaget`).
 *
 * Hvert tern er 12 bit: bit 0-7 er forbindelserne, bit 8-10 er stammens side og bit 11 er sat, når skiftet står mod
 * grenen. Bit 8-11 bruges kun på et sporskifte og er ellers 0.
 */

export type Side = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const N: Side = 0;
export const NOE: Side = 1;
export const OE: Side = 2;
export const SOE: Side = 3;
export const S: Side = 4;
export const SV: Side = 5;
export const V: Side = 6;
export const NV: Side = 7;
export const SIDER: readonly Side[] = [N, NOE, OE, SOE, S, SV, V, NV];
/** De fire lige sider. */
export const LIGE_SIDER: readonly Side[] = [N, OE, S, V];

/** Skridtet til naboen på hver side. */
export const DK = [0, 1, 1, 1, 0, -1, -1, -1] as const;
export const DR = [-1, -1, 0, 1, 1, 1, 0, -1] as const;

export const modsat = (s: Side): Side => ((s + 4) % 8) as Side;
/** Er siden et hjørne (sporet går skråt)? */
export const skraa = (s: Side): boolean => s % 2 === 1;
/** Hvor langt der er mellem to sider, i ottendedele af en omgang (0 til 4). */
export function afstand(a: Side, b: Side): number {
  const d = Math.abs(a - b);
  return Math.min(d, 8 - d);
}
/** Kan toget køre gennem et tern fra siden a til siden b? Lige (4), let sving (3) eller kvart sving (2). */
export const kanKoere = (a: Side, b: Side): boolean => afstand(a, b) >= 2;

const bit = (s: Side) => 1 << s;
const SIDE_BITS = 0xff;
const STAMME = 8;
const MOD_GRENEN = 1 << 11;
const ALLE_BITS = 0xfff;
/** Siderne i bitsene m. */
const siderAf = (m: number): Side[] => SIDER.filter((s) => m & bit(s));
const antalSider = (m: number): number => siderAf(m & SIDE_BITS).length;

/**
 * Et sporskifte med siderne m og stammen st: hovedet (vejen lige ud, den mest lige) og grenen. Undefined, hvis st
 * ikke kan være stamme (toget skal kunne køre fra stammen ud ad begge de andre sider).
 */
export function skifteVeje(m: number, st: Side): { hoved: Side; gren: Side } | undefined {
  if (!(m & bit(st))) return undefined;
  const andre = siderAf(m & SIDE_BITS).filter((x) => x !== st);
  if (andre.length !== 2 || !andre.every((x) => kanKoere(st, x))) return undefined;
  const [a, b] = andre;
  const da = afstand(st, a);
  const db = afstand(st, b);
  // Ved lige afstand (et Y) er hovedet det, der ligger først med uret fra stammen.
  const aFoerst = da > db || (da === db && (a - st + 8) % 8 < (b - st + 8) % 8);
  return aFoerst ? { hoved: a, gren: b } : { hoved: b, gren: a };
}

/** Er siderne m en krydsning (to lige spor over hinanden)? */
function krydsning(m: number): boolean {
  const ss = siderAf(m & SIDE_BITS);
  return ss.length === 4 && ss.every((x) => (m & bit(modsat(x))) !== 0);
}

/** Kan et tern have bitsene v (forbindelser, stamme og stilling)? */
export function gyldig(v: number): boolean {
  if (!Number.isInteger(v) || v < 1 || v > ALLE_BITS) return false;
  const m = v & SIDE_BITS;
  const ss = siderAf(m);
  switch (ss.length) {
    case 1:
      return v === m;
    case 2:
      return v === m && kanKoere(ss[0], ss[1]);
    case 3:
      return !!skifteVeje(m, ((v >> STAMME) & 7) as Side);
    case 4:
      return v === m && krydsning(m);
    default:
      return false;
  }
}

export type Tern = readonly [number, number];
export const ens = (a: Tern, b: Tern): boolean => a[0] === b[0] && a[1] === b[1];

/** Den side af a, der vender mod nabotern b (også på skrå). Undefined, hvis de ikke er naboer. */
export function sideMod(a: Tern, b: Tern): Side | undefined {
  const dk = b[0] - a[0];
  const dr = b[1] - a[1];
  return SIDER.find((s) => DK[s] === dk && DR[s] === dr);
}

/**
 * Sporet, som det gemmes: kortets størrelse, formatet og hvert tern med spor som [kol, raek, bits]. Uden `v` er det
 * det gamle format med fire sider (bit 0-3 sider, 4-5 stamme, 6 mod grenen), som læses om.
 */
export interface GemtSpor {
  n: number;
  v?: 2;
  tern: [number, number, number][];
}

/** Et tern i det gamle format med fire sider som bits i det nye. */
function fraGammelt(m: number): number {
  let ny = 0;
  for (let s = 0; s < 4; s++) if (m & (1 << s)) ny |= 1 << (2 * s);
  if (antalSider(ny) === 3) ny |= (2 * ((m >> 4) & 3)) << STAMME;
  if (m & 64) ny |= MOD_GRENEN;
  return ny;
}

export class Spor {
  readonly n: number;
  private readonly m: Uint16Array;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 256) throw new Error(`Ugyldig størrelse: ${n}`);
    this.n = n;
    this.m = new Uint16Array(n * n);
  }

  indenfor(k: number, r: number): boolean {
    return Number.isInteger(k) && Number.isInteger(r) && k >= 0 && r >= 0 && k < this.n && r < this.n;
  }

  /** Ternets forbindelser som bits (bit s for siden s). 0 uden for kortet. */
  maske(k: number, r: number): number {
    return this.indenfor(k, r) ? this.m[r * this.n + k] & SIDE_BITS : 0;
  }

  /** Er ternet et sporskifte (tre forbindelser)? */
  erSkifte(k: number, r: number): boolean {
    return antalSider(this.maske(k, r)) === 3;
  }

  /** Er ternet en krydsning (fire forbindelser)? */
  erKrydsning(k: number, r: number): boolean {
    return antalSider(this.maske(k, r)) === 4;
  }

  /** Sporskiftets stamme, hoved (lige ud), gren, og om det står mod grenen. Undefined uden et sporskifte. */
  skifte(k: number, r: number): { stamme: Side; hoved: Side; gren: Side; modGrenen: boolean } | undefined {
    if (!this.erSkifte(k, r)) return undefined;
    const v = this.m[r * this.n + k];
    const stamme = ((v >> STAMME) & 7) as Side;
    const veje = skifteVeje(v & SIDE_BITS, stamme);
    if (!veje) return undefined;
    return { stamme, ...veje, modGrenen: (v & MOD_GRENEN) !== 0 };
  }

  /** Sæt sporskiftets stamme. Skifter stammen, står skiftet bagefter lige ud. */
  saetStamme(k: number, r: number, s: Side): boolean {
    if (!this.erSkifte(k, r)) return false;
    const i = r * this.n + k;
    if (!skifteVeje(this.m[i] & SIDE_BITS, s)) return false;
    if (((this.m[i] >> STAMME) & 7) === s) return true;
    this.m[i] = (this.m[i] & SIDE_BITS) | (s << STAMME);
    return true;
  }

  /** Stil sporskiftet mod grenen (true) eller lige ud (false). */
  stil(k: number, r: number, modGrenen: boolean): boolean {
    if (!this.erSkifte(k, r)) return false;
    const i = r * this.n + k;
    this.m[i] = modGrenen ? this.m[i] | MOD_GRENEN : this.m[i] & ~MOD_GRENEN;
    return true;
  }

  /** Et tryk på sporskiftet: det skifter vej. Giver false, hvis ternet ikke er et sporskifte. */
  skift(k: number, r: number): boolean {
    const sk = this.skifte(k, r);
    return !!sk && this.stil(k, r, !sk.modGrenen);
  }

  /**
   * Den side, toget kører ud ad, når det kommer ind ad `ind`. En ende fører fra siden ind til midten (og fra midten
   * ud igen), så der er det siden lige overfor.
   */
  udgang(k: number, r: number, ind: Side): Side {
    const ss = this.sider(k, r);
    switch (ss.length) {
      case 1:
        return ind === ss[0] ? modsat(ss[0]) : ss[0];
      case 2:
        return ss.includes(ind) ? ss.find((x) => x !== ind)! : modsat(ind);
      case 3: {
        const sk = this.skifte(k, r);
        if (!sk) return modsat(ind);
        if (ind !== sk.stamme) return sk.stamme;
        return sk.modGrenen ? sk.gren : sk.hoved;
      }
      default:
        return modsat(ind);
    }
  }

  /**
   * Kan toget køre gennem ternet fra siden a til siden b? På en ende kører toget fra siden ind til stopklodsen eller
   * ud igen (a og b ligger over for hinanden, og den ene er endens side). Et sporskifte har to veje, begge fra
   * stammen, uanset hvordan det står.
   */
  rute(k: number, r: number, a: Side, b: Side): boolean {
    if (a === b) return false;
    const m = this.maske(k, r);
    switch (antalSider(m)) {
      case 1:
        return b === modsat(a) && ((m & bit(a)) !== 0 || (m & bit(b)) !== 0);
      case 2:
        return (m & bit(a)) !== 0 && (m & bit(b)) !== 0;
      case 3: {
        const sk = this.skifte(k, r);
        if (!sk) return false;
        const anden = a === sk.stamme ? b : b === sk.stamme ? a : undefined;
        return anden === sk.gren || anden === sk.hoved;
      }
      case 4:
        return b === modsat(a) && (m & bit(a)) !== 0;
      default:
        return false;
    }
  }

  /** Efter en ændring: et tern, der ikke er et sporskifte, har ingen skiftebits, og et sporskifte får en stamme, der kan. */
  ret(k: number, r: number): void {
    if (!this.indenfor(k, r)) return;
    const i = r * this.n + k;
    const v = this.m[i];
    const sider = v & SIDE_BITS;
    const ss = siderAf(sider);
    if (ss.length === 2 && !kanKoere(ss[0], ss[1])) {
      // Et sporskifte har mistet en vej, og de to, der er tilbage, er for skarpe til toget: den ene tages også af.
      this.m[i] = sider;
      this.afbryd(k, r, ss[1]);
      return;
    }
    if (ss.length !== 3) {
      this.m[i] = sider;
      return;
    }
    if (skifteVeje(sider, ((v >> STAMME) & 7) as Side)) return;
    const st = siderAf(sider).find((x) => skifteVeje(sider, x));
    this.m[i] = sider | ((st ?? 0) << STAMME);
  }

  /** Ternets forbindelser, med uret fra nord. */
  sider(k: number, r: number): Side[] {
    return siderAf(this.maske(k, r));
  }

  har(k: number, r: number, s: Side): boolean {
    return (this.maske(k, r) & bit(s)) !== 0;
  }

  harSpor(k: number, r: number): boolean {
    return this.maske(k, r) !== 0;
  }

  /**
   * Går der et skråt spor gennem hjørnet, som et skråt spor fra ternet mod hjørnet s skal igennem? (To skrå spor
   * må ikke krydse hinanden i et hjørne, hvor der intet tern er.) Altid false for en lige side.
   */
  hjoerneOptaget(k: number, r: number, s: Side): boolean {
    if (!skraa(s)) return false;
    // De to tern ved siden af hjørnet og den skrå vej mellem dem.
    const ak = k + DK[s];
    const side = sideMod([ak, r], [k, r + DR[s]])!;
    return this.har(ak, r, side);
  }

  /**
   * Forbind ternet med naboen på siden s (begge veje). Med `ret` false rettes ternene ikke bagefter (når flere
   * forbindelser lægges på én gang, og et tern først er helt, når de alle er lagt): så skal `ret` kaldes bagefter.
   */
  forbind(k: number, r: number, s: Side, ret = true): boolean {
    const nk = k + DK[s];
    const nr = r + DR[s];
    if (!this.indenfor(k, r) || !this.indenfor(nk, nr)) return false;
    this.m[r * this.n + k] |= bit(s);
    this.m[nr * this.n + nk] |= bit(modsat(s));
    if (ret) {
      this.ret(k, r);
      this.ret(nk, nr);
    }
    return true;
  }

  /** Fjern forbindelsen mellem ternet og naboen på siden s (begge veje). */
  afbryd(k: number, r: number, s: Side): void {
    if (this.indenfor(k, r)) this.m[r * this.n + k] &= ~bit(s);
    const nk = k + DK[s];
    const nr = r + DR[s];
    if (this.indenfor(nk, nr)) this.m[nr * this.n + nk] &= ~bit(modsat(s));
    this.ret(k, r);
    this.ret(nk, nr);
  }

  /** Fjern alt spor på ternet. Giver true, hvis der var noget. */
  fjern(k: number, r: number): boolean {
    const sider = this.sider(k, r);
    for (const s of sider) this.afbryd(k, r, s);
    return sider.length > 0;
  }

  /** Hvor mange tern der har spor. */
  antal(): number {
    let a = 0;
    for (const v of this.m) if (v) a++;
    return a;
  }

  kopi(): Spor {
    const s = new Spor(this.n);
    s.m.set(this.m);
    return s;
  }

  lig(a: Spor): boolean {
    return a.n === this.n && a.m.every((v, i) => v === this.m[i]);
  }

  gem(): GemtSpor {
    const tern: [number, number, number][] = [];
    for (let r = 0; r < this.n; r++) for (let k = 0; k < this.n; k++) if (this.m[r * this.n + k]) tern.push([k, r, this.m[r * this.n + k]]);
    return { n: this.n, v: 2, tern };
  }

  /**
   * Læs et gemt spor (også det gamle format med fire sider). Et spor, der ikke passer til kortet eller er gået i
   * stykker (forbindelser, der ikke er gensidige, spor ud over kanten, stykker, toget ikke kan køre, spor på tern,
   * hvor der ikke må ligge spor, skifter og krydsninger, hvor de ikke må ligge, skrå spor, hvor de ikke må ligge,
   * eller skrå spor, der krydser i et hjørne), giver null.
   */
  static laes(
    data: unknown,
    n: number,
    kanLigge: (k: number, r: number) => boolean = () => true,
    kanSkifte: (k: number, r: number) => boolean = () => true,
    kanSkraa: (k: number, r: number) => boolean = () => true,
  ): Spor | null {
    const d = data as Partial<GemtSpor> | null;
    if (!d || typeof d !== 'object' || d.n !== n || !Array.isArray(d.tern)) return null;
    const nyt = d.v === 2;
    if (d.v !== undefined && !nyt) return null;
    const s = new Spor(n);
    for (const t of d.tern) {
      if (!Array.isArray(t) || t.length !== 3) return null;
      const [k, r, m0] = t;
      if (!s.indenfor(k, r) || !Number.isInteger(m0) || !kanLigge(k, r)) return null;
      if (!nyt && (m0 < 1 || m0 > 127)) return null;
      const m = nyt ? m0 : fraGammelt(m0);
      if (!gyldig(m)) return null;
      if (antalSider(m) > 2 && !kanSkifte(k, r)) return null;
      if (siderAf(m & SIDE_BITS).some(skraa) && !kanSkraa(k, r)) return null;
      s.m[r * n + k] = m;
    }
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < n; k++) {
        for (const x of s.sider(k, r)) {
          const nk = k + DK[x];
          const nr = r + DR[x];
          if (!s.indenfor(nk, nr) || !s.har(nk, nr, modsat(x))) return null;
          if (s.hjoerneOptaget(k, r, x)) return null;
        }
      }
    }
    return s;
  }
}

/** Hvad der skete, da fingeren kom ind i et nyt tern. */
export type Skridt = 'spor' | 'nej' | 'tilbage' | 'rundt' | 'intet';

/**
 * Et træk: en kæde af nabotern (stien), også på skrå. Sporet, der vises, er altid det gamle spor med stien lagt
 * ovenpå (`spor`), så et træk kan fortrydes ved at gå tilbage. Stregerne (sporLinje.ts) lægges med det.
 *
 * Reglerne, der får sporene til at finde sammen:
 * - Stien forbinder hvert tern med det næste.
 * - Starter eller slutter stien på et gammelt spor og går til siden, bliver ternet et sporskifte, hvor både den
 *   gamle og den nye vej kan køres (et Y, når den nye vej går 45 grader ud). Går stien lige over et lige spor, bliver
 *   det en krydsning. Går stien gennem et gammelt sving og videre lige ud, bliver det også et sporskifte, når begge
 *   veje kan bo i det.
 * - Ellers vinder det nye træk: gamle forbindelser, som ikke er en del af trækket, tages af. Ved trækkets ender
 *   bliver én gammel forbindelse, som toget kan køre videre ad, helst den mest lige (så en ny streg fra enden af et
 *   spor bliver et sving).
 * - På tern, hvor der ikke må være skifter (`kanSkifte`, fx broer og tunneler), har et tern højst to forbindelser.
 * - Skrå skridt kun, hvor `kanSkraa` siger ja for begge tern, og ikke gennem et hjørne, hvor et andet skråt spor går.
 * - Går fingeren tilbage over stien, tages stien tilbage til dér. Kommer den tilbage til et tern længere tilbage,
 *   lukkes stien til en rundbane fra det tern.
 * - Slippes stien lige ved siden af en løs ende, kobles de to ender sammen.
 * - Spor kan kun ligge, hvor `kanLigge` siger ja.
 */
export class SporTraek {
  readonly sti: Tern[] = [];
  lukket = false;
  spor: Spor;

  constructor(
    private readonly foer: Spor,
    private readonly kanLigge: (k: number, r: number) => boolean,
    private readonly kanSkifte: (k: number, r: number) => boolean = () => true,
    private readonly kanSkraa: (k: number, r: number) => boolean = () => true,
  ) {
    this.spor = foer.kopi();
  }

  /** Fingeren sættes på ternet. Giver false, hvis der ikke må ligge spor her. */
  start(k: number, r: number): boolean {
    if (!this.foer.indenfor(k, r) || !this.kanLigge(k, r)) return false;
    this.sti.length = 0;
    this.sti.push([k, r]);
    this.lukket = false;
    this.spor = this.foer.kopi();
    return true;
  }

  get sidste(): Tern | undefined {
    return this.sti[this.sti.length - 1];
  }

  /** Fingeren kom ind i ternet (k, r). Kun et nabotern til stiens ende tæller. */
  til(k: number, r: number): Skridt {
    const ende = this.sidste;
    if (!ende || this.lukket) return 'intet';
    const t: Tern = [k, r];
    const s = sideMod(ende, t);
    if (s === undefined) return 'intet';
    const i = this.sti.findIndex((x) => ens(x, t));
    if (i >= 0) {
      if (i === this.sti.length - 2) {
        // tilbage ad samme vej
        this.sti.pop();
        this.laeg();
        return 'tilbage';
      }
      // En rundbane fra ternet i: stykket før falder væk. Begge steder, hvor ringen lukkes, skal toget kunne køre.
      const forrige = this.sti[this.sti.length - 2];
      if (forrige && !kanKoere(sideMod(ende, forrige)!, s)) return 'nej';
      if (!kanKoere(modsat(s), sideMod(t, this.sti[i + 1])!)) return 'nej';
      if (skraa(s) && (!this.kanSkraa(ende[0], ende[1]) || !this.kanSkraa(k, r) || this.spor.hjoerneOptaget(ende[0], ende[1], s))) return 'nej';
      this.sti.splice(0, i);
      this.lukket = true;
      this.laeg();
      return 'rundt';
    }
    if (!this.foer.indenfor(k, r) || !this.kanLigge(k, r)) return 'nej';
    // Toget kan ikke dreje skarpere end et kvart sving.
    const forrige = this.sti[this.sti.length - 2];
    if (forrige && !kanKoere(sideMod(ende, forrige)!, s)) return 'nej';
    if (skraa(s) && (!this.kanSkraa(ende[0], ende[1]) || !this.kanSkraa(k, r) || this.spor.hjoerneOptaget(ende[0], ende[1], s))) return 'nej';
    this.sti.push(t);
    this.laeg();
    return 'spor';
  }

  /** Fingeren slipper: løse ender ved siden af stiens ender kobles på. Giver det færdige spor. */
  slut(): Spor {
    if (this.sti.length >= 2 && !this.lukket) {
      this.kobl(this.sti[this.sti.length - 1], this.sti[this.sti.length - 2]);
      this.kobl(this.sti[0], this.sti[1]);
    }
    return this.spor;
  }

  /** Har ternet `ende` kun forbindelsen mod `forrige`, og ligger der en løs ende ved siden af, kobles de sammen. */
  private kobl(ende: Tern, forrige: Tern): void {
    const [k, r] = ende;
    const ind = sideMod(ende, forrige)!;
    if (this.spor.sider(k, r).length !== 1) return;
    // Helst lige ud, så de lette sving, så de kvarte.
    const muligt = SIDER.filter((s) => kanKoere(ind, s)).sort((a, b) => afstand(ind, b) - afstand(ind, a));
    for (const s of muligt) {
      const nk = k + DK[s];
      const nr = r + DR[s];
      const dens = this.spor.sider(nk, nr);
      if (dens.length !== 1 || !kanKoere(dens[0], modsat(s))) continue;
      if (skraa(s) && (!this.kanSkraa(k, r) || !this.kanSkraa(nk, nr) || this.spor.hjoerneOptaget(k, r, s))) continue;
      this.spor.forbind(k, r, s);
      return;
    }
  }

  /**
   * Ved en ende af stien: drejer stien efter det første skridt, skal stammen helst ligge modsat den vej, stien drejer
   * hen, så skiftet bliver et Y, der åbner sig den vej, sporet fortsætter.
   */
  private stammeVedEnde(i: number): Side | undefined {
    const L = this.sti.length;
    if (this.lukket || L < 3 || (i !== 0 && i !== L - 1)) return undefined;
    const sti = i === 0 ? this.sti : [...this.sti].reverse();
    const gren = sideMod(sti[0], sti[1])!;
    for (let j = 1; j < L - 1; j++) {
      const videre = sideMod(sti[j], sti[j + 1])!;
      if (videre !== gren) return modsat(videre);
    }
    return undefined;
  }

  /**
   * Hvad der skal blive af de gamle forbindelser på et tern på stien, hvor trækket bruger siderne `d`.
   * Giver stammen, hvis ternet bliver et sporskifte, og ellers fjernes gamle forbindelser, så det nye træk vinder.
   */
  private flet(s: Spor, k: number, r: number, d: Side[], hint: Side | undefined): Side | undefined {
    const foer = s.sider(k, r);
    const gamle = foer.filter((x) => !d.includes(x));
    if (gamle.length === 0) return undefined;
    const alle = new Set<Side>([...foer, ...d]);
    const m = [...alle].reduce((a: number, x) => a | bit(x), 0);
    if (this.kanSkifte(k, r)) {
      const ligeD = d.length === 2 && d[1] === modsat(d[0]);
      // En krydsning: stien går lige over et lige spor (eller ender i en krydsning).
      if (alle.size === 4 && krydsning(m) && (ligeD || d.length === 1)) return undefined;
      if (alle.size === 3) {
        const gammelt = s.skifte(k, r);
        // Veje, som skal kunne køres: den nye (stiens) og den gamle, hvis ternet var et lige stykke eller et sving.
        const veje: Side[][] = [];
        if (d.length === 2) veje.push(d);
        if (!gammelt && foer.length === 2) veje.push(foer);
        const kan = [...alle].filter((st) => skifteVeje(m, st) && veje.every((v) => v.includes(st)));
        if (kan.length > 0) {
          if (gammelt && kan.includes(gammelt.stamme)) return gammelt.stamme;
          if (hint !== undefined && kan.includes(hint)) return hint;
          // Helst den stamme, hvor den gamle vej bliver ved med at være lige ud.
          const hold = kan.find((st) => foer.includes(st) && foer.includes(skifteVeje(m, st)!.hoved));
          return hold ?? kan[0];
        }
      }
    }
    // Det nye træk vinder. Ved en ende bliver den gamle forbindelse, toget kan køre videre ad, helst den mest lige.
    const behold =
      d.length === 1
        ? gamle.filter((x) => kanKoere(x, d[0])).sort((a, b) => afstand(d[0], b) - afstand(d[0], a))[0]
        : undefined;
    for (const x of gamle) if (x !== behold) s.afbryd(k, r, x);
    return undefined;
  }

  /** Læg stien oven på det gamle spor. */
  private laeg(): void {
    const s = this.foer.kopi();
    const sti = this.sti;
    const L = sti.length;
    if (L >= 2) {
      // Trækkets sider på hvert tern: mod forrige og næste (og rundt, når stien er lukket).
      const traek: Side[][] = sti.map((t, i) => {
        const d: Side[] = [];
        if (i > 0) d.push(sideMod(t, sti[i - 1])!);
        else if (this.lukket) d.push(sideMod(t, sti[L - 1])!);
        if (i < L - 1) d.push(sideMod(t, sti[i + 1])!);
        else if (this.lukket) d.push(sideMod(t, sti[0])!);
        return d;
      });
      const stammer = sti.map(([k, r], i) => this.flet(s, k, r, traek[i], this.stammeVedEnde(i)));
      for (let i = 0; i < L - 1; i++) s.forbind(sti[i][0], sti[i][1], sideMod(sti[i], sti[i + 1])!, false);
      if (this.lukket) s.forbind(sti[L - 1][0], sti[L - 1][1], sideMod(sti[L - 1], sti[0])!, false);
      for (const [k, r] of sti) s.ret(k, r);
      sti.forEach(([k, r], i) => {
        const st = stammer[i];
        if (st !== undefined) s.saetStamme(k, r, st);
      });
    }
    this.spor = s;
  }
}

/**
 * Ternene, fingeren går igennem fra punktet a til punktet b (i ternenes tal, hvor ternet (k, r) går fra k - 0,5
 * til k + 0,5). Hvert tern er nabo til det forrige (aldrig på skrå), så et hurtigt træk ikke springer et tern over.
 * Det første tern (det, a ligger i) er ikke med.
 */
export function ternPaaVejen(a: { x: number; y: number }, b: { x: number; y: number }): Tern[] {
  const ud: Tern[] = [];
  let k = Math.round(a.x);
  let r = Math.round(a.y);
  const kb = Math.round(b.x);
  const rb = Math.round(b.y);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sk = Math.sign(dx);
  const sr = Math.sign(dy);
  // Hvor langt ad vejen (0..1) den næste lodrette og vandrette ternkant ligger.
  const tilKant = (p: number, d: number, i: number) => (d === 0 ? Infinity : (i + 0.5 * Math.sign(d) - p) / d);
  let tk = tilKant(a.x, dx, k);
  let tr = tilKant(a.y, dy, r);
  const dtk = dx === 0 ? Infinity : Math.abs(1 / dx);
  const dtr = dy === 0 ? Infinity : Math.abs(1 / dy);
  // Højst så mange skridt, som der er tern mellem start og slut. En akse, der har nået målet, står stille
  // (ellers kan et slutpunkt lige på et hjørne give et skridt forbi målet).
  for (let n = 0; n < 1000 && (k !== kb || r !== rb); n++) {
    if (r === rb || (k !== kb && tk < tr)) {
      k += sk;
      tk += dtk;
    } else {
      r += sr;
      tr += dtr;
    }
    ud.push([k, r]);
  }
  return ud;
}
