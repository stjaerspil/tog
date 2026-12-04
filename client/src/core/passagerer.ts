/**
 * Stationer og passagerer (fase 2). Ingen Phaser og intet DOM her.
 *
 * - En station bygges med et tryk på et lige stykke spor tæt ved en by (højst STATION_AFSTAND tern væk). Hver by har
 *   højst én station: en ny flytter den. Forsvinder sporet under stationen, eller bliver stykket et sving eller et
 *   sporskifte, forsvinder stationen også.
 * - Ved en by med station kommer der passagerer (folk og dyr), når der er en anden by med station. Hver passager skal
 *   til en af de andre byer med station.
 * - Holder toget ved en station, står passagererne til byen af toget, og de ventende stiger på, så længe der er plads.
 */
import { byVed, type By } from './byer';
import { modsat, type Spor, type Tern } from './spor';

/** Folk og dyr, der kan rejse med toget. Varer kommer senere (planens afsnit 11, punkt 8). */
export const SLAGS = ['pige', 'dreng', 'mand', 'dame', 'hund', 'gris'] as const;
export type Slags = (typeof SLAGS)[number];

export interface Passager {
  /** Et nummer, så visningen kan følge den samme passager fra perronen ind i toget. */
  nr: number;
  slags: Slags;
  /** Byen, passageren skal til. */
  til: number;
}

export interface Station {
  by: number;
  k: number;
  r: number;
}

/** Højst så mange passagerer venter ved en station. */
export const MAKS_VENTENDE = 4;
/** Så mange passagerer kan der være i toget (to i hver vogn bag lokomotivet). */
export const PLADSER = 4;
/** Sekunder mellem to nye passagerer ved en station. */
export const NY_PASSAGER = 3;

/** Er stykket på ternet et lige spor (to forbindelser lige over for hinanden, også på skrå)? */
export function ligeStykke(spor: Spor, k: number, r: number): boolean {
  const s = spor.sider(k, r);
  return s.length === 2 && s[1] === modsat(s[0]);
}

/** Det, der skete ved en station: hvem steg af (kom frem), og hvem steg på. */
export interface Ophold {
  station: Station;
  af: Passager[];
  paa: Passager[];
}

/** Nøglen for det fælles tog, når der ikke gives et tog. */
const ET = Symbol('toget');

export class Passagerer {
  readonly stationer: Station[] = [];
  /** De ventende ved hver by (byens id). */
  readonly ventende = new Map<number, Passager[]>();
  /** Passagererne i hvert tog (togene er nøglerne). Uden et tog bruges ét fælles tog. */
  private readonly ombord = new Map<unknown, Passager[]>();
  /** Hvor mange passagerer der er kommet frem i alt (kun til tests: Tog er en sandkasse uden point, Martin 4/12). */
  leveret = 0;
  private naesteNr = 1;
  /** Sekunder til næste passager ved hver by. */
  private readonly ur = new Map<number, number>();

  constructor(
    readonly byer: readonly By[],
    private readonly rnd: () => number = Math.random,
  ) {}

  station(by: number): Station | undefined {
    return this.stationer.find((s) => s.by === by);
  }

  stationPaa(k: number, r: number): Station | undefined {
    return this.stationer.find((s) => s.k === k && s.r === r);
  }

  /** Den by, en station på ternet ville høre til, hvis der kan ligge en station dér (`maa`: terrænet). */
  stationsBy(spor: Spor, k: number, r: number, maa: (k: number, r: number) => boolean = () => true): By | undefined {
    if (!ligeStykke(spor, k, r) || !maa(k, r)) return undefined;
    return byVed(this.byer, k, r);
  }

  /** Byg en station på ternet. Giver stationen, eller undefined, hvis der ikke kan ligge en station dér. */
  byg(spor: Spor, k: number, r: number, maa?: (k: number, r: number) => boolean): Station | undefined {
    const by = this.stationsBy(spor, k, r, maa);
    if (!by) return undefined;
    const gammel = this.station(by.id);
    if (gammel?.k === k && gammel.r === r) return gammel;
    if (gammel) this.stationer.splice(this.stationer.indexOf(gammel), 1);
    const st: Station = { by: by.id, k, r };
    this.stationer.push(st);
    if (!this.ur.has(by.id)) this.ur.set(by.id, 1);
    return st;
  }

