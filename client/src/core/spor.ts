/**
 * Sporet: hvert tern kan have spor, der forbinder to af ternets fire sider. Det giver seks stykker: to lige og
 * fire sving. Et tern med kun én forbindelse er en ende med en stopklods midt i ternet.
 *
 * Fra fase 5 kan et tern også have tre eller fire forbindelser:
 * - Tre er et sporskifte (som Brio): to af siderne ligger over for hinanden, og den tredje er grenen. Den ene af de
 *   to modsatte sider er stammen. Kommer toget fra stammen, kører det enten lige ud eller ud ad grenen, alt efter
 *   hvordan skiftet står. Kommer det fra en af de to andre sider, kører det altid ud ad stammen.
 * - Fire er en krydsning: toget kører altid lige over.
 *
 * Ingen Phaser og intet DOM her, så reglerne kan testes uden browser.
 *
 * Siderne: nord er raek - 1, øst kol + 1, syd raek + 1, vest kol - 1. Forbindelser er altid gensidige:
 * forbinder ternet mod øst, forbinder naboen mod vest.
 *
 * Hvert tern er én byte: bit 0-3 er forbindelserne, bit 4-5 er stammens side og bit 6 er sat, når skiftet står mod
 * grenen. Bit 4-6 bruges kun på et sporskifte og er ellers 0.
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
const SIDE_BITS = 15;
const STAMME = 4;
const MOD_GRENEN = 64;
/** Hvor mange forbindelser bitsene har. */
const antalSider = (m: number) => ((m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1)) as 0 | 1 | 2 | 3 | 4;
/** Grenen i et sporskifte med forbindelserne m: den side, der ikke har en modsat side. */
function grenAf(m: number): Side {
  const mangler = SIDER.find((s) => !(m & bit(s)))!;
  return modsat(mangler);
}
/** Kan s være stamme i et sporskifte med grenen g? Stammen er en af de to sider på tværs af grenen. */
const kanVaereStamme = (s: Side, g: Side) => s % 2 !== g % 2;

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
    return this.indenfor(k, r) ? this.m[r * this.n + k] & SIDE_BITS : 0;
  }

  /** Er ternet et sporskifte (tre forbindelser)? */
  erSkifte(k: number, r: number): boolean {
    return antalSider(this.maske(k, r)) === 3;
  }

  /** Er ternet en krydsning (fire forbindelser)? */
  erKrydsning(k: number, r: number): boolean {
    return this.maske(k, r) === SIDE_BITS;
  }

  /** Sporskiftets gren, stamme, og om det står mod grenen. Undefined, hvis ternet ikke er et sporskifte. */
  skifte(k: number, r: number): { gren: Side; stamme: Side; modGrenen: boolean } | undefined {
    if (!this.erSkifte(k, r)) return undefined;
    const v = this.m[r * this.n + k];
    return { gren: grenAf(v), stamme: ((v >> STAMME) & 3) as Side, modGrenen: (v & MOD_GRENEN) !== 0 };
  }

  /** Sæt sporskiftets stamme. Skifter stammen, står skiftet bagefter lige ud. */
  saetStamme(k: number, r: number, s: Side): boolean {
    const sk = this.skifte(k, r);
    if (!sk || !kanVaereStamme(s, sk.gren)) return false;
    if (sk.stamme === s) return true;
    const i = r * this.n + k;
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
    const m = this.maske(k, r);
    switch (antalSider(m)) {
      case 1: {
        const s = SIDER.find((x) => m & bit(x))!;
        return ind === s ? modsat(s) : s;
      }
      case 2:
        return SIDER.find((x) => m & bit(x) && x !== ind) ?? modsat(ind);
      case 3: {
        const sk = this.skifte(k, r)!;
        if (ind !== sk.stamme) return sk.stamme;
        return sk.modGrenen ? sk.gren : modsat(sk.stamme);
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
        const sk = this.skifte(k, r)!;
        const anden = a === sk.stamme ? b : b === sk.stamme ? a : undefined;
        return anden === sk.gren || anden === modsat(sk.stamme);
      }
      case 4:
        return b === modsat(a);
      default:
        return false;
    }
  }

  /** Efter en ændring: et tern, der ikke er et sporskifte, har ingen skiftebits, og et sporskifte har en rigtig stamme. */
  private ret(k: number, r: number): void {
    if (!this.indenfor(k, r)) return;
    const i = r * this.n + k;
    const v = this.m[i];
    const sider = v & SIDE_BITS;
    if (antalSider(sider) !== 3) {
      this.m[i] = sider;
      return;
    }
    const g = grenAf(sider);
    if (!kanVaereStamme(((v >> STAMME) & 3) as Side, g)) this.m[i] = sider | (((g + 1) % 4) << STAMME);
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
    this.ret(k, r);
    this.ret(nk, nr);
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
    return { n: this.n, tern };
  }

  /**
   * Læs et gemt spor. Et spor, der ikke passer til kortet eller er gået i stykker (forbindelser, der ikke er
   * gensidige, spor ud over kanten, på tern, hvor der ikke må ligge spor, eller skifter og krydsninger, hvor de ikke
   * må ligge), giver null.
   */
  static laes(
    data: unknown,
    n: number,
    kanLigge: (k: number, r: number) => boolean = () => true,
    kanSkifte: (k: number, r: number) => boolean = () => true,
  ): Spor | null {
    const d = data as Partial<GemtSpor> | null;
    if (!d || typeof d !== 'object' || d.n !== n || !Array.isArray(d.tern)) return null;
    const s = new Spor(n);
    for (const t of d.tern) {
      if (!Array.isArray(t) || t.length !== 3) return null;
      const [k, r, m] = t;
      if (!s.indenfor(k, r) || !Number.isInteger(m) || m < 1 || m > 127 || !kanLigge(k, r)) return null;
      const a = antalSider(m & SIDE_BITS);
      if (a === 0 || (a !== 3 && m > SIDE_BITS)) return null;
      if (a === 3 && !kanVaereStamme(((m >> STAMME) & 3) as Side, grenAf(m & SIDE_BITS))) return null;
      if (a > 2 && !kanSkifte(k, r)) return null;
      s.m[r * n + k] = m;
    }
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < n; k++) {
        const sider = s.sider(k, r);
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
 * - Sporskifter tegnes, de bygges ikke: starter eller slutter trækket på et gammelt spor og går til siden, bliver
 *   ternet et sporskifte, hvor både den gamle og den nye vej kan køres. Går stien lige over et lige spor på tværs,
 *   bliver det en krydsning. Går stien gennem et gammelt sving og videre lige ud (eller drejer på et lige spor),
 *   bliver det også et sporskifte, når begge veje kan bo i det. Stammen vælges, så både den gamle og den nye vej
 *   kan køres. Ved en ende vælges den, så grenen peger samme vej, som sporet fortsætter.
 * - Ellers vinder det nye træk: gamle forbindelser, som ikke er en del af trækket, tages af. Ved trækkets ender
 *   bliver én gammel forbindelse, helst den, der fortsætter lige ud.
 * - På tern, hvor der ikke må være skifter (`kanSkifte`, fx broer og tunneler), har et tern højst to forbindelser.
 * - Går fingeren tilbage over stien, tages stien tilbage til dér.
 * - Kommer fingeren tilbage til et tern længere tilbage på stien, lukkes stien til en rundbane fra det tern
 *   (stykket før falder væk). Slutter man der, hvor man startede, bliver hele trækket en rundbane.
 * - Slippes fingeren lige ved siden af en løs ende, kobles de to ender sammen.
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

  /**
   * Ved en ende af stien: drejer sporet efter grenen til en side (det første drej på stien), skal stammen ligge
   * modsat, så skiftet bliver et Y, der åbner sig den vej, sporet fortsætter.
   */
  private stammeVedEnde(i: number): Side | undefined {
    const L = this.sti.length;
    if (this.lukket || L < 3 || (i !== 0 && i !== L - 1)) return undefined;
    const sti = i === 0 ? this.sti : [...this.sti].reverse();
    const gren = sideMod(sti[0], sti[1])!;
    for (let j = 1; j < L - 1; j++) {
      const videre = sideMod(sti[j], sti[j + 1])!;
      if (videre !== gren) return videre % 2 !== gren % 2 ? modsat(videre) : undefined;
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
    if (this.kanSkifte(k, r)) {
      const ligeD = d.length === 2 && d[1] === modsat(d[0]);
      // En krydsning: stien går lige over et lige spor på tværs (eller ender i en krydsning eller et skifte).
      if (alle.size === 4 && (ligeD || d.length === 1)) return undefined;
      if (alle.size === 3) {
        const m = [...alle].reduce((a: number, x) => a | (1 << x), 0);
        const gren = grenAf(m);
        const gammelt = s.skifte(k, r);
        // Veje, som skal kunne køres: den nye (stiens) og den gamle, hvis ternet var et lige stykke eller et sving.
        const veje: Side[][] = [];
        if (d.length === 2) veje.push(d);
        if (!gammelt && foer.length === 2) veje.push(foer);
        const kan = SIDER.filter((st: Side) => kanVaereStamme(st, gren) && veje.every((v) => v.includes(st)));
        if (kan.length > 0) {
          if (gammelt && kan.includes(gammelt.stamme)) return gammelt.stamme;
          if (hint !== undefined && kan.includes(hint)) return hint;
          return kan[0];
        }
      }
    }
    // Det nye træk vinder.
    const plads = 2 - d.length;
    if (gamle.length <= plads) return undefined;
    // Ved en ende bliver den gamle forbindelse, der fortsætter lige ud, ellers den første.
    const behold = plads === 1 ? (gamle.find((x) => x === modsat(d[0])) ?? gamle[0]) : undefined;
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
      for (let i = 0; i < L - 1; i++) s.forbind(sti[i][0], sti[i][1], sideMod(sti[i], sti[i + 1])!);
      if (this.lukket) s.forbind(sti[L - 1][0], sti[L - 1][1], sideMod(sti[L - 1], sti[0])!);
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
