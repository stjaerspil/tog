/**
 * Liv på kortet: dyr og både, som barnet selv sætter ud (Martins ønske 4/12: "dyr der giver liv" og "både på vandet").
 * Ingen mål og ingen point: de går (eller sejler) bare stille rundt og gør noget sjovt, når man trykker på dem.
 *
 * - Dyrene bliver nogenlunde på det felt, hvor de blev sat, og går lidt frem og tilbage. Flere dyr må stå på samme
 *   felt, oven i hinanden (som krigerne i Age Of Stjær). Anden må også svømme. En gang imellem siger de deres lyd.
 * - Bådene sejler rundt på hele søen, men aldrig ind under en bro.
 * - Hvor de må gå, bestemmer spillet (`kanGaa`), så de holder sig fra spor, veje og byer.
 *
 * Ingen Phaser og intet DOM her. Tilfældighederne kommer fra en `rnd`, så testene kan bestemme dem.
 */

/** Landbrugsdyr og dinosaurer (Martin 4/12: "En dinosaur er altid godt"). */
export const LANDBRUGSDYR = ['ko', 'gris', 'faar', 'hest', 'ged', 'hoene', 'and', 'kanin', 'hund'] as const;
export const DINOER = ['trex', 'triceratops', 'langhals', 'stegosaurus'] as const;
export const DYR = [...LANDBRUGSDYR, ...DINOER] as const;
export const BAADE = ['sejlbaad', 'motorbaad'] as const;
export const ARTER = [...DYR, ...BAADE] as const;
export type Art = (typeof ARTER)[number];

export const erArt = (a: unknown): a is Art => typeof a === 'string' && (ARTER as readonly string[]).includes(a);
export const erBaad = (a: Art): boolean => (BAADE as readonly string[]).includes(a);

/** Hvor de kan være: jord (græs) eller vand. Anden kan begge dele. */
export type Underlag = 'jord' | 'vand';
export function underlag(a: Art): readonly Underlag[] {
  if (erBaad(a)) return ['vand'];
  if (a === 'and') return ['jord', 'vand'];
  return ['jord'];
}

/** Fart i tern pr. sekund. */
const FART: Record<Art, number> = {
  ko: 0.12,
  gris: 0.16,
  faar: 0.14,
  hest: 0.2,
  ged: 0.16,
  hoene: 0.18,
  and: 0.14,
  kanin: 0.3,
  hund: 0.3,
  trex: 0.18,
  triceratops: 0.1,
  langhals: 0.08,
  stegosaurus: 0.1,
  sejlbaad: 0.45,
  motorbaad: 0.8,
};
/** Hvor langt et dyr går fra midten af sit felt (i tern): det bliver på feltet. Både sejler på hele søen. */
export const FOLD = 0.38;
/** Et dyr siger sin lyd med så mange sekunders mellemrum (tilfældigt mellem de to). */
const LYD_MIN = 8;
const LYD_MAKS = 25;
const SOE = 12;
/** Så mange kan der højst være, så en iPad ikke skal tegne for meget. */
export const MAKS = 60;
/** Så længe et hop (efter et tryk) varer, i sekunder. */
export const HOP = 0.6;

export interface Vaesen {
  id: number;
  art: Art;
  /** Hvor det blev sat (midten af foldens tern). */
  hjem: { x: number; y: number };
  x: number;
  y: number;
  /** Retningen det ser (en enhedsvektor i ternenes tal). */
  rx: number;
  ry: number;
  /** Hvor det går hen, eller null, når det står stille. */
  maal: { x: number; y: number } | null;
  /** Sekunder, det endnu står stille. */
  venter: number;
  /** Sekunder tilbage af et hop (0: intet hop). */
  hop: number;
  /** Hvor langt det har gået (til benenes gang og bådens vuggen). */
  gaaet: number;
  /** Sekunder til dyret siger sin lyd igen. */
  lyd: number;
  /** Hvor hovedet ser hen (en enhedsvektor). Kommer et tog forbi, drejer dyret hovedet og ser efter det. */
  hx: number;
  hy: number;
  /** Ser dyret på et tog lige nu? Så står det stille. */
  kigger: boolean;
}

/** Så tæt på (i tern) skal et tog være, før dyrene kigger efter det. */
export const KIG = 4;
/** Hvor hurtigt hovedet drejer (radianer pr. sekund), og hvor langt det kan dreje fra kroppen. */
const DREJ = 4;
const HALS = (110 * Math.PI) / 180;

