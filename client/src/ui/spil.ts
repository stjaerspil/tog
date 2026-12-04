/**
 * Spillet: tegn spor med fingeren, visk ud, og sæt ét tog på sporet.
 *
 * - Spor-knappen: én finger trækker en lige streg (lige eller skråt), og hammeren bygger den. Uden hammeren
 *   forsvinder stregen. Sving og sporskifter kommer af en ny streg fra et spor. To fingre flytter og zoomer kortet.
 * - Vej-knappen: veje tegnes på samme måde som spor, men en ny streg fra en vej giver et vejkryds eller en sidevej.
 *   Biler, traktorer, busser og lastbiler kører selv på vejene (core/trafik.ts), og et tryk på et køretøj dytter.
 *   Hvor en vej går lige på tværs af et spor, er der en jernbaneoverkørsel: når toget kommer, blinker lysene, klokken
 *   ringer, og bommene går ned, mens bilerne venter (core/vej.ts og core/bomme.ts).
 * - Viskelæderet: én finger fjerner spor og vej, hvor den går.
 * - Landskab-knappen (Martins ønske 4/12): én finger maler skov, sø, bjerg eller græs (der fjerner dem) med en pensel
 *   på 1 x 1, 2 x 2 eller 3 x 3 tern (core/landskab.ts). Det malede landskab gemmes pr. profil.
 * - Veje må gå gennem bjerge (en tunnel) og over vand: en kort bro er en vippebro, der åbner for bådene, en lang en
 *   højbro (core/broer.ts).
 * - Værktøjerne ligger i værktøjslinjen (ui/vaerktoejslinje.ts): byg (spor, vej, station), landskab, tog, liv og
 *   viskelæderet.
 * - Tog-knappen: kataloget kommer frem (ui/katalog.ts), og et tryk på sporet sætter det valgte tog dér. Der kan køre
 *   flere tog på samme spor: de venter på hinanden (core/togflok.ts). Én finger flytter kortet.
 * - Et tryk på et tog får det til at fløjte og stoppe, og et tryk mere får det til at køre igen. Med viskelæderet
 *   løfter et tryk toget af sporet.
 * - Et tryk på en lige bro gør den til en færgerute: togene venter ved kajen, til færgen kommer, og færgen sejler dem
 *   over. Et tryk mere gør den til en bro igen (core/faerge.ts).
 * - Liv-knappen: et katalog med dyr, dinosaurer og både, som barnet trækker ud på kortet (ui/liv.ts).
 * - Station-knappen (fase 2): et tryk på et lige spor tæt ved en by bygger byens station. Ved byer med station kommer
 *   der passagerer med en ballon i farven på den by, de skal til. Toget holder ved stationerne, og de stiger af og på.
 * - Trykkes den valgte knap igen, er ingen valgt, og én finger flytter kortet.
 * - Sporskifter, krydsninger, broer og tunneler tegnes med sporet (core/spor.ts og core/sporTerraen.ts). Et tryk på
 *   et sporskifte eller dets håndtag skifter vej med et klonk (med spor-knappen, tog-knappen eller ingen knap valgt).
 * Sporet og vejene gemmes i localStorage pr. profil og ligger der igen, når siden genindlæses.
 *
 * Kun knapper og tryk (click virker med både finger og mus). Ingen tekst, hover, højreklik eller tastatur.
 */
import { load, save, storageKey, type KeyValueStore } from '../core/profil';
import { ens, Spor, ternPaaVejen, type Tern } from '../core/spor';
import { kanBygges, type SporLinje } from '../core/sporLinje';
import { kanLigge, kanSkifte, kanSkraa, sporslags } from '../core/sporTerraen';
import { punkt, Tog } from '../core/tog';
import { Togflok } from '../core/togflok';
import { togInfo, type TogType } from '../core/togtyper';
import { Bomme } from '../core/bomme';
import { Trafik } from '../core/trafik';
import { erOverkoersel, linjeMed, overkoersler, passer, vejKanLigge } from '../core/vej';
import { byPaa, byTern, TOGKORT_BYER, type By } from '../core/byer';
import { Passagerer } from '../core/passagerer';
import { ByLag } from '../render/ByLag';
import type { KortScene, Tegner } from '../render/KortScene';
import { screenToTile, screenToTileF, TILE_H, tileToScreen } from '../render/iso';
import { haandtag, SporLag, TogLag } from '../render/SporLag';
import { VejLag } from '../render/VejLag';
import { Katalog } from './katalog';
import { lydspiller } from './lydspiller';
import { LivSpil } from './liv';
import { Faerger } from '../core/faerge';
import { FaergeLag } from '../render/FaergeLag';
import { vognDybde } from '../render/dybde';
import { erBaad, underlag } from '../core/liv';
import { gemLandskab, kopierLandskab, laesLandskab, mal, penselTern, erMaling, erPensel, type Maling, type Pensel } from '../core/landskab';
import { lavTogkort, type Terraen } from '../core/kort';
import { Broer } from '../core/broer';
import { rydVej, vejLovlig, vejPaaGraes } from '../core/vej';
import { bilPunkt } from '../core/trafik';
import { VejBroLag } from '../render/VejBroLag';
import { knap, Vaerktoejslinje, type Vaerktoej } from './vaerktoejslinje';

