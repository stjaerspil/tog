/**
 * Landingsbaner og fly. Barnet bygger en landingsbane på engen, og så kommer der af sig selv to fly, der skiftes til at
 * starte, flyve en runde over kortet og lande igen. Ingen Phaser og intet DOM her.
 *
 * En bane er fem tern lang og ligger langs kolonnerne ('k') eller rækkerne ('r'). Ved siden af hver ende står et fly
 * parkeret (et på hver side). Et fly kører ud på banen, starter mod den anden ende, flyver en runde (op langs banen, en
 * stor bue, tilbage ved siden af, en bue mere), lander i samme retning og parkerer ved den anden ende. Næste gang
 * starter det derfra. Kun ét fly ad gangen må bruge banen: et fly, der skal lande, mens banen er optaget, flyver en
 * runde mere.
 *
 * Flyets vej består af stykker i banens egne tal: a langs banen fra startenden og b på tværs.
 */
import type { Tern } from './spor';

export type Retning = 'k' | 'r';

export interface Bane {
  k: number;
  r: number;
  retning: Retning;
}

/** Banen går to tern til hver side af midten. */
export const HALV = 2;
/** Højst så mange baner på kortet. */
export const MAKS_BANER = 3;
/** Fly pr. bane. */
export const FLY_PR_BANE = 2;

const enhed = (r: Retning) => (r === 'k' ? { ux: 1, uy: 0 } : { ux: 0, uy: 1 });

/** Banens fem tern. */
export function baneTern(b: Bane): Tern[] {
  const { ux, uy } = enhed(b.retning);
  return Array.from({ length: HALV * 2 + 1 }, (_, i) => [b.k + ux * (i - HALV), b.r + uy * (i - HALV)] as Tern);
}

/** Banens tern og de fire pladser, hvor flyene holder ved siden af enderne. */
export function baneFod(b: Bane): Tern[] {
  const { ux, uy } = enhed(b.retning);
  const ud: Tern[] = [];
  for (const e of [-HALV, HALV]) for (const s of [-1, 1]) ud.push([b.k + ux * e + uy * s, b.r + uy * e + ux * s]);
  return [...baneTern(b), ...ud];
}

/** Kan banen ligge der? Alle tern i dens fod skal være fri. */
export const kanBane = (b: Bane, fri: (k: number, r: number) => boolean): boolean => baneFod(b).every(([k, r]) => fri(k, r));

// ---------- flyet ----------

/** Et stykke af flyets vej i banens tal (a langs banen fra startenden, b på tværs). */
type Stykke =
  | { slags: 'linje'; a0: number; b0: number; a1: number; b1: number; z0: number; z1: number; fart: Fart }
  | { slags: 'bue'; ca: number; cb: number; radius: number; v0: number; dv: number; z0: number; z1: number; fart: Fart }
  | { slags: 'drej'; a: number; b: number; vinkel0: number; dvinkel: number; tid: number };

/** Taxi: langsomt på jorden. Rul: speeder op til start. Luft: flyver. Brems: lander og bremser. */
type Fart = 'taxi' | 'rul' | 'luft' | 'brems';

const TAXI = 0.9;
const LUFT = 3.2;
/** Banen er fire tern fra ende til ende (midten af endetern). */
const L = HALV * 2;
const LETTER = 3.4;
const LANDER = 0.4;

export type Tilstand = 'parkeret' | 'ud' | 'flyver' | 'ind';

export interface Pose {
  x: number;
  y: number;
  /** Højden over jorden i pixel. */
  z: number;
  rx: number;
  ry: number;
}

export class Fly {
  tilstand: Tilstand = 'parkeret';
  /** Enden, flyet holder ved og starter fra: -1 er banens ene ende, 1 den anden. */
  ende: -1 | 1;
  /** Sekunder, til flyet vil ud at flyve igen. */
  vent: number;
  private vej: Stykke[] = [];
  private i = 0;
  /** Hvor langt flyet er nået i stykket (tern, eller sekunder i et drej). */
  private d = 0;
  fart = 0;
  /** Flyets runde: buens radius, hvor langt den går ud over banen, og til hvilken side. */
  private runde = { radius: 6, ud: 8, side: 1 as -1 | 1, ekstra: 0 };
  pose: Pose;

  constructor(
    readonly bane: Bane,
    /** Siden af banen, flyet parkerer i (hvert fly har sin egen). */
    readonly plads: -1 | 1,
    ende: -1 | 1,
    vent: number,
    /** Flyets højde i luften (pixel), så to fly ikke flyver lige oven i hinanden. */
    readonly hoejde: number,
  ) {
    this.ende = ende;
    this.vent = vent;
    this.pose = this.parkeret();
  }

