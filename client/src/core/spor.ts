/**
 * Sporet: hvert tern kan have spor, der forbinder to af ternets fire sider. Det giver seks stykker: to lige og
 * fire sving. Et tern med kun én forbindelse er en ende med en stopklods midt i ternet.
 * Ingen Phaser og intet DOM her, så reglerne kan testes uden browser.
 *
 * Siderne: nord er raek - 1, øst kol + 1, syd raek + 1, vest kol - 1. Forbindelser er altid gensidige:
 * forbinder ternet mod øst, forbinder naboen mod vest.
 */

export type Side = 0 | 1 | 2 | 3;
export const N: Side = 0;
export const OE: Side = 1;
export const S: Side = 2;
export const V: Side = 3;
export const SIDER: readonly Side[] = [N, OE, S, V];

/** Skridtet til naboen på hver side. */
export const DK = [0, 1, 0, -1] as const;
export const DR = [-1, 0, 1, 0] as const;

export const modsat = (s: Side): Side => ((s + 2) % 4) as Side;
const bit = (s: Side) => 1 << s;

export type Tern = readonly [number, number];
export const ens = (a: Tern, b: Tern): boolean => a[0] === b[0] && a[1] === b[1];

/** Den side af a, der vender mod nabotern b. Undefined, hvis de ikke er naboer. */
export function sideMod(a: Tern, b: Tern): Side | undefined {
  const dk = b[0] - a[0];
  const dr = b[1] - a[1];
  return SIDER.find((s) => DK[s] === dk && DR[s] === dr);
}

/** Sporet, som det gemmes: kortets størrelse og hvert tern med spor som [kol, raek, sider som bits]. */
export interface GemtSpor {
  n: number;
  tern: [number, number, number][];
}

export class Spor {
  readonly n: number;
  private readonly m: Uint8Array;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 256) throw new Error(`Ugyldig størrelse: ${n}`);
    this.n = n;
    this.m = new Uint8Array(n * n);
  }

  indenfor(k: number, r: number): boolean {
    return Number.isInteger(k) && Number.isInteger(r) && k >= 0 && r >= 0 && k < this.n && r < this.n;
  }

  /** Ternets forbindelser som bits (1 = nord, 2 = øst, 4 = syd, 8 = vest). 0 uden for kortet. */
  maske(k: number, r: number): number {
    return this.indenfor(k, r) ? this.m[r * this.n + k] : 0;
  }

  /** Ternets forbindelser, i rækkefølgen nord, øst, syd, vest. */
  sider(k: number, r: number): Side[] {
    const m = this.maske(k, r);
    return SIDER.filter((s) => m & bit(s));
  }

  har(k: number, r: number, s: Side): boolean {
    return (this.maske(k, r) & bit(s)) !== 0;
  }

  harSpor(k: number, r: number): boolean {
    return this.maske(k, r) !== 0;
  }

  /** Forbind ternet med naboen på siden s (begge veje). */
  forbind(k: number, r: number, s: Side): boolean {
    const nk = k + DK[s];
    const nr = r + DR[s];
    if (!this.indenfor(k, r) || !this.indenfor(nk, nr)) return false;
    this.m[r * this.n + k] |= bit(s);
    this.m[nr * this.n + nk] |= bit(modsat(s));
    return true;
  }

  /** Fjern forbindelsen mellem ternet og naboen på siden s (begge veje). */
  afbryd(k: number, r: number, s: Side): void {
    if (this.indenfor(k, r)) this.m[r * this.n + k] &= ~bit(s);
    const nk = k + DK[s];
    const nr = r + DR[s];
    if (this.indenfor(nk, nr)) this.m[nr * this.n + nk] &= ~bit(modsat(s));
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
    return { n: this.n, tern };
  }

  /**
   * Læs et gemt spor. Et spor, der ikke passer til kortet eller er gået i stykker (forbindelser, der ikke er
   * gensidige, mere end to pr. tern, spor ud over kanten eller på tern, hvor der ikke må ligge spor), giver null.
   */
  static laes(data: unknown, n: number, kanLigge: (k: number, r: number) => boolean = () => true): Spor | null {
    const d = data as Partial<GemtSpor> | null;
    if (!d || typeof d !== 'object' || d.n !== n || !Array.isArray(d.tern)) return null;
    const s = new Spor(n);
    for (const t of d.tern) {
      if (!Array.isArray(t) || t.length !== 3) return null;
      const [k, r, m] = t;
      if (!s.indenfor(k, r) || !Number.isInteger(m) || m < 1 || m > 15 || !kanLigge(k, r)) return null;
      s.m[r * n + k] = m;
    }
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < n; k++) {
        const sider = s.sider(k, r);
        if (sider.length > 2) return null;
        for (const x of sider) {
          const nk = k + DK[x];
          const nr = r + DR[x];
          if (!s.indenfor(nk, nr) || !s.har(nk, nr, modsat(x))) return null;
        }
      }
    }
    return s;
  }
}