export type { Vaerktoej } from './vaerktoejslinje';
/** Det, en streg bygger: spor eller vej. */
type Net = 'spor' | 'vej';

/** Hvor tæt på toget (i skærmpunkter) et tryk skal være for at ramme det. */
const RAM_TOG = 44;
/** Hvor tæt på et sporskiftes håndtag (i skærmpunkter) et tryk skal være (mindst 64 punkter bredt i alt). */
const RAM_HAANDTAG = 40;
/** Hvor tæt på et køretøj (i tern) et tryk skal være for at ramme det. */
const RAM_BIL = 0.45;

/** Det underlag, et dyr eller en båd står på, på et slags terræn. */
const underlagPaa = (t: Terraen) => (t === 'graes' ? 'jord' : t === 'vand' || t === 'vadested' ? 'vand' : null);

export class Spil {
  spor: Spor;
  /** Togene på sporet, ældste først. */
  readonly flok = new Togflok();
  /** Togkataloget over værktøjerne (ses med tog-knappen). */
  readonly katalog: Katalog;
  /** Byerne på kortet, stationerne og passagererne (fase 2). */
  readonly byer: readonly By[] = TOGKORT_BYER;
  readonly passagerer: Passagerer;
  private readonly byLag: ByLag;
  /** Kan en station ligge på ternet (på jorden, ikke på en bro eller i en tunnel)? */
  private readonly maaStation: (k: number, r: number) => boolean;
  private readonly stationNoegle: string;
  /** Vejene: et net for sig med samme regler for at tegne som sporet (core/vej.ts). */
  vej: Spor;
  readonly trafik = new Trafik();
  readonly bomme = new Bomme();
  /** Vejbroerne over vand: vippebroer og højbroer (core/broer.ts). */
  readonly broer = new Broer();
  private readonly broLag: VejBroLag;
  /** Det, landskabets pensel maler, og hvor stor den er. */
  maling: Maling = 'skov';
  pensel: Pensel = 1;
  private readonly landskabNoegle: string;
  private readonly valgNoegle: string;
  /** Landskabet er malet under det træk, fingeren er i gang med (gemmes, når fingeren slipper). */
  private maletTern = 0;
  private sidsteMaleLyd = 0;
  readonly vaerktoejer: Vaerktoejslinje;
  vaerktoej: Vaerktoej | null = 'spor';
  /** Stregen, der tegnes eller venter på hammeren. */
  private linje: SporLinje | null = null;
  /** Hvad stregen bygger. */
  private linjeNet: Net = 'spor';
  /** Ternet, stregen startede i, mens fingeren er nede. */
  private linjeStart: Tern | null = null;
  /** Stregen, der ventede på hammeren, da fingeren kom ned. */
  private ventende: SporLinje | null = null;
  private fingerNede = false;
  private readonly hammer: HTMLButtonElement;
  /** Sporet, mens viskelæderet er i gang (et knib fortryder det). */
  private visket: Spor | null = null;
  private visketVej: Spor | null = null;
  /** Hvor fingeren var sidst, i ternenes tal. */
  private sidst: { x: number; y: number } | null = null;
  /** Fingeren er gået ud over noget, der ikke kan have spor: der siges kun nej én gang pr. træk. */
  private sagdeNej = false;
  private readonly sporLag: SporLag;
  private readonly togLag: TogLag;
  /** Broer, der er gjort til færgeruter med et tryk (core/faerge.ts). */
  faerger: Faerger;
  private readonly faergeLag: FaergeLag;
  private readonly faergeNoegle: string;
  private readonly vand: (k: number, r: number) => boolean;
  private readonly vejLag: VejLag;
  /** Dyrene og bådene, barnet har sat ud (ui/liv.ts). */
  readonly liv: LivSpil;
  private readonly vejKanLigge: (k: number, r: number) => boolean;
  /** Vejkryds og skrå veje kun på græs. */
  private readonly vejGraes: (k: number, r: number) => boolean;
  /** På en bro og i en tunnel går vejen lige igennem (core/vej.ts). */
  private readonly vejLovlig: (vej: Spor, k: number, r: number) => boolean;
  private readonly vejNoegle: string;
  private readonly rod: HTMLElement;
  private readonly kanLigge: (k: number, r: number) => boolean;
  private readonly kanSkifte: (k: number, r: number) => boolean;
  private readonly kanSkraa: (k: number, r: number) => boolean;
  private readonly iTunnel: (k: number, r: number) => boolean;
  private readonly lagerNoegle: string;
  /** Tiden står stille (burgermenuen er åben). Toget tegnes stadig. */
  pause = false;
  private readonly opdater = (_t: number, delta: number) => this.tik(this.pause ? 0 : delta / 1000);
  private readonly tryk = (wx: number, wy: number) => this.trykPaaKortet(wx, wy);

