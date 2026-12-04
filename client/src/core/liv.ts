/**
 * Liv på kortet: dyr, som barnet sætter ud på engen, og både på vandet. De går (eller sejler) selv lidt rundt om
 * det sted, de blev sat, holder pauser og går uden om spor og veje. Ingen Phaser og intet DOM her.
 *
 * Hvert væsen har et hjem (ternet, det blev sat på). Det vælger et nyt mål tæt ved hjemmet, går derhen i en lige linje
 * over tern, det må være på, og hviler lidt. Bliver ternet, det står på, optaget (et spor bygges over det), går det
 * til det nærmeste frie tern, og er der intet, forsvinder det.
 */
import type { Tern } from './spor';

export const SLAGS = ['ko', 'gris', 'faar', 'hest', 'hoene', 'and', 'sejlbaad', 'motorbaad'] as const;
export type Slags = (typeof SLAGS)[number];

export const erSlags = (s: unknown): s is Slags => typeof s === 'string' && (SLAGS as readonly string[]).includes(s);

/** Lever væsenet på vandet (ænder og både) eller på land? */
export const paaVand = (s: Slags): boolean => s === 'and' || s === 'sejlbaad' || s === 'motorbaad';

/** Hvor hurtigt væsenet går eller sejler, i tern pr. sekund. */
const FART: Record<Slags, number> = { ko: 0.35, gris: 0.45, faar: 0.4, hest: 0.7, hoene: 0.55, and: 0.35, sejlbaad: 0.5, motorbaad: 0.9 };
/** Hvor langt fra hjemmet væsenet går (i tern). */
const RADIUS = (s: Slags) => (paaVand(s) ? 4 : 2.2);
/** Højst så mange væsner på kortet, så en iPad kan følge med. */
export const MAKS_LIV = 40;

/** Må et væsen af slagsen være på ternet? Spillet ved, hvor der er vand, spor, veje og byer. */
export type Fri = (vand: boolean) => (k: number, r: number) => boolean;

export class Vaesen {
  x: number;
  y: number;
  /** Retningen, væsenet vender (en enhedsvektor i ternenes tal). */
  rx = 1;
  ry = 0;
  maal: { x: number; y: number } | null = null;
  /** Sekunder, væsenet hviler, før det går igen. */
  hvile: number;
  /** Sekunder tilbage af et lille hop (når barnet trykker på det). */
  hop = 0;
  /** Hvor langt det har gået (til at vippe benene og gynge båden). */
  gaaet = 0;

  constructor(
    readonly slags: Slags,
    public hjem: Tern,
    hvile = 0,
  ) {
    this.x = hjem[0];
    this.y = hjem[1];
    this.hvile = hvile;
  }

  get vand(): boolean {
    return paaVand(this.slags);
  }

  get gaar(): boolean {
    return !!this.maal && this.hvile <= 0;
  }
}

export interface GemtLiv {
  v: 1;
  /** [slags, kol, raek] for hvert væsen, med hjemmet som sted. */
  liv: [Slags, number, number][];
}

/** Går den lige linje fra a til b kun over tern, der er fri? */
export function friLinje(a: { x: number; y: number }, b: { x: number; y: number }, fri: (k: number, r: number) => boolean): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(l / 0.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!fri(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t))) return false;
  }
  return true;
}

/** Det frie tern nærmest (x, y) inden for `maks` tern, eller null. */
export function naermesteFri(x: number, y: number, fri: (k: number, r: number) => boolean, maks = 4): Tern | null {
  let bedst: Tern | null = null;
  let afstand = Infinity;
  const k0 = Math.round(x);
  const r0 = Math.round(y);
  for (let r = r0 - maks; r <= r0 + maks; r++) {
    for (let k = k0 - maks; k <= k0 + maks; k++) {
      const d = Math.hypot(k - x, r - y);
      if (d <= maks && d < afstand && fri(k, r)) {
        afstand = d;
        bedst = [k, r];
      }
    }
  }
  return bedst;
}

export class Liv {
  readonly vaesner: Vaesen[] = [];

  constructor(private readonly rnd: () => number = Math.random) {}

  /** Sæt et væsen ud på ternet. Falsk, hvis det ikke må være der, eller kortet er fuldt. */
  saet(slags: Slags, k: number, r: number, fri: Fri): Vaesen | null {
    if (this.vaesner.length >= MAKS_LIV || !fri(paaVand(slags))(k, r)) return null;
    const v = new Vaesen(slags, [k, r], 0.6 + this.rnd());
    v.rx = Math.cos(this.rnd() * Math.PI * 2);
    v.ry = Math.sqrt(1 - v.rx * v.rx) * (this.rnd() < 0.5 ? -1 : 1);
    this.vaesner.push(v);
    return v;
  }

  /** Fjern væsner på ternet (viskelæderet). Sandt, hvis der var nogen. */
  fjern(k: number, r: number): boolean {
    const foer = this.vaesner.length;
    for (let i = this.vaesner.length - 1; i >= 0; i--) {
      const v = this.vaesner[i];
      if (Math.round(v.x) === k && Math.round(v.y) === r) this.vaesner.splice(i, 1);
    }
    return this.vaesner.length < foer;
  }

