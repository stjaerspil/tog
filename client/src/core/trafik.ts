/**
 * Trafikken: biler, traktorer, busser og lastbiler, der kører af sig selv på vejene (Martins ønske 4/12). Ingen
 * Phaser og intet DOM her.
 *
 * - Når der kommer vej, kommer der trafik: jo mere vej, jo flere køretøjer (højst `MAKS`). De dukker op på vejen.
 * - Et køretøj kører i højre side af vejen. I et kryds vælger det selv en vej (aldrig tilbage, hvor det kom fra). Ved en
 *   ende vender det på vendepladsen og kører tilbage.
 * - Det holder tilbage for køretøjet foran (en traktor kører langsomt, og bilerne bag den må vente).
 * - Ved en jernbaneoverkørsel med bommene nede venter det før overkørslen (`lukket`), til bommene går op igen.
 *
 * En plads på vejen er som togets plads på sporet (tog.ts): tern, side ind, side ud og hvor langt gennem ternet.
 */
import { DK, DR, kanKoere, modsat, type Side, type Spor } from './spor';
import { laengde, paaSporet, punkt, vend, type Plads, type Punkt } from './tog';

export const SLAGS = ['bil', 'traktor', 'bus', 'lastbil'] as const;
export type Slags = (typeof SLAGS)[number];

/** Hvert køretøjs længde (i tern) og fart (tern i sekundet). */
export const KOERETOEJ: Record<Slags, { laengde: number; fart: number }> = {
  bil: { laengde: 0.46, fart: 1.15 },
  traktor: { laengde: 0.46, fart: 0.55 },
  bus: { laengde: 0.78, fart: 0.85 },
  lastbil: { laengde: 0.7, fart: 0.9 },
};

/** Hvor tit hver slags dukker op (bilerne oftest). */
const VAEGT: [Slags, number][] = [
  ['bil', 6],
  ['traktor', 2],
  ['bus', 1],
  ['lastbil', 2],
];

/** Hvor langt fra vejens midte køretøjerne kører (i højre side), i tern. */
export const VOGNBANE = 0.16;
/** Højst så mange køretøjer på kortet. */
export const MAKS = 12;
/** Så langt ind i ternet før en lukket overkørsel holder køretøjet (midten af det). */
export const STOP_T = 0.45;
/** Så længe venter et køretøj højst på et andet, før det kører alligevel (så to i et kryds ikke venter for evigt). */
export const MAKS_VENT = 3;

export interface Koeretoej {
  id: number;
  slags: Slags;
  /** Hvilken af slagens farver (0, 1, 2, ...). */
  farve: number;
  p: Plads;
  /** Sekunder, køretøjet har holdt stille for et andet (under 0: så længe kører det uden at se på de andre). */
  venter: number;
  /** Holder det stille lige nu (for et andet eller ved en overkørsel)? */
  holder: boolean;
}

/** Hvor mange køretøjer, der er plads til på vejene: et for hver sjette vejtern, højst MAKS. */
export function antalTil(vej: Spor): number {
  const n = vej.antal();
  return n < 3 ? 0 : Math.min(MAKS, Math.ceil(n / 6));
}

/** Køretøjets midte og retning i ternenes tal, i højre side af vejen. */
export function bilPunkt(vej: Spor, p: Plads): Punkt {
  const q = punkt(vej, p);
  // Højre side, set i køreretningen (y vokser nedad på kortet, ligesom på skærmen).
  return { ...q, x: q.x - q.ry * VOGNBANE, y: q.y + q.rx * VOGNBANE };
}

/** Er ternet en ende (vendeplads)? */
const ende = (vej: Spor, k: number, r: number) => vej.sider(k, r).length === 1;

export class Trafik {
  koeretoejer: Koeretoej[] = [];
  private naesteId = 1;

  constructor(private readonly tilfaeldig: () => number = Math.random) {}

  /** Vejen gennem ternet, når køretøjet kommer ind ad `ind`: en tilfældig af dem, det kan køre. */
  private vaelg(vej: Spor, k: number, r: number, ind: Side): Side {
    const mulige = vej.sider(k, r).filter((x) => x !== ind && kanKoere(ind, x));
    if (mulige.length === 0) return modsat(ind);
    return mulige[Math.min(mulige.length - 1, Math.floor(this.tilfaeldig() * mulige.length))];
  }

  private slags(): Slags {
    const sum = VAEGT.reduce((a, [, v]) => a + v, 0);
    let x = this.tilfaeldig() * sum;
    for (const [s, v] of VAEGT) {
      x -= v;
      if (x < 0) return s;
    }
    return 'bil';
  }