  constructor(
    readonly scene: KortScene,
    forælder: HTMLElement,
    private readonly lager: KeyValueStore,
    readonly spiller: string | null,
  ) {
    this.lagerNoegle = storageKey(spiller, 'spor');
    this.stationNoegle = storageKey(spiller, 'stationer');
    this.landskabNoegle = storageKey(spiller, 'landskab');
    this.valgNoegle = storageKey(spiller, 'pensel');
    const kort = scene.kort;
    // Landskabet først (sporet og vejene afhænger af det): det oprindelige kort, og så det, spilleren har malet.
    const aendret = [...kopierLandskab(kort, lavTogkort(kort.stoerrelse)), ...laesLandskab(kort, load(lager, this.landskabNoegle, null))];
    if (aendret.length > 0) scene.tegnTerneneIgen(aendret);
    const gemtValg = load<{ maling?: unknown; pensel?: unknown } | null>(lager, this.valgNoegle, null);
    if (erMaling(gemtValg?.maling)) this.maling = gemtValg.maling;
    if (erPensel(gemtValg?.pensel)) this.pensel = gemtValg.pensel;
    const terraen = kanLigge(kort);
    const graes = (k: number, r: number) => kort.indenfor(k, r) && kort.hent(k, r) === 'graes';
    // Ingen spor gennem byernes huse eller på en landingsbane (ui/liv.ts), og ikke på samme bro eller i samme tunnel
    // som en vej.
    this.kanLigge = (k, r) => terraen(k, r) && !byPaa(this.byer, k, r) && !this.liv?.paaBane(k, r) && (graes(k, r) || !this.vej?.harSpor(k, r));
    this.maaStation = (k, r) => kort.indenfor(k, r) && sporslags(kort.hent(k, r)) === 'jord';
    this.kanSkifte = kanSkifte(kort);
    this.kanSkraa = kanSkraa(kort);
    this.iTunnel = (k, r) => kort.indenfor(k, r) && kort.hent(k, r) === 'bjerg';
    this.spor = Spor.laes(load(lager, this.noegle(), null), kort.stoerrelse, terraen, this.kanSkifte, this.kanSkraa) ?? new Spor(kort.stoerrelse);
    // Spor, der blev lagt, før byerne kom, fjernes, hvor husene står.
    for (const b of this.byer) for (const [k, r] of byTern(b)) this.spor.fjern(k, r);
    this.vejNoegle = storageKey(spiller, 'vej');
    const vejLigger = vejKanLigge(kort);
    this.vejKanLigge = (k, r) => vejLigger(k, r) && !this.liv?.paaBane(k, r) && (graes(k, r) || !this.spor.harSpor(k, r));
    this.vejGraes = vejPaaGraes(kort);
    this.vejLovlig = vejLovlig(kort);
    const vejOk = vejKanLigge(kort, []);
    const vejGraesOk = vejPaaGraes(kort, []);
    const vej = Spor.laes(load(lager, this.vejNoegle, null), kort.stoerrelse, vejOk, vejGraesOk, vejGraesOk);
    if (vej) rydVej(vej, kort);
    // Veje, der blev lagt, før byerne kom, fjernes, hvor husene står.
    for (const b of this.byer) for (const [k, r] of byTern(b)) vej?.fjern(k, r);
    // En vej, der ikke passer til sporet (gået i stykker), læses ikke.
    this.vej = vej && passer(this.spor, vej) ? vej : new Spor(kort.stoerrelse);
    this.passagerer = new Passagerer(this.byer);
    this.passagerer.laes(load(lager, this.stationNoegle, null), this.spor, this.maaStation);
    this.sporLag = new SporLag(scene, kort);
    this.vejLag = new VejLag(scene, (k, r) => (kort.indenfor(k, r) ? sporslags(kort.hent(k, r)) : null));
    this.broLag = new VejBroLag(scene);
    this.byLag = new ByLag(scene, this.byer);
    this.byLag.tegnStationer(this.spor, this.passagerer);
    this.togLag = new TogLag(scene);
    this.vand = (k, r) => kort.indenfor(k, r) && (kort.hent(k, r) === 'vand' || kort.hent(k, r) === 'vadested');
    this.faergeNoegle = storageKey(spiller, 'faerger');
    this.faerger = Faerger.laes(load(lager, this.faergeNoegle, null), this.spor, this.vand);
    this.faergeLag = new FaergeLag(scene);
    this.sporLag.faerge = (k, r) => this.faerger.erFaerge(k, r);
    this.faergeLag.tegnKajer(this.faerger.ruter);
    this.sporLag.tegn(this.spor);
    this.nyeVeje();

    this.rod = document.createElement('div');
    this.rod.className = 'hud';
    this.vaerktoejer = new Vaerktoejslinje(
      () => ({ vaerktoej: this.vaerktoej, maling: this.maling, pensel: this.pensel }),
      (v) => this.vaelg(v),
      (m) => this.vaelgMaling(m),
      (p) => this.vaelgPensel(p),
    );
    const bund = this.vaerktoejer.rod;
    this.hammer = knap('hammer', 'byg', () => this.byg());
    this.hammer.classList.add('hammer');
    this.hammer.hidden = true;
    this.katalog = new Katalog(lager, spiller);
    this.rod.append(bund, this.hammer, this.katalog.rod);
    forælder.append(this.rod);
    // Dyr på græs (anden også på vand), både på vand, og ingen af dem på spor, vej eller i byerne. En båd må sejle
    // under en højbro og gennem en vippebro, der er oppe.
    this.liv = new LivSpil(scene, this.rod, lager, spiller, (art, k, r) => {
      if (!kort.indenfor(k, r) || this.spor.harSpor(k, r) || byPaa(this.byer, k, r)) return false;
      const t = kort.hent(k, r);
      if (this.vej.harSpor(k, r) && !(erBaad(art) && this.broer.ved(k, r) && this.broer.kanSejle(k, r))) return false;
      const u = underlagPaa(t);
      return u !== null && underlag(art).includes(u);
    }, (k, r) => kort.indenfor(k, r) && kort.hent(k, r) === 'graes' && !this.spor.harSpor(k, r) && !this.vej.harSpor(k, r) && !byPaa(this.byer, k, r));

    scene.events.on('update', this.opdater);
    scene.game.events.on('tog-tryk', this.tryk);
    this.vaelg('spor', false);
  }

