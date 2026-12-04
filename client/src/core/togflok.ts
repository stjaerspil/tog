/**
 * Flere tog på samme spor. Ingen Phaser og intet DOM her.
 *
 * Hvert tog kigger et lille stykke frem ad sporet foran næsen. Står der et andet tog dér, venter det i stedet for at
 * køre ind i det. Mødes to tog med næserne mod hinanden, holder de et øjeblik og kører tilbage, som ved en ende af
 * sporet. Venter et tog længe (toget foran er stoppet med et tryk), kører det også tilbage, så ingen står fast.
 * I en krydsning eller ved et sporskifte, hvor to tog venter på hinanden uden at have næserne mod hinanden, får det
 * ældste tog lov at køre først.
 *
 * Selve kørslen (Tog.opdater) kaldes udefra med `flyt`, så stationer og andet kan komme med.
 */
import type { Spor } from './spor';
import { HOLD, koer, punkt, Tog, type Punkt } from './tog';

/** Højst så mange tog på kortet. Sættes et tog mere, forsvinder det ældste. */
export const MAKS_TOG = 8;
/** Så langt foran næsen (i tern) kigger toget efter andre tog. */
export const FORAN = 0.3;
/** Et punkt nærmere end dette på midten af en anden vogn rammer vognen (en vogn er 0,7 lang). */
export const RADIUS = 0.42;
/** Så tæt må vognene på to tog højst stå, når et nyt tog sættes. */
export const PLADS = 0.75;
/** Så mange sekunder venter et tog på et andet, før det kører tilbage. */
export const VENT = 3;

/** Punkter fra næsen og et stykke frem ad sporet. */
export function foran(spor: Spor, tog: Tog, laengde = FORAN, skridt = 4): Punkt[] {
  const ud = [punkt(spor, tog.front)];
  for (let i = 1; i <= skridt; i++) ud.push(punkt(spor, koer(spor, tog.front, (laengde * i) / skridt).p));
  return ud;
}

/** Midten af hver vogn som punkter. */
export function vognPunkter(spor: Spor, tog: Tog): Punkt[] {
  return tog.vogne(spor).map((v) => punkt(spor, v));
}

const naer = (a: Punkt, b: Punkt, d: number) => Math.hypot(a.x - b.x, a.y - b.y) < d;

export class Togflok {
  readonly tog: Tog[] = [];
  /** Sekunder, hvert tog har ventet på et andet. */
  private readonly venter = new Map<Tog, number>();

  /** Står det nye tog oven i et af de andre? */
  optaget(spor: Spor, nyt: Tog): boolean {
    const mine = vognPunkter(spor, nyt);
    return this.tog.some((t) => t !== nyt && vognPunkter(spor, t).some((p) => mine.some((q) => naer(p, q, PLADS))));
  }

  /**
   * Sæt et tog mere på sporet. Står det oven i et andet tog, sættes det ikke (giver false). Er der allerede
   * MAKS_TOG, forsvinder det ældste, og `fjernet` får det.
   */
  tilfoej(spor: Spor, nyt: Tog, fjernet?: (t: Tog) => void): boolean {
    if (this.optaget(spor, nyt)) return false;
    while (this.tog.length >= MAKS_TOG) {
      const gammel = this.tog.shift()!;
      this.venter.delete(gammel);
      fjernet?.(gammel);
    }
    this.tog.push(nyt);
    return true;
  }

  fjern(t: Tog): void {
    const i = this.tog.indexOf(t);
    if (i >= 0) this.tog.splice(i, 1);
    this.venter.delete(t);
  }

  /** Det tog, der står lige foran næsen på `t`, eller null. */
  blokeretAf(spor: Spor, t: Tog, vogne?: Map<Tog, Punkt[]>): Tog | null {
    const fremad = foran(spor, t);
    for (const a of this.tog) {
      if (a === t) continue;
      const pkt = vogne?.get(a) ?? vognPunkter(spor, a);
      if (pkt.some((v) => fremad.some((f) => naer(f, v, RADIUS)))) return a;
    }
    return null;
  }

  /** Hvor længe toget har ventet (til tests). */
  ventetid(t: Tog): number {
    return this.venter.get(t) ?? 0;
  }

  /**
   * Tiden går `dt` sekunder. Hvert tog, der ikke venter, køres med `flyt` (som kalder Tog.opdater). Et tog, der holder
   * ved en ende eller en station, tæller videre som før.
   */
  opdater(spor: Spor, dt: number, flyt: (t: Tog, dt: number) => void = (t, d) => t.opdater(spor, d)): void {
    if (dt <= 0) return;
    // Hvem står i vejen for hvem, regnet ud fra hvor togene stod, før nogen kørte.
    const vogne = new Map(this.tog.map((t) => [t, vognPunkter(spor, t)] as const));
    const blok = new Map<Tog, Tog | null>();
    for (const t of this.tog) blok.set(t, t.koerer && t.holder <= 0 ? this.blokeretAf(spor, t, vogne) : null);
    for (const t of [...this.tog]) {
      const b = blok.get(t) ?? null;
      if (!b) {
        this.venter.delete(t);
        flyt(t, dt);
        continue;
      }
      if (blok.get(b) === t) {
        if (modHinanden(spor, t, b)) {
          // Næse mod næse: hold et øjeblik og kør tilbage, som ved en ende.
          this.venter.delete(t);
          t.holder = HOLD;
          continue;
        }
        // I en krydsning eller et skifte: det ældste tog kører først.
        if (this.tog.indexOf(t) < this.tog.indexOf(b)) {
          this.venter.delete(t);
          flyt(t, dt);
          continue;
        }
      }
      const v = (this.venter.get(t) ?? 0) + dt;
      if (v >= VENT) {
        // Toget foran kommer ikke videre: kør tilbage.
        this.venter.delete(t);
        t.holder = HOLD;
      } else this.venter.set(t, v);
    }
  }
}

/** Kører de to tog mod hinanden (næserne peger hver sin vej)? */
function modHinanden(spor: Spor, a: Tog, b: Tog): boolean {
  const pa = punkt(spor, a.front);
  const pb = punkt(spor, b.front);
  return pa.rx * pb.rx + pa.ry * pb.ry < 0;
}
