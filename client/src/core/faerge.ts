/**
 * Færger (Martins ønske 4/12): et tryk på en bro gør den til en færgerute, og et tryk mere gør den til en bro igen.
 *
 * En færgerute er en lige bro over vand (alle ternene på række, samme vej). Over vandet sejler en færge med skinner
 * på dækket. Kommer et tog til ruten, og færgen ligger i den anden ende, venter toget ved kajen, til færgen er sejlet
 * over. Så kører toget ombord, færgen sejler det over vandet, og toget kører i land i den anden ende.
 *
 * Toget kører på sit spor hele vejen (sporet under færgen er der stadig, det tegnes bare ikke): færgen følger med
 * toget, så det ser ud, som om den bærer det. Færgen er så lang som toget.
 *
 * Ingen Phaser og intet DOM her.
 */
import { DK, DR, modsat, type Side, type Spor } from './spor';

/** Færgens længde i tern (toget er ca. 2,3 tern langt). */
export const FAERGE_LAENGDE = 2.6;
/** Færgens fart, når den sejler tom over (tern pr. sekund). */
export const FAERGE_FART = 1.6;

export interface Rute {
  /** Ternene fra ende A til ende B. */
  tern: [number, number][];
  /** Retningen fra A mod B (en af de otte sider). */
  ret: Side;
}

/** Et punkt på toget: midten af en vogn og retningen, toget kører. */
export interface Vognpunkt {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

const noegle = (k: number, r: number) => `${k},${r}`;

/** Er sporet i ternet lige (to modsatte sider) i retningen `s` (eller dens modsatte)? */
function lige(spor: Spor, k: number, r: number, s: Side): boolean {
  const sider = spor.sider(k, r);
  return sider.length === 2 && sider.includes(s) && sider.includes(modsat(s));
}

/**
 * Den færgerute, ternet (k, r) er en del af: broen, ternet ligger på, hvis den er lige hele vejen over vandet.
 * Null, hvis ternet ikke er en lige bro.
 */
export function findRute(spor: Spor, k: number, r: number, vand: (k: number, r: number) => boolean): Rute | null {
  if (!vand(k, r)) return null;
  const sider = spor.sider(k, r);
  if (sider.length !== 2 || sider[1] !== modsat(sider[0])) return null;
  // A til B går altid mod øst, syd eller sydøst/sydvest, så samme bro altid giver samme rute.
  const ret = (sider[0] >= 1 && sider[0] <= 4 ? sider[0] : sider[1]) as Side;
  const ud: [number, number][] = [[k, r]];
  for (const s of [ret, modsat(ret)]) {
    let a = k;
    let b = r;
    for (;;) {
      const na = a + DK[s];
      const nb = b + DR[s];
      if (!vand(na, nb) || !lige(spor, na, nb, s)) break;
      a = na;
      b = nb;
      if (s === ret) ud.push([a, b]);
      else ud.unshift([a, b]);
    }
  }
  return { tern: ud, ret };
}

interface Faerge {
  rute: Rute;
  /** Færgens midte langs ruten (u: ternet i ruten med nummer u har midten i u). */
  c: number;
}

/** Hvor langt et punkt er langs ruten (u) og ud til siden (v). */
function iRuten(rute: Rute, x: number, y: number): { u: number; v: number } {
  const [k0, r0] = rute.tern[0];
  const l = Math.hypot(DK[rute.ret], DR[rute.ret]);
  const ex = DK[rute.ret] / l;
  const ey = DR[rute.ret] / l;
  const dx = x - k0;
  const dy = y - r0;
  // Et skridt langs ruten er ét tern (på skrå er det l lang).
  return { u: (dx * ex + dy * ey) / l, v: -dx * ey + dy * ex };
}

export class Faerger {
  private faerger = new Map<string, Faerge>();

  /** Rutens nøgle: dens første tern. */
  private static noegle(rute: Rute): string {
    return noegle(...rute.tern[0]);
  }

  get ruter(): Rute[] {
    return [...this.faerger.values()].map((f) => f.rute);
  }

  /** Færgerne: rute og midte langs ruten. */
  get liste(): { rute: Rute; c: number }[] {
    return [...this.faerger.values()].map(({ rute, c }) => ({ rute, c }));
  }

  /** Færgens yderste midter i hver ende af ruten (A og B). Er ruten kortere end færgen, ligger den midt på. */
  static ender(rute: Rute): [number, number] {
    const L = rute.tern.length;
    const a = -0.5 + FAERGE_LAENGDE / 2;
    const b = L - 0.5 - FAERGE_LAENGDE / 2;
    return a <= b ? [a, b] : [(L - 1) / 2, (L - 1) / 2];
  }

  /** Er ternet en del af en færgerute (så tegnes der ingen bro)? */
  erFaerge(k: number, r: number): boolean {
    for (const f of this.faerger.values()) if (f.rute.tern.some(([a, b]) => a === k && b === r)) return true;
    return false;
  }