  /** Nøglen er sat, da spillet startede: skifter spilleren, startes et nyt Spil (main.ts). */
  private noegle(): string {
    return this.lagerNoegle;
  }

  /** Vælg et værktøj (eller intet). */
  vaelg(v: Vaerktoej | null, medLyd = true): void {
    this.vaerktoej = v;
    this.vaerktoejer.vis();
    if (medLyd) lydspiller.spil('tryk');
    this.liv.vis(v === 'liv');
    this.glemLinje();
    this.katalog.vis(v === 'tog');
    this.visZoner();
    this.scene.saetTegner(
      v === 'spor' || v === 'vej' ? this.sporTegner(v) : v === 'visk' ? this.viskTegner() : v === 'landskab' ? this.landskabTegner() : null,
    );
  }

  /** Vælg det, landskabets pensel maler (skov, sø, bjerg eller græs). */
  vaelgMaling(m: Maling): void {
    this.maling = m;
    lydspiller.spil(m === 'vand' ? 'plask' : 'tryk');
    this.gemValg();
    this.vaerktoejer.vis();
  }

  /** Vælg penslens størrelse (1 x 1, 2 x 2 eller 3 x 3 tern). */
  vaelgPensel(p: Pensel): void {
    this.pensel = p;
    lydspiller.spil('tryk');
    this.gemValg();
    this.vaerktoejer.vis();
  }

  private gemValg(): void {
    save(this.lager, this.valgNoegle, { maling: this.maling, pensel: this.pensel });
  }

  /** Må landskabet males på ternet? Ikke under spor, vej, byer og landingsbaner, eller hvor et dyr ikke kan stå. */
  private maaMale(k: number, r: number, ny: Terraen): boolean {
    if (this.spor.harSpor(k, r) || this.vej.harSpor(k, r) || byPaa(this.byer, k, r) || this.liv.paaBane(k, r)) return false;
    const u = underlagPaa(ny);
    return !this.liv.liv.vaesner.some((v) => Math.round(v.x) === k && Math.round(v.y) === r && !(u && underlag(v.art).includes(u)));
  }

  /** Mal landskabet under penslen med midten i (x, y) (ternenes tal). */
  private malVed(x: number, y: number): void {
    const tern = penselTern(x, y, this.pensel);
    const aendret = mal(this.scene.kort, tern, this.maling, (k, r, ny) => this.maaMale(k, r, ny));
    if (aendret.length === 0) return;
    this.maletTern += aendret.length;
    this.scene.tegnTerneneIgen(aendret);
    const nu = performance.now();
    if (nu - this.sidsteMaleLyd > 140) {
      this.sidsteMaleLyd = nu;
      lydspiller.spil(this.maling === 'vand' ? 'plask' : this.maling === 'graes' ? 'visk' : 'plop');
    }
  }

  /** Landskab-knappen: én finger maler, hvor den går. To fingre flytter kortet. */
  private landskabTegner(): Tegner {
    const slut = () => {
      this.sidst = null;
      if (this.maletTern === 0) return;
      this.maletTern = 0;
      save(this.lager, this.landskabNoegle, gemLandskab(this.scene.kort));
    };
    return {
      ned: (wx, wy) => {
        const p = this.tern(wx, wy);
        this.sidst = p;
        this.malVed(p.x, p.y);
      },
      flyt: (wx, wy) => {
        const p = this.tern(wx, wy);
        const fra = this.sidst ?? p;
        this.sidst = p;
        for (const [k, r] of ternPaaVejen(fra, p)) this.malVed(k, r);
      },
      op: () => slut(),
      // Et knib flytter kortet: det, der er malet, bliver.
      annuller: () => slut(),
      kantGlid: () => true,
    };
  }

  /** Felterne, hvor en station kan bygges, ses kun med station-knappen. */
  private visZoner(): void {
    this.byLag.tegnZoner(this.vaerktoej === 'station', (k, r) => !!this.passagerer.stationsBy(this.spor, k, r, this.maaStation));
  }

  /** Et punkt i verden (designets pixel) i ternenes tal. */
  private tern(wx: number, wy: number): { x: number; y: number } {
    const t = screenToTileF(wx, wy);
    return { x: t.col, y: t.row };
  }

  /** Stregen fra ternet a mod fingeren b i nettet `net`, så den passer til det andet net (overkørsler). */
  private stregI(net: Net, a: Tern, b: { x: number; y: number }): SporLinje {
    return net === 'spor'
      ? linjeMed(this.spor, this.vej, a, b, this.kanLigge, this.kanSkifte, this.kanSkraa)
      : linjeMed(this.vej, this.spor, a, b, this.vejKanLigge, this.vejGraes, this.vejGraes, this.vejLovlig);
  }

