/**
 * Vejbroer (Martins ønske 4/12): hvor en vej går over vand, bliver den en bro af sig selv.
 *
 * - En kort bro (højst VIPPE_MAKS tern vand) er en vippebro med to vipper, én i hver side. Kommer en båd tæt på,
 *   venter bilerne, til broen er tom, og så vipper begge halvdele op, så båden kan sejle igennem. Når båden er væk,
 *   går vipperne ned igen, og bilerne kører.
 * - En lang bro er en højbro på søjler. Den åbner aldrig: bådene sejler under den.
 *
 * Vejen over vand går altid lige (vej.ts, `vejLovlig`), så en bro er en række tern i én retning. Ingen Phaser og intet
 * DOM her.
 */
import type { Kort } from './kort';
import { DK, DR, LIGE_SIDER, modsat, type Side, type Spor, type Tern } from './spor';

/** Den længste vippebro (tern vand). Længere broer er højbroer. */
export const VIPPE_MAKS = 4;
/** Så tæt på broen (i tern) skal en båd være, før den åbner. */
export const BAAD_NAER = 1.9;
/** Sekunder, det tager vipperne at gå op (eller ned). */
export const VIPPE_TID = 1.6;

export type BroType = 'vippe' | 'hoej';

export interface Bro {
  /** Ternene over vand, fra den ene bred til den anden. */
  tern: Tern[];
  /** Retningen fra første til sidste tern (en af de fire lige sider). */
  side: Side;
  type: BroType;
  /** Hvor åben vippebroen er: 0 er nede (bilerne kører), 1 er helt oppe. */
  aaben: number;
  /** Broen skal åbne (en båd er tæt på): bilerne kører ikke ud på den. */
  vil: boolean;
}

const vaad = (kort: Kort, k: number, r: number) => kort.indenfor(k, r) && (kort.hent(k, r) === 'vand' || kort.hent(k, r) === 'vadested');

/** Vejens lige retning på ternet (en af N, Ø, S, V), hvis vejen går lige igennem. */
function lige(vej: Spor, k: number, r: number): Side | null {
  const ss = vej.sider(k, r);
  if (ss.length !== 2 || ss[1] !== modsat(ss[0])) return null;
  return LIGE_SIDER.includes(ss[0]) ? (ss[0] === 0 || ss[0] === 6 ? modsat(ss[0]) : ss[0]) : null;
}

/** Alle vejbroer: hver række af lige vej over vand. */
export function findBroer(vej: Spor, kort: Kort): Bro[] {
  const ud: Bro[] = [];
  const set = new Set<number>();
  for (let r = 0; r < vej.n; r++) {
    for (let k = 0; k < vej.n; k++) {
      if (set.has(k * 1000 + r) || !vaad(kort, k, r)) continue;
      const s = lige(vej, k, r);
      if (s === null) continue;
      // Start ved den første ende (bagud mod øst eller syd), og gå frem.
      const bag = modsat(s);
      let a: Tern = [k, r];
      while (vaad(kort, a[0] + DK[bag], a[1] + DR[bag]) && lige(vej, a[0] + DK[bag], a[1] + DR[bag]) === s) a = [a[0] + DK[bag], a[1] + DR[bag]];
      const tern: Tern[] = [];
      for (let t: Tern = a; vaad(kort, t[0], t[1]) && lige(vej, t[0], t[1]) === s; t = [t[0] + DK[s], t[1] + DR[s]]) {
        tern.push(t);
        set.add(t[0] * 1000 + t[1]);
      }
      ud.push({ tern, side: s, type: tern.length <= VIPPE_MAKS ? 'vippe' : 'hoej', aaben: 0, vil: false });
    }
  }
  return ud;
}

/** Broerne på kortet, og vippebroernes tilstand. */
export class Broer {
  liste: Bro[] = [];
  private paa = new Map<number, Bro>();

  /** Vejen eller landskabet er ændret: find broerne igen. Broer, der stadig findes, beholder deres tilstand. */
  saet(vej: Spor, kort: Kort): void {
    const gamle = new Map(this.liste.map((b) => [b.tern.map(([k, r]) => `${k},${r}`).join(' '), b]));
    this.liste = findBroer(vej, kort).map((b) => {
      const g = gamle.get(b.tern.map(([k, r]) => `${k},${r}`).join(' '));
      return g && g.type === b.type ? g : b;
    });
    this.paa = new Map();
    for (const b of this.liste) for (const [k, r] of b.tern) this.paa.set(k * 1000 + r, b);
  }

  /** Broen på ternet (eller undefined). */
  ved(k: number, r: number): Bro | undefined {
    return this.paa.get(k * 1000 + r);
  }

  /** Må bilerne ikke køre ud på ternet (en vippebro, der skal åbne eller er åben)? */
  lukket(k: number, r: number): boolean {
    const b = this.ved(k, r);
    return !!b && b.type === 'vippe' && (b.vil || b.aaben > 0);
  }

  /** Kan en båd sejle på ternet? Under en højbro altid, gennem en vippebro kun, når den er helt oppe. */
  kanSejle(k: number, r: number): boolean {
    const b = this.ved(k, r);
    return !b || b.type === 'hoej' || b.aaben >= 0.95;
  }

  /**
   * Tiden går. `baade` er hvor bådene er, `biler` hvor køretøjerne er (i ternenes tal). En vippebro åbner, når en båd
   * er tæt på og ingen bil er på broen, og lukker, når bådene er væk. Giver de broer, der lige er begyndt at gå op.
   */
  opdater(dt: number, baade: readonly { x: number; y: number }[], biler: readonly { x: number; y: number }[]): Bro[] {
    const starter: Bro[] = [];
    for (const b of this.liste) {
      if (b.type !== 'vippe') continue;
      const naer = (p: { x: number; y: number }, d: number) => b.tern.some(([k, r]) => Math.max(Math.abs(p.x - k), Math.abs(p.y - r)) < d);
      b.vil = baade.some((p) => naer(p, BAAD_NAER));
      const tom = !biler.some((p) => naer(p, 0.5));
      if (b.vil && tom) {
        if (b.aaben === 0) starter.push(b);
        b.aaben = Math.min(1, b.aaben + dt / VIPPE_TID);
      } else if (!b.vil) {
        // Ingen båd: ned igen. (Er der en bil på broen, før den er begyndt at åbne, venter båden bare.)
        b.aaben = Math.max(0, b.aaben - dt / VIPPE_TID);
      }
    }
    return starter;
  }
}