  /** Banens tal for flyet: startenden, retningen mod den anden ende, og på tværs. */
  private akse() {
    const { ux, uy } = enhed(this.bane.retning);
    const fx = ux * -this.ende;
    const fy = uy * -this.ende;
    // På tværs: retningen drejet en kvart omgang.
    return { ex: this.bane.k + ux * HALV * this.ende, ey: this.bane.r + uy * HALV * this.ende, fx, fy, vx: -fy, vy: fx };
  }

  private verden(a: number, b: number): { x: number; y: number } {
    const s = this.akse();
    return { x: s.ex + s.fx * a + s.vx * b, y: s.ey + s.fy * a + s.vy * b };
  }

  /** Retningen (a, b) i banens tal som en retning på kortet. */
  private retning(da: number, db: number): { rx: number; ry: number } {
    const s = this.akse();
    const rx = s.fx * da + s.vx * db;
    const ry = s.fy * da + s.vy * db;
    const l = Math.hypot(rx, ry) || 1;
    return { rx: rx / l, ry: ry / l };
  }

  /** Pladsen ved siden af startenden: et tern ude til siden, med næsen mod banen. */
  private plad(): number {
    // Pladsen i banens tal: b er plads gange den side, banens tværretning peger.
    return this.plads * this.ende;
  }

  private parkeret(): Pose {
    const b = this.plad();
    return { ...this.verden(0, b), z: 0, ...this.retning(0, -b) };
  }

  /** Skal flyet ud nu? Spørg lufthavnen om banen er fri, før det kører ud. */
  get klarTilStart(): boolean {
    return this.tilstand === 'parkeret' && this.vent <= 0;
  }

  /** Byg vejen ud på banen, op i luften og en runde, til flyet skal lande. */
  start(rnd: () => number): void {
    const p = this.plad();
    this.runde = { radius: 4 + rnd() * 5, ud: 5 + rnd() * 8, side: rnd() < 0.5 ? -1 : 1, ekstra: rnd() < 0.3 ? 1 : 0 };
    const { radius: R, ud, side } = this.runde;
    const H = this.hoejde;
    this.vej = [
      // Ud på banen i en kvart bue fra pladsen, med næsen langs banen.
      { slags: 'bue', ca: 1, cb: p, radius: 1, v0: Math.PI, dv: (Math.PI / 2) * Math.sign(p), z0: 0, z1: 0, fart: 'taxi' },
      { slags: 'linje', a0: 1, b0: 0, a1: LETTER, b1: 0, z0: 0, z1: 0, fart: 'rul' },
      { slags: 'linje', a0: LETTER, b0: 0, a1: L + ud, b1: 0, z0: 0, z1: H, fart: 'luft' },
      ...this.omgang(R, ud, side, H, false),
    ];
    for (let i = 0; i < this.runde.ekstra; i++) this.vej.push(...this.omgang(R, ud, side, H, true));
    this.i = 0;
    this.d = 0;
    this.fart = TAXI;
    this.tilstand = 'ud';
  }

  /** En runde: bue ud til siden, tilbage ved siden af banen og en bue ind på linje med banen igen. */
  private omgang(R: number, ud: number, side: -1 | 1, H: number, forbi: boolean): Stykke[] {
    return [
      ...(forbi ? [{ slags: 'linje', a0: -ud, b0: 0, a1: L + ud, b1: 0, z0: H, z1: H, fart: 'luft' } as Stykke] : []),
      { slags: 'bue', ca: L + ud, cb: R * side, radius: R, v0: -Math.PI / 2 * side, dv: Math.PI * side, z0: H, z1: H, fart: 'luft' },
      { slags: 'linje', a0: L + ud, b0: 2 * R * side, a1: -ud, b1: 2 * R * side, z0: H, z1: H, fart: 'luft' },
      { slags: 'bue', ca: -ud, cb: R * side, radius: R, v0: Math.PI / 2 * side, dv: Math.PI * side, z0: H, z1: H, fart: 'luft' },
    ];
  }

  /** Landingen: ned på banen, brems, og kør hen på pladsen ved den anden ende og vend. */
  private landing(): Stykke[] {
    const ud = this.runde.ud;
    const H = this.hoejde;
    // Pladsen ved den anden ende, på samme side af banen som pladsen ved startenden.
    const p = this.plad();
    const stop = L - 1;
    return [
      { slags: 'linje', a0: -ud, b0: 0, a1: LANDER, b1: 0, z0: H, z1: 0, fart: 'luft' },
      { slags: 'linje', a0: LANDER, b0: 0, a1: stop, b1: 0, z0: 0, z1: 0, fart: 'brems' },
      { slags: 'bue', ca: stop, cb: p, radius: 1, v0: -Math.PI / 2 * Math.sign(p), dv: (Math.PI / 2) * Math.sign(p), z0: 0, z1: 0, fart: 'taxi' },
      // Vend om på pladsen, så næsen peger mod banen igen.
      { slags: 'drej', a: L, b: p, vinkel0: Math.atan2(p, 0), dvinkel: Math.PI, tid: 1.4 },
    ];
  }