  /**
   * Spor- og vej-knappen: fingeren lægger en lige streg fra trykpunktet (core/sporLinje.ts). Slippes den, venter
   * stregen på hammeren. Rører fingeren kortet igen, eller vælges en anden knap, forsvinder den.
   */
  private sporTegner(net: Net): Tegner {
    const vis = () => {
      const l = this.linje;
      const ny = l && kanBygges(l) ? l.spor : null;
      const lys = l ? l.tern.slice(0, l.ok) : [];
      if (this.linjeNet === 'spor') {
        this.sporLag.tegn(ny ?? this.spor, lys);
        this.vejLag.tegn(this.vej, ny ?? this.spor);
      } else this.vejLag.tegn(ny ?? this.vej, this.spor, lys);
      this.sporLag.forslag(l?.tern ?? [], l?.ok ?? 0);
    };
    this.linjeNet = net;
    return {
      ned: (wx, wy) => {
        const p = this.tern(wx, wy);
        this.fingerNede = true;
        this.sagdeNej = false;
        this.linjeStart = [Math.round(p.x), Math.round(p.y)];
        // Den gamle streg bliver, til fingeren trækker en ny (bliver det et knib, venter den stadig på hammeren).
        this.ventende = this.linje;
      },
      flyt: (wx, wy) => {
        const a = this.linjeStart;
        if (!a) return;
        const forrige = this.linje;
        const foer = forrige === this.ventende ? null : forrige;
        const l = this.stregI(net, a, this.tern(wx, wy));
        this.linje = l.tern.length > 1 ? l : this.ventende;
        if (this.linje === this.ventende) {
          if (forrige !== this.ventende) vis();
          return;
        }
        if (foer?.tern.length === l.tern.length && foer.ok === l.ok && ens(foer.tern.at(-1)!, l.tern.at(-1)!)) return;
        if (l.ok < l.tern.length) this.nej();
        else if (l.tern.length > (foer?.tern.length ?? 1)) lydspiller.spil('klik');
        vis();
      },
      op: (wx, wy) => {
        this.fingerNede = false;
        this.linjeStart = null;
        if (this.linje === this.ventende) {
          // Et tryk uden træk: stregen, der ventede, forsvinder. Rammer trykket toget, fløjter det, rammer det et
          // køretøj, dytter det, ellers skifter et sporskifte vej.
          this.linje = null;
          if (!this.trykPaaToget(wx, wy) && !this.trykPaaBil(wx, wy) && !this.trykPaaSkifte(wx, wy)) this.trykPaaBro(wx, wy);
          vis();
        }
        this.ventende = null;
      },
      annuller: () => {
        // Et knib flytter kortet: stregen, der ventede, bliver.
        this.fingerNede = false;
        this.linjeStart = null;
        this.linje = this.ventende;
        this.ventende = null;
        vis();
      },
      kantGlid: () => true,
    };
  }

  /** Spøgelsessporet forsvinder uden at blive bygget. */
  private glemLinje(): void {
    this.fingerNede = false;
    this.linjeStart = null;
    const fandtes = !!this.linje;
    this.linje = null;
    this.ventende = null;
    this.hammer.hidden = true;
    if (fandtes) {
      this.sporLag.tegn(this.spor);
      this.vejLag.tegn(this.vej, this.spor);
      this.sporLag.forslag([], 0);
    }
  }

  /** Hammeren er trykket: byg stregen, der venter. */
  byg(): void {
    const l = this.linje;
    if (!l || this.fingerNede) return;
    if (!kanBygges(l)) {
      lydspiller.spil('forkert');
      this.hammer.classList.remove('ryst');
      void this.hammer.offsetWidth;
      this.hammer.classList.add('ryst');
      return;
    }
    this.linje = null;
    this.sporLag.forslag([], 0);
    this.hammer.hidden = true;
    if (this.linjeNet === 'vej') this.nyVej(l.spor);
    else this.nytSpor(l.spor);
    lydspiller.spil('plop');
  }

  /** Byg en lige streg fra ternet a mod b med det samme, som streg og hammer (til målinger og browsertests). */
  bygStreg(net: Net, a: Tern, b: Tern): boolean {
    const l = this.stregI(net, a, { x: b[0], y: b[1] });
    if (!kanBygges(l)) return false;
    if (net === 'vej') this.nyVej(l.spor);
    else this.nytSpor(l.spor);
    return true;
  }

  /** Stregen, der venter på hammeren (til browsertestene). */
  linjeNu(): { net: Net; tern: [number, number][]; ok: number } | null {
    const l = this.linje;
    return l ? { net: this.linjeNet, tern: l.tern.map(([k, r]) => [k, r]), ok: l.ok } : null;
  }

  /** Hvor hammeren står (CSS-pixel), og om stregen kan bygges. Ingen hammer, mens en finger er på kortet. */
  hammerNu(): { x: number; y: number; ok: boolean } | null {
    const l = this.linje;
    if (!l || this.fingerNede || this.scene.kortFingre > 0) return null;
    const [k, r] = l.tern[Math.max(0, Math.min(l.ok, l.tern.length) - 1)];
    const p = tileToScreen(k, r);
    // Over enden af stregen, så fingeren ikke dækker den.
    return { ...this.scene.tilSide(p.x, p.y - TILE_H * 2.2), ok: kanBygges(l) };
  }