/** Må arten være på ternet (k, r)? */
export type KanGaa = (art: Art, k: number, r: number) => boolean;

export interface GemtLiv {
  v: 1;
  /** [art, x, y] med to decimaler. */
  liv: [Art, number, number][];
}

export class Liv {
  vaesner: Vaesen[] = [];
  private naesteId = 1;

  constructor(private readonly rnd: () => number = Math.random) {}

  /** Er stedet godt nok til arten: ternet, og en lille cirkel omkring punktet? */
  private kanStaa(art: Art, x: number, y: number, kanGaa: KanGaa): boolean {
    const r = erBaad(art) ? 0.3 : 0.2;
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      if (!kanGaa(art, Math.round(x + dx), Math.round(y + dy))) return false;
    }
    return true;
  }

  /** Kan arten gå i lige linje fra a til b? */
  private kanGaaLinje(art: Art, a: { x: number; y: number }, b: { x: number; y: number }, kanGaa: KanGaa): boolean {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2));
    for (let i = 1; i <= n; i++) {
      if (!this.kanStaa(art, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, kanGaa)) return false;
    }
    return true;
  }

  /** Sæt et dyr eller en båd ud midt på ternet (k, r). Null, hvis det ikke kan være der, eller der er for mange. */
  saet(art: Art, k: number, r: number, kanGaa: KanGaa): Vaesen | null {
    if (this.vaesner.length >= MAKS || !kanGaa(art, k, r)) return null;
    const v: Vaesen = { id: this.naesteId++, art, hjem: { x: k, y: r }, x: k, y: r, rx: 1, ry: 0, maal: null, venter: 0.5 + this.rnd(), hop: 0, gaaet: 0, lyd: 0, hx: 1, hy: 0, kigger: false };
    v.lyd = this.lydOm();
    // Det ser en tilfældig vej.
    const vin = this.rnd() * Math.PI * 2;
    v.rx = v.hx = Math.cos(vin);
    v.ry = v.hy = Math.sin(vin);
    this.vaesner.push(v);
    return v;
  }

  private lydOm(): number {
    return LYD_MIN + this.rnd() * (LYD_MAKS - LYD_MIN);
  }

  /** Fjern alle på ternet (k, r) (viskelæderet). Giver, hvor mange der blev fjernet. */
  fjern(k: number, r: number): number {
    const foer = this.vaesner.length;
    this.vaesner = this.vaesner.filter((v) => Math.round(v.x) !== k || Math.round(v.y) !== r);
    return foer - this.vaesner.length;
  }

  /** Et tryk på et væsen: det hopper (eller vipper, hvis det er en båd). */
  tryk(id: number): Vaesen | null {
    const v = this.vaesner.find((x) => x.id === id);
    if (!v) return null;
    v.hop = HOP;
    return v;
  }

  /** Find et nyt sted at gå hen: tilfældigt i folden (eller på søen), og kun hvis vejen derhen er fri. */
  private nytMaal(v: Vaesen, kanGaa: KanGaa): void {
    const radius = erBaad(v.art) ? SOE : FOLD;
    for (let forsoeg = 0; forsoeg < 8; forsoeg++) {
      const vin = this.rnd() * Math.PI * 2;
      // Både sejler et godt stykke ad gangen, dyr tager små skridt.
      const l = erBaad(v.art) ? 1 + this.rnd() * 3 : 0.12 + this.rnd() * 0.3;
      const m = { x: v.x + Math.cos(vin) * l, y: v.y + Math.sin(vin) * l };
      if (Math.hypot(m.x - v.hjem.x, m.y - v.hjem.y) > radius) continue;
      if (!this.kanGaaLinje(v.art, v, m, kanGaa)) continue;
      v.maal = m;
      return;
    }
    // Intet sted at gå hen lige nu: stå lidt og prøv igen.
    v.venter = 0.5 + this.rnd();
  }

  /** Drej hovedet mod `maal` (eller frem, når intet tog er i nærheden), højst HALS fra kroppen. */
  private drejHoved(v: Vaesen, dt: number, tog: readonly { x: number; y: number }[]): void {
    let naermest: { x: number; y: number } | null = null;
    let afstand = KIG;
    if (!erBaad(v.art)) {
      for (const t of tog) {
        const d = Math.hypot(t.x - v.x, t.y - v.y);
        if (d < afstand && d > 0.05) {
          afstand = d;
          naermest = t;
        }
      }
    }
    v.kigger = !!naermest;
    const krop = Math.atan2(v.ry, v.rx);
    const vinkel = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    let maal = naermest ? Math.atan2(naermest.y - v.y, naermest.x - v.x) : krop;
    maal = krop + Math.max(-HALS, Math.min(HALS, vinkel(maal - krop)));
    const nu = Math.atan2(v.hy, v.hx);
    const d = vinkel(maal - nu);
    const ny = nu + Math.sign(d) * Math.min(Math.abs(d), DREJ * dt);
    v.hx = Math.cos(ny);
    v.hy = Math.sin(ny);
  }

  /**
   * Tiden går `dt` sekunder. `tog` er hvor togenes vogne er: kører et tog tæt forbi, står dyrene stille og ser efter
   * det. Giver de dyr, der siger deres lyd lige nu.
   */
  opdater(dt: number, kanGaa: KanGaa, tog: readonly { x: number; y: number }[] = []): Vaesen[] {
    const siger: Vaesen[] = [];
    if (dt <= 0) return siger;
    for (const v of this.vaesner) {
      v.hop = Math.max(0, v.hop - dt);
      this.drejHoved(v, dt, tog);
      if (v.kigger) continue;
      if (!erBaad(v.art)) {
        v.lyd -= dt;
        if (v.lyd <= 0) {
          v.lyd = this.lydOm();
          v.hop = Math.max(v.hop, HOP / 2);
          siger.push(v);
        }
      }
      // Et dyr står stille, mens det hopper. En båd sejler videre, mens den vipper.
      if (v.hop > 0 && !erBaad(v.art)) continue;
      if (v.venter > 0) {
        v.venter -= dt;
        if (v.venter <= 0) this.nytMaal(v, kanGaa);
        continue;
      }
      if (!v.maal) {
        this.nytMaal(v, kanGaa);
        continue;
      }
      const dx = v.maal.x - v.x;
      const dy = v.maal.y - v.y;
      const l = Math.hypot(dx, dy);
      const skridt = FART[v.art] * dt;
      if (l > 1e-6) {
        v.rx = dx / l;
        v.ry = dy / l;
      }
      const nx = l <= skridt ? v.maal.x : v.x + v.rx * skridt;
      const ny = l <= skridt ? v.maal.y : v.y + v.ry * skridt;
      // Er der lagt spor eller vej i vejen, mens det gik, vender det om.
      if (!this.kanStaa(v.art, nx, ny, kanGaa) && this.kanStaa(v.art, v.x, v.y, kanGaa)) {
        v.maal = null;
        v.venter = 0.3 + this.rnd();
        continue;
      }
      v.gaaet += Math.hypot(nx - v.x, ny - v.y);
      v.x = nx;
      v.y = ny;
      if (l <= skridt) {
        v.maal = null;
        // Dyr står og græsser en stund, både sejler næsten videre med det samme.
        v.venter = erBaad(v.art) ? 0.3 + this.rnd() * 1.5 : 1 + this.rnd() * 3;
      }
    }
    return siger;
  }

  gem(): GemtLiv {
    const to = (x: number) => Math.round(x * 100) / 100;
    return { v: 1, liv: this.vaesner.map((v) => [v.art, to(v.x), to(v.y)]) };
  }

  /** Læs gemte dyr og både. Dem, der ikke længere kan være, hvor de stod (eller er ødelagte), springes over. */
  static laes(data: unknown, kanGaa: KanGaa, rnd: () => number = Math.random): Liv {
    const liv = new Liv(rnd);
    const d = data as Partial<GemtLiv> | null;
    if (!d || d.v !== 1 || !Array.isArray(d.liv)) return liv;
    for (const x of d.liv) {
      if (!Array.isArray(x) || x.length !== 3) continue;
      const [art, px, py] = x;
      if (!erArt(art) || !Number.isFinite(px) || !Number.isFinite(py)) continue;
      const v = liv.saet(art, Math.round(px), Math.round(py), kanGaa);
      if (!v) continue;
      // Samme sted som før, hvis det stadig er godt.
      if (liv.kanStaa(art, px, py, kanGaa)) {
        v.x = px;
        v.y = py;
      }
    }
    return liv;
  }
}