  /** Det væsen, der er nærmest punktet (i ternenes tal) inden for `maks`, eller null. */
  ved(x: number, y: number, maks = 0.5): Vaesen | null {
    let bedst: Vaesen | null = null;
    let afstand = maks;
    for (const v of this.vaesner) {
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < afstand) {
        afstand = d;
        bedst = v;
      }
    }
    return bedst;
  }

  /**
   * Tiden går. Giver de væsner, der måtte forsvinde, fordi der ikke var plads til dem mere (et spor over hele engen).
   */
  opdater(dt: number, fri: Fri): Vaesen[] {
    const vaek: Vaesen[] = [];
    for (const v of this.vaesner) {
      const f = fri(v.vand);
      v.hop = Math.max(0, v.hop - dt);
      if (!f(Math.round(v.x), Math.round(v.y))) {
        // Noget er bygget, hvor væsenet står: det går til det nærmeste frie sted, som bliver dets nye hjem.
        const ny = naermesteFri(v.x, v.y, f);
        if (!ny) {
          vaek.push(v);
          continue;
        }
        if (!v.maal || !f(Math.round(v.maal.x), Math.round(v.maal.y))) v.maal = { x: ny[0], y: ny[1] };
        v.hjem = ny;
        v.hvile = 0;
      } else if (!f(v.hjem[0], v.hjem[1])) {
        v.hjem = [Math.round(v.x), Math.round(v.y)];
      }
      if (v.hvile > 0) {
        v.hvile -= dt;
        continue;
      }
      if (!v.maal) {
        v.maal = this.nytMaal(v, f);
        if (!v.maal) {
          v.hvile = 0.5 + this.rnd();
          continue;
        }
      }
      this.gaa(v, dt);
    }
    if (vaek.length) for (const v of vaek) this.vaesner.splice(this.vaesner.indexOf(v), 1);
    return vaek;
  }

  private nytMaal(v: Vaesen, f: (k: number, r: number) => boolean): { x: number; y: number } | null {
    const rad = RADIUS(v.slags);
    for (let i = 0; i < 10; i++) {
      const a = this.rnd() * Math.PI * 2;
      const d = Math.sqrt(this.rnd()) * rad;
      // Inden for ternet: højst 0,35 fra midten, så væsenet ikke står på kanten til et spor.
      const x = v.hjem[0] + Math.cos(a) * d;
      const y = v.hjem[1] + Math.sin(a) * d;
      const m = { x: Math.round(x) + clamp(x - Math.round(x), 0.35), y: Math.round(y) + clamp(y - Math.round(y), 0.35) };
      if (Math.hypot(m.x - v.x, m.y - v.y) < 0.4) continue;
      if (f(Math.round(m.x), Math.round(m.y)) && friLinje(v, m, f)) return m;
    }
    return null;
  }

  /** Gå et stykke mod målet, og drej blødt mod det. */
  private gaa(v: Vaesen, dt: number): void {
    const m = v.maal!;
    const dx = m.x - v.x;
    const dy = m.y - v.y;
    const l = Math.hypot(dx, dy);
    // Drej mod målet (højst 5 radianer i sekundet). Båden sejler fremad, mens den drejer.
    const vil = Math.atan2(dy, dx);
    const er = Math.atan2(v.ry, v.rx);
    let d = vil - er;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const drej = Math.sign(d) * Math.min(Math.abs(d), 5 * dt);
    v.rx = Math.cos(er + drej);
    v.ry = Math.sin(er + drej);
    // Et dyr vender sig først om og går så. En båd sejler i en bue.
    if (!v.vand && Math.abs(d) > 0.6) return;
    const skridt = Math.min(l, FART[v.slags] * dt * (v.vand ? 0.5 + 0.5 * Math.max(0, Math.cos(d)) : 1));
    v.x += (dx / (l || 1)) * skridt;
    v.y += (dy / (l || 1)) * skridt;
    v.gaaet += skridt;
    if (l - skridt < 0.02) {
      v.maal = null;
      v.hvile = v.vand ? 0.3 + this.rnd() * 1.5 : 1 + this.rnd() * 3.5;
    }
  }

  gem(): GemtLiv {
    return { v: 1, liv: this.vaesner.map((v) => [v.slags, v.hjem[0], v.hjem[1]]) };
  }

  /** Læs det gemte. Det, der ikke giver mening, springes over. */
  static laes(data: unknown, rnd: () => number = Math.random): Liv {
    const liv = new Liv(rnd);
    const d = data as Partial<GemtLiv> | null;
    if (!d || d.v !== 1 || !Array.isArray(d.liv)) return liv;
    for (const e of d.liv.slice(0, MAKS_LIV)) {
      if (!Array.isArray(e) || !erSlags(e[0]) || !Number.isInteger(e[1]) || !Number.isInteger(e[2])) continue;
      liv.vaesner.push(new Vaesen(e[0], [e[1], e[2]], rnd() * 2));
    }
    return liv;
  }
}

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