  /** Flyt hammeren med kortet (hvert billede). Uden for skærmen er der ingen hammer. */
  private flytHammer(): void {
    const p = this.hammerNu();
    const b = this.rod.clientWidth;
    const h = this.rod.clientHeight;
    const synlig = !!p && p.x >= 0 && p.x <= b && p.y >= -40 && p.y <= h + 40;
    this.hammer.hidden = !synlig;
    if (!p || !synlig) return;
    // Fri af toppen og værktøjerne forneden.
    const x = Math.min(Math.max(p.x, 60), b - 60);
    const y = Math.min(Math.max(p.y, 110), h - 150);
    this.hammer.style.left = `${Math.round(x)}px`;
    this.hammer.style.top = `${Math.round(y)}px`;
    this.hammer.classList.toggle('off', !p.ok);
  }

  private viskTegner(): Tegner {
    // Der viskes på en kopi, så toget og bilerne kører videre på det gamle, til fingeren slipper. Både spor og vej
    // fjernes.
    const visk = (k: number, r: number) => {
      const a = !!this.visket?.fjern(k, r);
      const b = !!this.visketVej?.fjern(k, r);
      const c = this.liv.visk(k, r);
      if (a || b || c) {
        lydspiller.spil('visk');
        return true;
      }
      return false;
    };
    const vis = () => {
      this.sporLag.tegn(this.visket ?? this.spor);
      this.vejLag.tegn(this.visketVej ?? this.vej, this.visket ?? this.spor);
    };
    return {
      ned: (wx, wy) => {
        const p = this.tern(wx, wy);
        this.sidst = p;
        this.visket = this.spor.kopi();
        this.visketVej = this.vej.kopi();
        // Et tryk på toget eller et køretøj fløjter eller dytter og sletter ikke det under det.
        if (this.ramtVogn(wx, wy) === null && !this.bilVed(wx, wy) && visk(Math.round(p.x), Math.round(p.y))) vis();
      },
      flyt: (wx, wy) => {
        const p = this.tern(wx, wy);
        const fra = this.sidst ?? p;
        this.sidst = p;
        let aendret = false;
        for (const [k, r] of ternPaaVejen(fra, p)) aendret = visk(k, r) || aendret;
        if (aendret) vis();
      },
      op: (wx, wy) => {
        const nyt = this.visket;
        const nyVej = this.visketVej;
        this.visket = null;
        this.visketVej = null;
        this.sidst = null;
        const sporAendret = !!nyt && !nyt.lig(this.spor);
        const vejAendret = !!nyVej && !nyVej.lig(this.vej);
        if (!sporAendret && !vejAendret) {
          const ramt = this.ramtVogn(wx, wy);
          if (ramt) {
            this.flok.fjern(ramt.tog);
            this.passagerer.tomToget(ramt.tog);
            lydspiller.spil('puf');
          } else if (!this.trykPaaBil(wx, wy)) this.liv.tryk(wx, wy);
          return;
        }
        // En bro eller tunnel, der har mistet sin ene ende, forsvinder helt.
        if (vejAendret) {
          rydVej(nyVej!, this.scene.kort);
          this.nyVej(nyVej!, false);
        }
        if (sporAendret) this.nytSpor(nyt!);
      },
      annuller: () => {
        this.visket = null;
        this.visketVej = null;
        this.sidst = null;
        vis();
      },
      kantGlid: () => true,
    };
  }

  /** Et nyt spor er lagt: gem det, og løft toget af, hvis sporet under det er væk. */
  private nytSpor(nyt: Spor): void {
    const foer = this.spor;
    this.spor = nyt;
    let loeftet = false;
    for (const t of [...this.flok.tog]) {
      if (t.tilpas(nyt, foer)) continue;
      this.flok.fjern(t);
      this.passagerer.tomToget(t);
      loeftet = true;
    }
    if (loeftet) lydspiller.spil('puf');
    this.faerger.tilpas(this.spor, this.vand);
    this.faergeLag.tegnKajer(this.faerger.ruter);
    save(this.lager, this.faergeNoegle, this.faerger.gem());
    this.sporLag.tegn(this.spor);
    save(this.lager, this.noegle(), this.spor.gem());
    if (this.passagerer.tilpas(this.spor).length > 0) this.gemStationer();
    this.visZoner();
    this.nyeVeje();
  }

  private gemStationer(): void {
    this.byLag.tegnStationer(this.spor, this.passagerer);
    save(this.lager, this.stationNoegle, this.passagerer.gem());
  }

  /** Station-knappen: et tryk på et lige spor tæt ved en by bygger byens station (eller flytter den dertil). */
  bygStation(k: number, r: number): boolean {
    const st = this.passagerer.byg(this.spor, k, r, this.maaStation);
    if (!st) {
      lydspiller.spil('forkert');
      return false;
    }
    this.gemStationer();
    lydspiller.spil('plop');
    lydspiller.spil('station');
    return true;
  }

  /** Nye veje er lagt (eller fjernet): gem dem. */
  private nyVej(nyt: Spor, tegn = true): void {
    this.vej = nyt;
    save(this.lager, this.vejNoegle, this.vej.gem());
    if (tegn) this.nyeVeje();
  }

