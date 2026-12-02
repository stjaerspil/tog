/**
 * Toget: et lokomotiv med to vogne, der kører af sig selv på sporet. Ingen Phaser og intet DOM her.
 *
 * En plads på sporet er et tern, den side, toget kom ind ad (`ind`), den side, det kører ud ad (`ud`), og hvor langt
 * det er nået gennem ternet (`t`, 0 til 1). Et lige stykke er en lige linje mellem to sidemidter, et sving er en
 * kvart cirkel om hjørnet mellem dem, og en ende går fra sidemidten ind til stopklodsen midt i ternet.
 * Ternet (k, r) har midten i (k, r), så siderne ligger 0,5 fra midten.
 */
import { DK, DR, modsat, type Side, type Spor } from './spor';

export interface Plads {
  k: number;
  r: number;
  ind: Side;
  ud: Side;
  t: number;
}

/** Et punkt på sporet i ternenes tal, og retningen toget kører (en enhedsvektor). */
export interface Punkt {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** Sidemidten i forhold til ternets midte. */
const SX = [0, 0.5, 0, -0.5] as const;
const SY = [-0.5, 0, 0.5, 0] as const;

/** Er stykket en ende (ternet har kun én forbindelse)? Så går vejen kun til midten. */
function ende(spor: Spor, p: Plads): boolean {
  return spor.sider(p.k, p.r).length === 1;
}

/** Hvor langt stykket gennem ternet er (i tern). */
export function laengde(spor: Spor, p: Plads): number {
  if (ende(spor, p)) return 0.5;
  return p.ud === modsat(p.ind) ? 1 : Math.PI / 4;
}

/** Punktet og retningen på pladsen. */
export function punkt(spor: Spor, p: Plads): Punkt {
  const { k, r, ind, ud } = p;
  const t = Math.min(1, Math.max(0, p.t));
  if (ende(spor, p)) {
    // Fra sidemidten ind til midten, eller fra midten ud (når toget er vendt i enden).
    const indAf = spor.har(k, r, ind);
    const ax = indAf ? SX[ind] : 0;
    const ay = indAf ? SY[ind] : 0;
    const bx = indAf ? 0 : SX[ud];
    const by = indAf ? 0 : SY[ud];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return { x: k + ax + (bx - ax) * t, y: r + ay + (by - ay) * t, rx: (bx - ax) / l, ry: (by - ay) / l };
  }
  const ax = SX[ind];
  const ay = SY[ind];
  const bx = SX[ud];
  const by = SY[ud];
  if (ud === modsat(ind)) {
    return { x: k + ax + (bx - ax) * t, y: r + ay + (by - ay) * t, rx: bx - ax, ry: by - ay };
  }
  // Sving: en kvart cirkel om hjørnet (ax + bx, ay + by) med radius 0,5.
  const cx = ax + bx;
  const cy = ay + by;
  const a0 = Math.atan2(ay - cy, ax - cx);
  let da = Math.atan2(by - cy, bx - cx) - a0;
  if (da > Math.PI) da -= 2 * Math.PI;
  if (da < -Math.PI) da += 2 * Math.PI;
  const a = a0 + da * t;
  const sgn = Math.sign(da);
  return { x: k + cx + 0.5 * Math.cos(a), y: r + cy + 0.5 * Math.sin(a), rx: -Math.sin(a) * sgn, ry: Math.cos(a) * sgn };
}

/** Den anden forbindelse i ternet, når toget kommer ind ad `ind`. En ende har ingen: så bruges siden lige overfor. */
function udAf(spor: Spor, k: number, r: number, ind: Side): Side {
  return spor.sider(k, r).find((s) => s !== ind) ?? modsat(ind);
}

/** Samme sted, men vendt om. */
export function vend(p: Plads): Plads {
  return { k: p.k, r: p.r, ind: p.ud, ud: p.ind, t: 1 - p.t };
}

/** Ligger pladsen stadig på sporet (forbindelserne er der endnu)? */
export function paaSporet(spor: Spor, p: Plads): boolean {
  const s = spor.sider(p.k, p.r);
  if (s.length === 2) return s.includes(p.ind) && s.includes(p.ud);
  if (s.length === 1) return p.ud === modsat(p.ind) && (s[0] === p.ind || s[0] === p.ud);
  return false;
}

/**
 * Kør et stykke frem ad sporet. Giver den nye plads, og hvor meget af stykket der var tilbage, da sporet sluttede
 * (0, når hele stykket blev kørt).
 */
export function koer(spor: Spor, fra: Plads, afstand: number): { p: Plads; rest: number } {
  let p = { ...fra };
  let d = Math.max(0, afstand);
  for (let n = 0; n < 100000; n++) {
    const l = laengde(spor, p);
    const tilbage = (1 - p.t) * l;
    if (d <= tilbage) {
      p.t += d / l;
      return { p, rest: 0 };
    }
    d -= tilbage;
    // Videre til naboen, hvis den forbinder tilbage hertil. En ende fører ingen steder hen.
    const nk = p.k + DK[p.ud];
    const nr = p.r + DR[p.ud];
    const nind = modsat(p.ud);
    if (!spor.har(p.k, p.r, p.ud) || !spor.har(nk, nr, nind)) {
      p.t = 1;
      return { p, rest: d };
    }
    p = { k: nk, r: nr, ind: nind, ud: udAf(spor, nk, nr, nind), t: 0 };
  }
  return { p, rest: 0 };
}

/**
 * Ternene under toget fra næsen og bagud, hver vendt bagud (`ind` er siden mod næsen, `ud` siden mod enden af toget).
 */
function ternUnder(spor: Spor, front: Plads): Plads[] {
  const ud: Plads[] = [];
  let p = vend(front);
  let d = TOGLAENGDE;
  for (let n = 0; n < 1000; n++) {
    ud.push(p);
    const tilbage = (1 - p.t) * laengde(spor, p);
    if (d <= tilbage + 1e-9) break;
    d -= tilbage;
    const nk = p.k + DK[p.ud];
    const nr = p.r + DR[p.ud];
    const nind = modsat(p.ud);
    if (!spor.har(p.k, p.r, p.ud) || !spor.har(nk, nr, nind)) break;
    p = { k: nk, r: nr, ind: nind, ud: udAf(spor, nk, nr, nind), t: 0 };
  }
  return ud;
}

/** Ligger forbindelserne mellem ternene under toget der stadig i sporet? */
function ligger(spor: Spor, under: Plads[]): boolean {
  if (under.length === 1) return spor.harSpor(under[0].k, under[0].r);
  return under.every((p, i) => (i === 0 || spor.har(p.k, p.r, p.ind)) && (i === under.length - 1 || spor.har(p.k, p.r, p.ud)));
}

/** Togets mål i tern. */
export const VOGNE = 3;
/** Fra næsen af lokomotivet til midten af det. */
export const NAESE = 0.36;
/** Mellem midten af to vogne. */
export const AFSTAND = 0.78;
/** Hele togets længde, fra forreste til bageste kant. */
export const TOGLAENGDE = 2 * NAESE + (VOGNE - 1) * AFSTAND;
/** Fart i tern pr. sekund. */
export const FART = 1.4;
/** Så længe holder toget ved en ende, før det kører tilbage. */
export const HOLD = 0.8;

export class Tog {
  /** Togets forreste punkt (i den retning, det kører). */
  front: Plads;
  /** Kører toget? Et tryk stopper og starter det. */
  koerer = true;
  /** Sekunder, toget endnu holder ved en ende. */
  holder = 0;
  /** Er lokomotivet forrest? Efter en ende skubber det vognene tilbage. */
  lokoForrest = true;