  /** Sporet er ændret: stationer, der ikke længere ligger på et lige stykke, forsvinder med deres ventende. */
  tilpas(spor: Spor): Station[] {
    const vaek = this.stationer.filter((s) => !ligeStykke(spor, s.k, s.r));
    for (const s of vaek) {
      this.stationer.splice(this.stationer.indexOf(s), 1);
      this.ventende.delete(s.by);
      this.ur.delete(s.by);
    }
    return vaek;
  }

  /** Ventende ved byen. */
  venter(by: number): Passager[] {
    return this.ventende.get(by) ?? [];
  }

  /** Tiden går: nye passagerer ved byer med station, når der er et sted at rejse hen. Giver de nye. */
  tik(dt: number): Passager[] {
    const nye: Passager[] = [];
    if (this.stationer.length < 2 || dt <= 0) return nye;
    for (const st of this.stationer) {
      const tid = (this.ur.get(st.by) ?? NY_PASSAGER) - dt;
      if (tid > 0) {
        this.ur.set(st.by, tid);
        continue;
      }
      this.ur.set(st.by, NY_PASSAGER);
      const liste = this.venter(st.by);
      if (liste.length >= MAKS_VENTENDE) continue;
      const andre = this.stationer.filter((s) => s.by !== st.by);
      const p: Passager = {
        nr: this.naesteNr++,
        slags: SLAGS[Math.floor(this.rnd() * SLAGS.length) % SLAGS.length],
        til: andre[Math.floor(this.rnd() * andre.length) % andre.length].by,
      };
      this.ventende.set(st.by, [...liste, p]);
      nye.push(p);
    }
    return nye;
  }

  /** Alle passagerer i alle togene. */
  get iToget(): Passager[] {
    return [...this.ombord.values()].flat();
  }

  /** Passagererne i ét tog. */
  iTog(tog: unknown = ET): Passager[] {
    return this.ombord.get(tog) ?? [];
  }

  /** Toget holder ved stationen på ternet: passagererne til byen står af, og de ventende stiger på. */
  holdVed(k: number, r: number, tog: unknown = ET): Ophold | undefined {
    const station = this.stationPaa(k, r);
    if (!station) return undefined;
    const i = this.iTog(tog);
    const af = i.filter((p) => p.til === station.by);
    const bliver = i.filter((p) => p.til !== station.by);
    this.leveret += af.length;
    const liste = this.venter(station.by);
    const plads = Math.max(0, PLADSER - bliver.length);
    const paa = liste.slice(0, plads);
    this.ventende.set(station.by, liste.slice(plads));
    this.ombord.set(tog, [...bliver, ...paa]);
    return { station, af, paa };
  }

  /** Et tog er væk (løftet af eller sat et nyt sted): passagererne i det går hjem. Uden tog: alle togene. */
  tomToget(tog?: unknown): void {
    if (tog === undefined) this.ombord.clear();
    else this.ombord.delete(tog);
  }

  /** Stationerne, som de gemmes: [by, kol, raek]. Passagererne gemmes ikke. */
  gem(): [number, number, number][] {
    return this.stationer.map((s) => [s.by, s.k, s.r]);
  }

  /** Læs gemte stationer. Det, der ikke passer til byerne og sporet, springes over. */
  laes(data: unknown, spor: Spor, maa?: (k: number, r: number) => boolean): void {
    if (!Array.isArray(data)) return;
    for (const d of data) {
      if (!Array.isArray(d) || d.length !== 3) continue;
      const [by, k, r] = d as unknown[];
      if (typeof k !== 'number' || typeof r !== 'number') continue;
      if (this.stationsBy(spor, k, r, maa)?.id !== by) continue;
      this.byg(spor, k, r, maa);
    }
  }
}

/** Ternet er en stations tern. */
export const somTern = (s: Station): Tern => [s.k, s.r];