  /** Vejen eller sporet er ændret: tegn vejene, find overkørslerne, og lad trafikken passe til. */
  private nyeVeje(): void {
    this.vejLag.tegn(this.vej, this.spor);
    this.bomme.saet(overkoersler(this.spor, this.vej));
    this.broer.saet(this.vej, this.scene.kort);
    this.broLag.tegn(this.broer.liste);
    // Køretøjerne starter på jorden: ikke på en overkørsel, en bro eller i en tunnel.
    this.trafik.tilpas(this.vej, (k, r) => !erOverkoersel(this.spor, this.vej, k, r) && this.scene.kort.hent(k, r) === 'graes');
  }

  private nej(): void {
    if (this.sagdeNej) return;
    this.sagdeNej = true;
    lydspiller.spil('forkert');
  }

  /** Et tryk på kortet uden tegneværktøj (tog-knappen eller ingen knap valgt). */
  private trykPaaKortet(wx: number, wy: number): void {
    if (this.trykPaaToget(wx, wy)) return;
    if (this.trykPaaBil(wx, wy)) return;
    const t = this.tern(wx, wy);
    if (this.vaerktoej === 'station') return void this.bygStation(Math.round(t.x), Math.round(t.y));
    // Med liv-knappen sætter et tryk altid et dyr ud, også oven i et andet (flere dyr må stå på samme felt).
    if (this.vaerktoej === 'liv') return void this.liv.saet(wx, wy);
    if (this.liv.tryk(wx, wy)) return;
    if (this.trykPaaSkifte(wx, wy)) return;
    if (this.trykPaaBro(wx, wy)) return;
    if (this.vaerktoej !== 'tog') return;
    const { type, vogne } = this.katalog.valg;
    if (!this.nytTog(Math.round(t.x), Math.round(t.y), type, vogne)) return void lydspiller.spil('forkert');
    lydspiller.spil('saet');
  }

  /** Rammer trykket toget, fløjter det og stopper (eller kører igen). */
  private trykPaaToget(wx: number, wy: number): boolean {
    const ramt = this.ramtVogn(wx, wy);
    if (!ramt) return false;
    ramt.tog.tryk();
    lydspiller.spil('floejt');
    return true;
  }

  /** Det køretøj, et punkt i verden rammer (lidt over vejen, hvor det ses), eller null. */
  private bilVed(wx: number, wy: number) {
    const t = screenToTileF(wx, wy + 8);
    return this.trafik.ved(this.vej, t.col, t.row, RAM_BIL);
  }

  /** Rammer trykket et køretøj, dytter det. */
  private trykPaaBil(wx: number, wy: number): boolean {
    if (!this.bilVed(wx, wy)) return false;
    lydspiller.spil('dyt');
    return true;
  }

  /** Det sporskifte, et punkt i verden rammer (ternet selv eller håndtaget ved siden af), eller null. */
  skifteVed(wx: number, wy: number): [number, number] | null {
    const t = screenToTile(wx, wy);
    if (this.spor.erSkifte(t.col, t.row)) return [t.col, t.row];
    const maks = Math.max(24, RAM_HAANDTAG / this.scene.status().zoom);
    let bedst: [number, number] | null = null;
    let afstand = maks;
    for (let r = t.row - 2; r <= t.row + 2; r++) {
      for (let k = t.col - 2; k <= t.col + 2; k++) {
        const h = haandtag(this.spor, k, r);
        if (!h) continue;
        const s = tileToScreen(h.x, h.y);
        // Kuglen sidder et stykke over jorden.
        const d = Math.min(Math.hypot(s.x - wx, s.y - wy), Math.hypot(s.x - wx, s.y - 28 - wy));
        if (d < afstand) {
          afstand = d;
          bedst = [k, r];
        }
      }
    }
    return bedst;
  }

  /** Rammer trykket et sporskifte, skifter det vej med et klonk. */
  private trykPaaSkifte(wx: number, wy: number): boolean {
    const sk = this.skifteVed(wx, wy);
    if (!sk || !this.spor.skift(sk[0], sk[1])) return false;
    lydspiller.spil('klonk');
    this.sporLag.tegn(this.spor);
    save(this.lager, this.noegle(), this.spor.gem());
    return true;
  }

  /** Rammer trykket en lige bro (eller en færgerute), skifter den mellem bro og færge. */
  private trykPaaBro(wx: number, wy: number): boolean {
    const t = screenToTile(wx, wy);
    const ny = this.faerger.skift(this.spor, t.col, t.row, this.vand);
    if (!ny) return false;
    lydspiller.spil(ny === 'faerge' ? 'tut' : 'klonk');
    this.faergeLag.tegnKajer(this.faerger.ruter);
    this.sporLag.tegn(this.spor);
    save(this.lager, this.faergeNoegle, this.faerger.gem());
    return true;
  }

  /** Er vognen i en tunnel (og kan ikke ses)? */
  vognSkjult(x: number, y: number): boolean {
    return this.iTunnel(Math.round(x), Math.round(y));
  }

  /** Det tog og den vogn, et punkt i verden rammer, eller null. */
  private ramtVogn(wx: number, wy: number): { tog: Tog; i: number } | null {
    const zoom = this.scene.status().zoom;
    let afstand = Math.max(26, RAM_TOG / zoom);
    let bedst: { tog: Tog; i: number } | null = null;
    for (const tog of this.flok.tog) {
      tog.vogne(this.spor).forEach((v, i) => {
        const p = punkt(this.spor, v);
        const s = tileToScreen(p.x, p.y);
        const d = Math.hypot(s.x - wx, s.y - 10 - wy);
        if (d < afstand) {
          afstand = d;
          bedst = { tog, i };
        }
      });
    }
    return bedst;
  }