  /** Bruger flyet banen (på vej ud og op, eller på vej ned og ind)? */
  get brugerBanen(): boolean {
    return this.tilstand === 'ud' || this.tilstand === 'ind';
  }

  /**
   * Tiden går. `maaLande` spørges, når flyet kommer til sidste bue: siger den nej, flyver det en runde mere.
   */
  opdater(dt: number, maaLande: () => boolean, rnd: () => number): void {
    if (this.tilstand === 'parkeret') {
      this.vent -= dt;
      return;
    }
    let tid = dt;
    for (let n = 0; n < 8 && tid > 0; n++) {
      const s = this.vej[this.i];
      if (!s) break;
      if (s.slags === 'drej') {
        const brug = Math.min(tid, s.tid - this.d);
        this.d += brug;
        tid -= brug;
        if (this.d < s.tid - 1e-9) break;
      } else {
        this.fart = this.nyFart(s.fart, s, tid);
        const laengde = stykkeLaengde(s);
        const brug = Math.min(tid, (laengde - this.d) / Math.max(this.fart, 0.05));
        this.d += this.fart * brug;
        tid -= brug;
        if (this.d < laengde - 1e-9) break;
      }
      this.naeste(maaLande, rnd);
    }
    this.pose = (this.tilstand as Tilstand) === 'parkeret' ? this.parkeret() : this.poseNu();
  }

  private nyFart(f: Fart, s: Stykke, dt: number): number {
    switch (f) {
      case 'taxi':
        return TAXI;
      case 'luft':
        return Math.min(LUFT, this.fart + 2 * dt);
      case 'rul':
        return Math.min(LUFT, Math.max(this.fart, 0.4) + 1.9 * dt);
      case 'brems': {
        // Fra landingens fart ned til taxi ved enden.
        const tilbage = stykkeLaengde(s) - this.d;
        return Math.max(TAXI, Math.min(this.fart, TAXI + (LUFT - TAXI) * Math.sqrt(Math.max(0, tilbage) / stykkeLaengde(s))));
      }
    }
  }

  private naeste(maaLande: () => boolean, rnd: () => number): void {
    this.i++;
    this.d = 0;
    if (this.tilstand === 'ud' && this.i === 3) this.tilstand = 'flyver';
    if (this.tilstand === 'flyver' && this.i === this.vej.length - 1) {
      // Sidste bue: må flyet lande? Ellers en runde mere.
      if (!maaLande()) {
        const { radius, ud, side } = this.runde;
        this.vej.push(...this.omgang(radius, ud, side, this.hoejde, true));
      } else {
        this.vej.push(...this.landing());
        this.tilstand = 'ind';
      }
    }
    if (this.i >= this.vej.length) {
      // Parkeret ved den anden ende: den bliver flyets nye startende.
      this.ende = (this.ende * -1) as -1 | 1;
      this.tilstand = 'parkeret';
      this.vent = 4 + rnd() * 6;
      this.vej = [];
      this.i = 0;
      this.fart = 0;
    }
  }

  private poseNu(): Pose {
    const s = this.vej[this.i];
    if (!s) return this.pose;
    if (s.slags === 'drej') {
      const u = Math.min(1, this.d / s.tid);
      const v = s.vinkel0 + s.dvinkel * u;
      return { ...this.verden(s.a, s.b), z: 0, ...this.retning(Math.cos(v), Math.sin(v)) };
    }
    const l = stykkeLaengde(s);
    const u = Math.min(1, this.d / l);
    // Højden: blødt op og ned (smoothstep), så flyet ikke knækker.
    const z = s.z0 + (s.z1 - s.z0) * u * u * (3 - 2 * u);
    if (s.slags === 'linje') {
      return { ...this.verden(s.a0 + (s.a1 - s.a0) * u, s.b0 + (s.b1 - s.b0) * u), z, ...this.retning(s.a1 - s.a0, s.b1 - s.b0) };
    }
    const v = s.v0 + s.dv * u;
    const sgn = Math.sign(s.dv);
    return {
      ...this.verden(s.ca + Math.cos(v) * s.radius, s.cb + Math.sin(v) * s.radius),
      z,
      ...this.retning(-Math.sin(v) * sgn, Math.cos(v) * sgn),
    };
  }
}

