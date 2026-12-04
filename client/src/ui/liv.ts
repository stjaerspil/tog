/**
 * Liv-knappen: barnet sætter dyr ud på engen, både og ænder på vandet og bygger landingsbaner, hvor der så kommer fly.
 *
 * - Et tryk på liv-knappen åbner en skuffe med billeder: ko, gris, får, hest, høne, and, sejlbåd, motorbåd og fly
 *   (landingsbanen). Det valgte billede er gult.
 * - Et tryk på kortet sætter det valgte ud dér. Dyr kun på græs, ænder og både kun på vand, og en landingsbane kun
 *   på græs med plads til den. Et tryk på en landingsbane med fly valgt drejer den.
 * - Et tryk på et dyr, en båd eller et fly (med alle knapper) giver dets lyd, og dyret hopper.
 * - Viskelæderet fjerner dem.
 * Dyr og baner gemmes i localStorage pr. profil.
 */
import type { Kort } from '../core/kort';
import { Liv, paaVand, SLAGS, type Fri, type Slags, type Vaesen } from '../core/liv';
import { Lufthavn, type Fly } from '../core/lufthavn';
import { load, save, storageKey, type KeyValueStore } from '../core/profil';
import { screenToTile, tileToScreen } from '../render/iso';
import { LivLag } from '../render/LivLag';
import type { KortScene } from '../render/KortScene';
import type { LydNavn } from './lyde';
import { lydspiller } from './lydspiller';
import { knap } from './spil';

export type Valg = Slags | 'bane';
export const VALG: readonly Valg[] = [...SLAGS, 'bane'];

const LYD: Record<Slags, LydNavn> = { ko: 'mu', gris: 'oef', faar: 'maeh', hest: 'vrinsk', hoene: 'kykliky', and: 'rap', sejlbaad: 'tut', motorbaad: 'brum' };

/** Hvor tæt på et dyr eller fly (i skærmpunkter) et tryk skal være for at ramme det. */
const RAM = 40;

interface GemtAlt {
  v: 1;
  liv: unknown;
  lufthavn: unknown;
}

export class LivStyring {
  liv: Liv;
  lufthavn: Lufthavn;
  valgt: Valg = 'ko';
  private readonly lag: LivLag;
  readonly skuffe: HTMLElement;
  private readonly valgKnapper = new Map<Valg, HTMLButtonElement>();
  private readonly noegle: string;
  /** Må et væsen være på ternet: græs eller vand, og intet spor, vej eller by. */
  readonly fri: Fri;
  /** Er ternet frit græs (til en landingsbane)? */
  private readonly friJord: (k: number, r: number) => boolean;

  constructor(
    private readonly scene: KortScene,
    kort: Kort,
    private readonly lager: KeyValueStore,
    spiller: string | null,
    /** Ligger der noget på ternet (spor, vej, by)? Spillet ved det. */
    optaget: (k: number, r: number) => boolean,
  ) {
    this.noegle = storageKey(spiller, 'liv');
    const terraen = (k: number, r: number) => (kort.indenfor(k, r) ? kort.hent(k, r) : null);
    this.friJord = (k, r) => terraen(k, r) === 'graes' && !optaget(k, r) && !this.lufthavn.optager(k, r);
    const vand = (k: number, r: number) => terraen(k, r) === 'vand' && !optaget(k, r);
    this.fri = (v) => (v ? vand : this.friJord);
    const gemt = load<GemtAlt | null>(lager, this.noegle, null);
    this.lufthavn = Lufthavn.laes(gemt?.lufthavn, (k, r) => terraen(k, r) === 'graes' && !optaget(k, r));
    this.liv = Liv.laes(gemt?.liv);
    this.lag = new LivLag(scene);
    this.lag.tegnBaner(this.lufthavn.baner);

    this.skuffe = document.createElement('div');
    this.skuffe.className = 'skuffe';
    this.skuffe.hidden = true;
    for (const v of VALG) {
      const b = knap(`liv-${v}`, v === 'bane' ? 'fly' : v, () => this.vaelg(v));
      this.valgKnapper.set(v, b);
      this.skuffe.append(b);
    }
    this.vaelg('ko', false);
  }