  /**
   * Vejen er ændret: køretøjer, hvis vej er væk, forsvinder, og der kommer nye, til der er så mange, som vejen har
   * plads til (`antalTil`). Nye dukker op på et tern, hvor `maaSaette` siger ja, og hvor der ikke er andre lige ved.
   * Giver de nye.
   */
  tilpas(vej: Spor, maaSaette: (k: number, r: number) => boolean = () => true): Koeretoej[] {
    this.koeretoejer = this.koeretoejer.filter((b) => {
      if (paaSporet(vej, b.p)) return true;
      // Er der stadig vej på ternet, kører det videre ad en af dem.
      const ss = vej.sider(b.p.k, b.p.r);
      if (ss.length === 0) return false;
      const ind = ss.includes(b.p.ind) ? b.p.ind : ss[0];
      b.p = { ...b.p, ind, ud: this.vaelg(vej, b.p.k, b.p.r, ind) };
      return true;
    });
    const maal = antalTil(vej);
    while (this.koeretoejer.length > maal) this.koeretoejer.pop();
    const nye: Koeretoej[] = [];
    if (this.koeretoejer.length >= maal) return nye;
    const ledige: [number, number][] = [];
    for (let r = 0; r < vej.n; r++) {
      for (let k = 0; k < vej.n; k++) {
        if (!vej.harSpor(k, r) || !maaSaette(k, r)) continue;
        if (this.koeretoejer.some((b) => Math.hypot(b.p.k - k, b.p.r - r) < 1.5)) continue;
        ledige.push([k, r]);
      }
    }
    while (this.koeretoejer.length < maal && ledige.length > 0) {
      const [k, r] = ledige.splice(Math.floor(this.tilfaeldig() * ledige.length), 1)[0];
      const ss = vej.sider(k, r);
      const ind = ss[Math.floor(this.tilfaeldig() * ss.length)] ?? ss[0];
      const slags = this.slags();
      const b: Koeretoej = { id: this.naesteId++, slags, farve: Math.floor(this.tilfaeldig() * 4), p: { k, r, ind, ud: this.vaelg(vej, k, r, ind), t: 0.5 }, venter: 0, holder: false };
      this.koeretoejer.push(b);
      nye.push(b);
      // Ikke to lige ved siden af hinanden.
      for (let i = ledige.length - 1; i >= 0; i--) if (Math.hypot(ledige[i][0] - k, ledige[i][1] - r) < 1.5) ledige.splice(i, 1);
    }
    return nye;
  }

  /** Holder der et andet køretøj lige foran b (i samme side af vejen)? */
  private foran(b: Koeretoej, steder: Map<number, Punkt>): boolean {
    const p = steder.get(b.id)!;
    for (const a of this.koeretoejer) {
      if (a === b) continue;
      const q = steder.get(a.id)!;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const frem = dx * p.rx + dy * p.ry;
      const tvaers = Math.abs(dx * p.ry - dy * p.rx);
      const plads = (KOERETOEJ[a.slags].laengde + KOERETOEJ[b.slags].laengde) / 2 + 0.12;
      if (frem > 0 && frem < plads && tvaers < 0.22) return true;
    }
    return false;
  }

  /**
   * Tiden går `dt` sekunder. `lukket` siger, om en overkørsel har bommene nede (eller på vej ned): så venter
   * køretøjerne før den. Et køretøj, der allerede er på overkørslen, kører videre.
   */
  opdater(vej: Spor, dt: number, lukket: (k: number, r: number) => boolean = () => false): void {
    if (dt <= 0) return;
    const steder = new Map(this.koeretoejer.map((b) => [b.id, bilPunkt(vej, b.p)]));
    for (const b of this.koeretoejer) {
      if (b.venter < 0) {
        // Har ventet længe nok: kører et sekund uden at se på de andre.
        b.venter = Math.min(0, b.venter + dt);
      } else if (this.foran(b, steder)) {
        b.venter += dt;
        if (b.venter >= MAKS_VENT) b.venter = -1;
        b.holder = true;
        continue;
      } else b.venter = 0;
      b.holder = this.koer(vej, b, KOERETOEJ[b.slags].fart * dt, lukket);
    }
  }

  /** Kør b et stykke frem. Giver true, hvis det måtte holde ved en overkørsel. */
  private koer(vej: Spor, b: Koeretoej, afstand: number, lukket: (k: number, r: number) => boolean): boolean {
    let d = afstand;
    for (let n = 0; n < 20 && d > 0; n++) {
      const p = b.p;
      const l = laengde(vej, p);
      const nk = p.k + DK[p.ud];
      const nr = p.r + DR[p.ud];
      const videre = vej.har(p.k, p.r, p.ud) && vej.har(nk, nr, modsat(p.ud));
      // Før en lukket overkørsel: hold ved STOP_T (men er det allerede forbi, kører det over).
      if (videre && lukket(nk, nr) && !lukket(p.k, p.r) && p.t <= STOP_T + 1e-9) {
        p.t = Math.min(STOP_T, p.t + d / l);
        return p.t >= STOP_T - 1e-9;
      }
      const tilbage = (1 - p.t) * l;
      if (d < tilbage) {
        p.t += d / l;
        return false;
      }
      d -= tilbage;
      if (ende(vej, p.k, p.r) && vej.har(p.k, p.r, p.ind)) {
        // Ved vendepladsen: vend og kør tilbage.
        b.p = { k: p.k, r: p.r, ind: modsat(p.ind), ud: p.ind, t: 0 };
      } else if (videre) {
        const ind = modsat(p.ud);
        b.p = { k: nk, r: nr, ind, ud: this.vaelg(vej, nk, nr, ind), t: 0 };
      } else {
        b.p = vend({ ...p, t: 1 });
      }
    }
    return false;
  }

  /** Det køretøj, der er nærmest punktet (i ternenes tal), hvis det er tættere end `maks`. */
  ved(vej: Spor, x: number, y: number, maks: number): Koeretoej | null {
    let bedst: Koeretoej | null = null;
    let afstand = maks;
    for (const b of this.koeretoejer) {
      const p = bilPunkt(vej, b.p);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < afstand) {
        afstand = d;
        bedst = b;
      }
    }
    return bedst;
  }
}