function stykkeLaengde(s: Stykke): number {
  if (s.slags === 'linje') return Math.hypot(s.a1 - s.a0, s.b1 - s.b0);
  if (s.slags === 'bue') return Math.abs(s.dv) * s.radius;
  return s.tid;
}

// ---------- lufthavnen ----------

export interface GemtLufthavn {
  v: 1;
  baner: [number, number, Retning][];
}

/** Alle baner og deres fly. */
export class Lufthavn {
  baner: Bane[] = [];
  fly: Fly[] = [];

  constructor(private readonly rnd: () => number = Math.random) {}

  /** Ligger en bane (eller en plads til et fly) på ternet? */
  optager(k: number, r: number): Bane | null {
    return this.baner.find((b) => baneFod(b).some(([a, c]) => a === k && c === r)) ?? null;
  }

  /**
   * Byg en bane med midten på ternet: langs kolonnerne, hvis der er plads, ellers langs rækkerne.
   * Null, hvis der ikke er plads, eller der allerede er nok baner.
   */
  byg(k: number, r: number, fri: (k: number, r: number) => boolean): Bane | null {
    if (this.baner.length >= MAKS_BANER) return null;
    for (const retning of ['k', 'r'] as const) {
      const b = { k, r, retning };
      if (kanBane(b, fri)) {
        this.tilfoej(b);
        return b;
      }
    }
    return null;
  }

  /** Drej banen en kvart omgang om sin midte, hvis der er plads. Flyene starter forfra. */
  drej(b: Bane, fri: (k: number, r: number) => boolean): boolean {
    const ny: Bane = { ...b, retning: b.retning === 'k' ? 'r' : 'k' };
    const egen = new Set(baneFod(b).map(([k, r]) => k * 1000 + r));
    if (!kanBane(ny, (k, r) => egen.has(k * 1000 + r) || fri(k, r))) return false;
    this.fjernBane(b);
    this.tilfoej(ny);
    return true;
  }

  private tilfoej(b: Bane): void {
    this.baner.push(b);
    for (let i = 0; i < FLY_PR_BANE; i++) {
      const plads = i === 0 ? 1 : -1;
      this.fly.push(new Fly(b, plads, i === 0 ? -1 : 1, 1.5 + i * 7 + this.rnd() * 2, 70 + i * 26));
    }
  }

  fjernBane(b: Bane): void {
    this.baner = this.baner.filter((x) => x !== b);
    this.fly = this.fly.filter((f) => f.bane !== b);
  }

  /** Fjern banen på ternet (viskelæderet). */
  fjern(k: number, r: number): boolean {
    const b = this.optager(k, r);
    if (!b) return false;
    this.fjernBane(b);
    return true;
  }

  /** Er banen i brug af et andet fly? */
  private optaget(b: Bane, ikke: Fly): boolean {
    return this.fly.some((f) => f !== ikke && f.bane === b && f.brugerBanen);
  }

  opdater(dt: number): void {
    for (const f of this.fly) {
      if (f.klarTilStart) {
        if (this.optaget(f.bane, f)) f.vent = 1;
        else f.start(this.rnd);
      }
      f.opdater(dt, () => !this.optaget(f.bane, f), this.rnd);
    }
  }

  /** Flyet nærmest punktet i ternenes tal (i luften tæller dets skygge og dets plads på skærmen). */
  ved(x: number, y: number, maks = 0.7): Fly | null {
    let bedst: Fly | null = null;
    let afstand = maks;
    for (const f of this.fly) {
      // Højden løfter flyet op ad skærmen: 32 pixel er et tern ned ad skærmen, altså et halvt tern i både k og r.
      const l = f.pose.z / 32;
      const d = Math.hypot(f.pose.x - l - x, f.pose.y - l - y);
      if (d < afstand) {
        afstand = d;
        bedst = f;
      }
    }
    return bedst;
  }

  gem(): GemtLufthavn {
    return { v: 1, baner: this.baner.map((b) => [b.k, b.r, b.retning]) };
  }

  static laes(data: unknown, fri: (k: number, r: number) => boolean, rnd: () => number = Math.random): Lufthavn {
    const l = new Lufthavn(rnd);
    const d = data as Partial<GemtLufthavn> | null;
    if (!d || d.v !== 1 || !Array.isArray(d.baner)) return l;
    for (const e of d.baner) {
      if (l.baner.length >= MAKS_BANER) break;
      if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || (e[2] !== 'k' && e[2] !== 'r')) continue;
      const b: Bane = { k: e[0], r: e[1], retning: e[2] };
      if (kanBane(b, (k, r) => fri(k, r) && !l.optager(k, r))) l.tilfoej(b);
    }
    return l;
  }
}