  vaelg(v: Valg, medLyd = true): void {
    this.valgt = v;
    for (const [n, b] of this.valgKnapper) b.classList.toggle('on', n === v);
    if (medLyd) lydspiller.spil(v === 'bane' ? 'tryk' : LYD[v]);
  }

  /** Vis eller skjul skuffen (liv-knappen er valgt eller ej). */
  vis(aaben: boolean): void {
    this.skuffe.hidden = !aaben;
  }

  private gem(): void {
    save(this.lager, this.noegle, { v: 1, liv: this.liv.gem(), lufthavn: this.lufthavn.gem() } satisfies GemtAlt);
  }

  /** Et tryk på kortet med liv-knappen valgt: sæt det valgte ud (eller drej en landingsbane). */
  saet(wx: number, wy: number): void {
    const t = screenToTile(wx, wy);
    if (this.valgt === 'bane') {
      const b = this.lufthavn.optager(t.col, t.row);
      if (b ? this.lufthavn.drej(b, this.friJord) : this.lufthavn.byg(t.col, t.row, this.friJord)) {
        this.lag.tegnBaner(this.lufthavn.baner);
        lydspiller.spil('bane');
        this.gem();
      } else lydspiller.spil('forkert');
      return;
    }
    if (!this.liv.saet(this.valgt, t.col, t.row, this.fri)) return void lydspiller.spil('forkert');
    lydspiller.spil(LYD[this.valgt]);
    this.gem();
  }

  /** Rammer trykket et dyr, en båd eller et fly, siger det sin lyd. */
  tryk(wx: number, wy: number): boolean {
    const ram = Math.max(24, RAM / this.scene.status().zoom);
    let bedst: Vaesen | Fly | null = null;
    let afstand = ram;
    for (const v of this.liv.vaesner) {
      const s = tileToScreen(v.x, v.y);
      const d = Math.hypot(s.x - wx, s.y - 8 - wy);
      if (d < afstand) [afstand, bedst] = [d, v];
    }
    for (const f of this.lufthavn.fly) {
      const s = tileToScreen(f.pose.x, f.pose.y);
      const d = Math.hypot(s.x - wx, s.y - f.pose.z - 8 - wy);
      if (d < afstand) [afstand, bedst] = [d, f];
    }
    if (!bedst) return false;
    if ('slags' in bedst) {
      bedst.hop = 0.5;
      lydspiller.spil(LYD[bedst.slags]);
    } else lydspiller.spil('fly');
    return true;
  }

  /** Viskelæderet: fjern dyr, både og landingsbaner på ternet. */
  fjern(k: number, r: number): boolean {
    const a = this.liv.fjern(k, r);
    const b = this.lufthavn.fjern(k, r);
    if (b) this.lag.tegnBaner(this.lufthavn.baner);
    if (a || b) this.gem();
    return a || b;
  }

  /** Ligger der en landingsbane på ternet (så kan der ikke bygges spor eller vej)? */
  optager(k: number, r: number): boolean {
    return !!this.lufthavn.optager(k, r);
  }

  tik(dt: number): void {
    const vaek = this.liv.opdater(dt, this.fri);
    if (vaek.length) {
      lydspiller.spil('puf');
      this.gem();
    }
    this.lufthavn.opdater(dt);
    this.lag.tegn(this.liv.vaesner, this.lufthavn.fly, dt);
  }

  /** Til browsertestene. */
  status() {
    return {
      valgt: this.valgt,
      vaesner: this.liv.vaesner.map((v) => ({ slags: v.slags, x: v.x, y: v.y, vand: paaVand(v.slags) })),
      baner: this.lufthavn.baner.map((b) => ({ ...b })),
      fly: this.lufthavn.fly.map((f) => ({ tilstand: f.tilstand, ...f.pose })),
    };
  }

  luk(): void {
    this.lag.fjern();
    this.skuffe.remove();
  }
}
