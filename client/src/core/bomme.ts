/**
 * Bommene ved jernbaneoverkørslerne (Martins ønske 4/12): når et tog nærmer sig, blinker lysene, klokken ringer, og
 * bommene går ned. Bilerne venter, til toget er kørt forbi, og bommene er oppe igen. Ingen Phaser og intet DOM her.
 */
import type { Tern } from './spor';

/** Så tæt på overkørslens midte (i tern) skal en vogn være, før bommene går ned. */
export const NAER = 2.6;
/** Sekunder, bommene er om at gå helt ned eller op. */
export const BOM_TID = 0.9;

export interface Overkoersel {
  k: number;
  r: number;
  /** Hvor langt nede bommene er: 0 er oppe, 1 er helt nede. */
  nede: number;
  /** Er et tog i nærheden (bommene skal ned)? */
  tog: boolean;
}

const noegle = (k: number, r: number) => k * 1000 + r;

export class Bomme {
  private readonly alle = new Map<number, Overkoersel>();

  /** Overkørslerne er ændret (sporet eller vejen er tegnet om). De, der er der endnu, beholder deres bomme. */
  saet(tern: readonly Tern[]): void {
    const nye = new Set(tern.map(([k, r]) => noegle(k, r)));
    for (const n of this.alle.keys()) if (!nye.has(n)) this.alle.delete(n);
    for (const [k, r] of tern) if (!this.alle.has(noegle(k, r))) this.alle.set(noegle(k, r), { k, r, nede: 0, tog: false });
  }

  get liste(): Overkoersel[] {
    return [...this.alle.values()];
  }

  /**
   * Tiden går `dt` sekunder. `vogne` er togets vogne (midten, i ternenes tal). Giver de overkørsler, hvor bommene
   * lige er begyndt at gå ned (så klokken kan ringe).
   */
  opdater(dt: number, vogne: readonly { x: number; y: number }[]): Overkoersel[] {
    const lukker: Overkoersel[] = [];
    for (const o of this.alle.values()) {
      const tog = vogne.some((v) => Math.hypot(v.x - o.k, v.y - o.r) < NAER);
      if (tog && !o.tog) lukker.push(o);
      o.tog = tog;
      const skridt = dt / BOM_TID;
      o.nede = tog ? Math.min(1, o.nede + skridt) : Math.max(0, o.nede - skridt);
    }
    return lukker;
  }

  /** Er overkørslen på ternet lukket for bilerne (et tog er nær, eller bommene er ikke helt oppe)? */
  lukket(k: number, r: number): boolean {
    const o = this.alle.get(noegle(k, r));
    return !!o && (o.tog || o.nede > 0);
  }

  /** Blinker lysene (et tog er nær, eller bommene er ikke helt oppe)? */
  blinker(o: Overkoersel): boolean {
    return o.tog || o.nede > 0;
  }
}