  /** Et tryk på en bro: den bliver til en færgerute, eller en færgerute bliver en bro. Giver den nye tilstand, eller null. */
  skift(spor: Spor, k: number, r: number, vand: (k: number, r: number) => boolean): 'faerge' | 'bro' | null {
    const rute = findRute(spor, k, r, vand);
    if (!rute) return null;
    const n = Faerger.noegle(rute);
    if (this.faerger.has(n)) {
      this.faerger.delete(n);
      return 'bro';
    }
    this.faerger.set(n, { rute, c: Faerger.ender(rute)[0] });
    return 'faerge';
  }

  /** Sporet er ændret: ruter, der ikke længere er lige broer (eller er blevet længere eller kortere), forsvinder. */
  tilpas(spor: Spor, vand: (k: number, r: number) => boolean): void {
    for (const [n, f] of [...this.faerger]) {
      const [k, r] = f.rute.tern[0];
      const ny = findRute(spor, k, r, vand);
      if (!ny || Faerger.noegle(ny) !== n || ny.tern.length !== f.rute.tern.length) this.faerger.delete(n);
    }
  }

  /**
   * Tiden går. `tog` er hvert togs vogne (forrest først, i den retning toget kører). Giver for hvert tog, om det må
   * køre: et tog, der står ved kajen og venter på færgen, må ikke.
   */
  opdater(dt: number, tog: readonly (readonly Vognpunkt[])[]): boolean[] {
    const maa = tog.map(() => true);
    for (const f of this.faerger.values()) {
      const [cA, cB] = Faerger.ender(f.rute);
      const L = f.rute.tern.length;
      // Hvilke tog er på færgen, og hvilke venter ved en af enderne?
      let paa: number | null = null;
      const venter: { i: number; ende: number }[] = [];
      tog.forEach((vogne, i) => {
        if (vogne.length === 0) return;
        const pos = vogne.map((p) => ({ ...iRuten(f.rute, p.x, p.y), p }));
        if (pos.some((q) => Math.abs(q.v) < 0.5 && q.u > -0.4 && q.u < L - 0.6)) {
          paa = i;
          return;
        }
        // Næsen af toget (lidt foran den forreste vogn) og retningen langs ruten.
        const forrest = vogne[0];
        const næse = iRuten(f.rute, forrest.x + forrest.rx * 0.36, forrest.y + forrest.ry * 0.36);
        const l = Math.hypot(DK[f.rute.ret], DR[f.rute.ret]);
        const mod = (forrest.rx * DK[f.rute.ret] + forrest.ry * DR[f.rute.ret]) / l;
        if (Math.abs(næse.v) > 0.5) return;
        if (mod > 0.5 && næse.u > -1.6 && næse.u <= -0.5) venter.push({ i, ende: cA });
        else if (mod < -0.5 && næse.u < L - 1 + 1.6 && næse.u >= L - 0.5) venter.push({ i, ende: cB });
      });
      if (paa !== null) {
        // Færgen følger toget: midten af toget, men aldrig ud over enderne.
        const vogne = tog[paa];
        const u = vogne.reduce((s, p) => s + iRuten(f.rute, p.x, p.y).u, 0) / vogne.length;
        f.c = Math.min(cB, Math.max(cA, u));
        // Andre tog venter, til færgen er fri.
        for (const v of venter) maa[v.i] = false;
        continue;
      }
      // Ingen ombord: færgen sejler over til det første tog, der venter.
      const maal = venter[0];
      if (!maal) continue;
      const d = maal.ende - f.c;
      const skridt = FAERGE_FART * Math.max(0, dt);
      f.c = Math.abs(d) <= skridt ? maal.ende : f.c + Math.sign(d) * skridt;
      for (const v of venter) if (Math.abs(f.c - v.ende) > 1e-6 || v !== maal) maa[v.i] = false;
    }
    return maa;
  }

  /** Gem ruterne som deres første tern. */
  gem(): [number, number][] {
    return [...this.faerger.values()].map((f) => f.rute.tern[0]);
  }

  /** Læs gemte ruter. Dem, der ikke længere er lige broer, springes over. */
  static laes(data: unknown, spor: Spor, vand: (k: number, r: number) => boolean): Faerger {
    const ud = new Faerger();
    if (!Array.isArray(data)) return ud;
    for (const x of data) {
      if (!Array.isArray(x) || !Number.isInteger(x[0]) || !Number.isInteger(x[1])) continue;
      const rute = findRute(spor, x[0], x[1], vand);
      if (!rute || ud.faerger.has(Faerger.noegle(rute))) continue;
      ud.faerger.set(Faerger.noegle(rute), { rute, c: Faerger.ender(rute)[0] });
    }
    return ud;
  }
}