  constructor(front: Plads) {
    this.front = { ...front };
  }

  /** Sæt toget på sporet med midten på ternet (k, r). Null, hvis der intet spor er. */
  static paa(spor: Spor, k: number, r: number): Tog | null {
    const sider = spor.sider(k, r);
    if (sider.length === 0) return null;
    const ind = sider[0];
    const midt: Plads = { k, r, ind, ud: udAf(spor, k, r, ind), t: 0.5 };
    // Er sporet kort, kommer toget så langt frem, det kan, og vognene står tæt bag det.
    return new Tog(koer(spor, midt, TOGLAENGDE / 2).p);
  }

  /** Midten af hver vogn, forrest først. Vognene følger efter på samme spor (og står tæt ved en ende). */
  vogne(spor: Spor): Plads[] {
    const bag = vend(this.front);
    const ud: Plads[] = [];
    for (let i = 0; i < VOGNE; i++) ud.push(vend(koer(spor, bag, NAESE + i * AFSTAND).p));
    return ud;
  }

  /** Nummeret på lokomotivet i vogne(). */
  get loko(): number {
    return this.lokoForrest ? 0 : VOGNE - 1;
  }

  /** Står hele toget på sporet? */
  paaSporet(spor: Spor): boolean {
    return paaSporet(spor, this.front) && ligger(spor, ternUnder(spor, this.front));
  }

  /**
   * Sporet er ændret fra `foer` til `nyt`. Ligger sporet under hele toget der stadig, flyttes toget over på det nye
   * spor på samme sted (stykket under lokomotivets næse kan være blevet til et sving eller en ende), og giver true.
   * Er noget af sporet under toget væk, giver det false, og toget skal løftes af.
   */
  tilpas(nyt: Spor, foer: Spor): boolean {
    if (!ligger(nyt, ternUnder(foer, this.front))) return false;
    const f = this.front;
    const ind = nyt.har(f.k, f.r, f.ind) ? f.ind : (nyt.sider(f.k, f.r)[0] ?? f.ind);
    const ny: Plads = { k: f.k, r: f.r, ind, ud: udAf(nyt, f.k, f.r, ind), t: 0 };
    // Samme afstand ind i ternet som før, så toget ikke hopper.
    ny.t = Math.min(1, (f.t * laengde(foer, f)) / laengde(nyt, ny));
    this.front = ny;
    // Er sporet forlænget foran et tog, der holder ved enden, kører det videre i stedet for at vende.
    if (this.holder > 0 && nyt.har(ny.k, ny.r, ny.ud) && nyt.har(ny.k + DK[ny.ud], ny.r + DR[ny.ud], modsat(ny.ud))) this.holder = 0;
    return true;
  }

  /** Tryk på toget: det stopper, eller kører videre. */
  tryk(): void {
    this.koerer = !this.koerer;
  }

  /** Tiden går `dt` sekunder. */
  opdater(spor: Spor, dt: number): void {
    if (!this.koerer || dt <= 0) return;
    if (this.holder > 0) {
      this.holder -= dt;
      if (this.holder <= 0) {
        // Kør tilbage: den bageste kant bliver forrest.
        this.front = koer(spor, vend(this.front), TOGLAENGDE).p;
        this.lokoForrest = !this.lokoForrest;
        this.holder = 0;
      }
      return;
    }
    const { p, rest } = koer(spor, this.front, FART * dt);
    this.front = p;
    if (rest > 0) this.holder = HOLD;
  }
}