  /** Det nyeste tog (eller null). */
  get tog(): Tog | null {
    return this.flok.tog.at(-1) ?? null;
  }

  /** Sæt et tog fra kataloget på sporet med midten på ternet (k, r). False, hvis der intet spor er, eller der står et tog. */
  nytTog(k: number, r: number, type: TogType, vogne: number): boolean {
    const info = togInfo(type);
    const tog = Tog.paa(this.spor, k, r, 1 + vogne);
    if (!tog) return false;
    tog.type = info.type;
    tog.fart = info.fart;
    return this.flok.tilfoej(this.spor, tog, (g) => this.passagerer.tomToget(g));
  }

  /** Tiden går. */
  tik(dt: number): void {
    const d = Math.min(dt, 0.1);
    this.passagerer.tik(d);
    // Togene venter ved kajen, til færgen er der (core/faerge.ts).
    const alle = this.flok.tog;
    const togPaa = alle.map((t) => t.vogne(this.spor).map((v) => punkt(this.spor, v)));
    const svar = this.faerger.opdater(d, togPaa);
    const maa = new Map(alle.map((t, i) => [t, svar[i]] as const));
    this.flok.opdater(this.spor, d, (t, dt) => {
      if (maa.get(t) === false) return;
      // Godstog kører forbi stationerne.
      const station = togInfo(t.type).passagerer ? (k: number, r: number) => !!this.passagerer.stationPaa(k, r) : undefined;
      const ved = t.opdater(this.spor, dt, station);
      if (ved) this.vedStation(t, ved[0], ved[1]);
    });
    // Færgen er under vognene, der står på den.
    const vognPkt = togPaa.flat();
    this.faergeLag.tegn(this.faerger, d, (c) =>
      Math.min(vognDybde(c.x, c.y), ...vognPkt.filter((v) => Math.hypot(v.x - c.x, v.y - c.y) < 2).map((v) => vognDybde(v.x, v.y))),
    );
    this.togLag.tegn(this.spor, alle, this.iTunnel, d, (t) => this.passagerer.iTog(t).map((p) => this.byLag.farveTil(p.til)));
    this.byLag.opdater(this.spor, this.passagerer, d);
    // Bommene går ned, når toget nærmer sig en overkørsel, og klokken ringer, så længe de er nede.
    const vogne = this.flok.tog.flatMap((t) => t.vogne(this.spor).map((v) => punkt(this.spor, v)));
    this.bomme.opdater(d, vogne);
    if (d > 0 && this.bomme.liste.some((o) => o.tog)) lydspiller.spil('klokke');
    // Vippebroerne åbner, når en båd kommer, og bilerne venter (core/broer.ts).
    const baade = this.liv.liv.vaesner.filter((v) => erBaad(v.art));
    const biler = this.trafik.koeretoejer.map((b) => bilPunkt(this.vej, b.p));
    if (this.broer.opdater(d, baade, biler).length > 0) lydspiller.spil('klokke');
    this.broLag.opdater(this.broer.liste);
    this.trafik.opdater(this.vej, d, (k, r) => this.bomme.lukket(k, r) || this.broer.lukket(k, r));
    this.vejLag.tegnBomme(this.vej, this.bomme, d);
    this.vejLag.tegnTrafik(this.vej, this.trafik);
    this.liv.tik(
      d,
      vogne,
      (x, y) => {
        const k = Math.round(x);
        const r = Math.round(y);
        return this.scene.kort.indenfor(k, r) && this.scene.kort.hent(k, r) === 'vand';
      },
      (x, y) => this.broer.ved(Math.round(x), Math.round(y))?.type === 'hoej',
    );
    this.flytHammer();
  }

  /** Toget holder ved en station: klokken ringer, passagererne til byen står af og går glade ind, og nye stiger på. */
  private vedStation(tog: Tog, k: number, r: number): void {
    const o = this.passagerer.holdVed(k, r, tog);
    if (!o) return;
    lydspiller.spil('station');
    if (o.af.length > 0) {
      this.byLag.ankomst(this.spor, o.station, o.af);
      lydspiller.spil('frem');
    }
    if (o.paa.length > 0) lydspiller.spil('paa');
  }

  /** Passagerer, der lige er steget af og går ind i en by (til browsertestene). */
  get paaVej(): number {
    return this.byLag.paaVej;
  }

  /** Til browsertestene: sæt ét tog (det almindelige med to vogne) på et tern, i stedet for dem, der kører. */
  saetTog(k: number, r: number): boolean {
    for (const t of [...this.flok.tog]) this.flok.fjern(t);
    this.passagerer.tomToget();
    return this.nytTog(k, r, 'trae', 2);
  }

  luk(): void {
    this.scene.events.off('update', this.opdater);
    this.scene.game.events.off('tog-tryk', this.tryk);
    this.scene.saetTegner(null);
    this.sporLag.fjern();
    this.togLag.fjern();
    this.katalog.fjern();
    this.byLag.fjern();
    this.vejLag.fjern();
    this.broLag.fjern();
    this.faergeLag.fjern();
    this.liv.luk();
    this.rod.remove();
  }
}