/** Hvad der skete, da fingeren kom ind i et nyt tern. */
export type Skridt = 'spor' | 'nej' | 'tilbage' | 'rundt' | 'intet';

/**
 * Et træk med fingeren. Fingerens vej er en kæde af nabotern (stien). Sporet, der vises, er altid det gamle spor
 * med stien lagt ovenpå (`spor`), så et træk kan fortrydes ved at gå tilbage, og et knib kan droppe det helt.
 *
 * Reglerne, der får sporene til at finde sammen:
 * - Stien forbinder hvert tern med det næste.
 * - Et tern har højst to forbindelser (ingen sporskifter). Det nye træk vinder: gamle forbindelser, som ikke er en
 *   del af trækket, tages af. Ved trækkets ender bliver én gammel forbindelse, helst den, der fortsætter lige ud.
 *   Starter eller slutter man på en løs ende, kobles sporene derfor sammen.
 * - Går fingeren tilbage over stien, tages stien tilbage til dér.
 * - Kommer fingeren tilbage til et tern længere tilbage på stien, lukkes stien til en rundbane fra det tern
 *   (stykket før falder væk). Slutter man der, hvor man startede, bliver hele trækket en rundbane.
 * - Slippes fingeren lige ved siden af en løs ende, kobles de to ender sammen.
 * - Spor kan kun ligge, hvor `kanLigge` siger ja (græs i fase 1).
 */
export class SporTraek {
  readonly sti: Tern[] = [];
  lukket = false;
  spor: Spor;

  constructor(
    private readonly foer: Spor,
    private readonly kanLigge: (k: number, r: number) => boolean,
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
    if (sideMod(ende, t) === undefined) return 'intet';
    const i = this.sti.findIndex((x) => ens(x, t));
    if (i >= 0) {
      if (i === this.sti.length - 2) {
        // tilbage ad samme vej
        this.sti.pop();
        this.laeg();
        return 'tilbage';
      }
      // En rundbane fra ternet i: stykket før falder væk.
      this.sti.splice(0, i);
      this.lukket = true;
      this.laeg();
      return 'rundt';
    }
    if (!this.foer.indenfor(k, r) || !this.kanLigge(k, r)) return 'nej';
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
    // Helst lige ud, så til siderne.
    for (const s of [modsat(ind), ((ind + 1) % 4) as Side, ((ind + 3) % 4) as Side]) {
      const nk = k + DK[s];
      const nr = r + DR[s];
      if (this.spor.indenfor(nk, nr) && this.spor.sider(nk, nr).length === 1) {
        this.spor.forbind(k, r, s);
        return;
      }
    }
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
      sti.forEach(([k, r], i) => {
        const d = traek[i];
        const gamle = s.sider(k, r).filter((x) => !d.includes(x));
        const plads = 2 - d.length;
        if (gamle.length <= plads) return;
        // Ved en ende bliver den gamle forbindelse, der fortsætter lige ud, ellers den første.
        const behold = plads === 1 ? (gamle.find((x) => x === modsat(d[0])) ?? gamle[0]) : undefined;
        for (const x of gamle) if (x !== behold) s.afbryd(k, r, x);
      });
      for (let i = 0; i < L - 1; i++) s.forbind(sti[i][0], sti[i][1], sideMod(sti[i], sti[i + 1])!);
      if (this.lukket) s.forbind(sti[L - 1][0], sti[L - 1][1], sideMod(sti[L - 1], sti[0])!);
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
