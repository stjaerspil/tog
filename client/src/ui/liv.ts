/**
 * Liv-knappen: et katalog med landbrugsdyr, dinosaurer og både, som barnet trækker ud på kortet (Martin 4/12).
 *
 * - Træk et billede fra kataloget ud på kortet, eller tryk på billedet og så på kortet. Dyr kan stå på græs (anden
 *   også på vand), både kun på vand. Flere dyr må stå på samme felt.
 * - Dyrene bliver på deres felt og går lidt rundt. En gang imellem siger de deres lyd, og kører et tog forbi, drejer
 *   de hovedet og ser efter det.
 * - Et tryk på et dyr får det til at hoppe og sige sin lyd. En båd tuder.
 * - Viskelæderet fjerner dem.
 * - Kataloget har også en landingsbane: tryk på græsset, så ligger den dér (mod øst eller syd, hvor der er plads), og
 *   to fly kommer af sig selv og skiftes til at starte, flyve en runde over kortet og lande (core/fly.ts).
 * De gemmes i localStorage pr. profil (nøglen "liv").
 *
 * Kun billeder og tryk. Ingen tekst, hover, højreklik eller tastatur.
 */
import { baneTern, laesBaner, MAKS_BANER, OMGANG, paaBane, placerBane, type Landingsbane } from '../core/fly';
import { BAADE, DINOER, erBaad, LANDBRUGSDYR, Liv, type Art, type KanGaa } from '../core/liv';
import { load, save, storageKey, type KeyValueStore } from '../core/profil';
import type { KortScene } from '../render/KortScene';
import { screenToTileF } from '../render/iso';
import { FlyLag } from '../render/FlyLag';
import { tileToScreen } from '../render/iso';
import { LivLag } from '../render/LivLag';
import { lydspiller } from './lydspiller';
import type { LydNavn } from './lyde';

/** Hvad hvert dyr siger. */
export const LYD: Record<Art, LydNavn> = {
  ko: 'muh',
  gris: 'oef',
  faar: 'baeh',
  hest: 'vrinsk',
  ged: 'maeh',
  hoene: 'kluk',
  and: 'rap',
  kanin: 'piv',
  hund: 'vov',
  trex: 'broel',
  triceratops: 'dino',
  langhals: 'dino',
  stegosaurus: 'dino',
  sejlbaad: 'tut',
  motorbaad: 'tut',
};

/** Hvor tæt på et dyr (i skærmpunkter) et tryk skal være for at ramme det. */
const RAM = 36;
/** Så langt skal fingeren flytte sig (punkter), før et tryk på kataloget bliver til et træk. */
const TRAEK = 12;

/** Det, der kan vælges i kataloget: et dyr, en båd eller en landingsbane. */
export type Valg = Art | 'landingsbane';

export class LivSpil {
  liv: Liv;
  /** Landingsbanerne. Flyene på dem er en ren funktion af tiden (core/fly.ts). */
  baner: Landingsbane[];
  /** Det, et tryk på kortet sætter ud. */
  valgt: Valg = 'ko';
  /** Tiden, flyene flyver efter. */
  tid = 0;
  private readonly lag: LivLag;
  private readonly flyLag: FlyLag;
  private readonly katalog: HTMLElement;
  private readonly knapper = new Map<Valg, HTMLButtonElement>();
  /** Billedet, der følger fingeren, mens et dyr trækkes fra kataloget. */
  private readonly spoegelse: HTMLImageElement;
  private readonly noegle: string;
  private readonly flyNoegle: string;
  /** Må dyret være på ternet? Ikke på en landingsbane. */
  private readonly kanGaa: KanGaa;

  /**
   * `kanGaa` siger, hvor dyr og både må være, og `fri`, hvor en landingsbane kan ligge (frit græs uden spor og vej).
   */
  constructor(
    private readonly scene: KortScene,
    private readonly rod: HTMLElement,
    private readonly lager: KeyValueStore,
    spiller: string | null,
    kanGaa: KanGaa,
    private readonly fri: (k: number, r: number) => boolean,
  ) {
    this.noegle = storageKey(spiller, 'liv');
    this.flyNoegle = storageKey(spiller, 'fly');
    this.baner = laesBaner(load(lager, this.flyNoegle, null), fri);
    this.kanGaa = (a, k, r) => !paaBane(this.baner, k, r) && kanGaa(a, k, r);
    this.liv = Liv.laes(load(lager, this.noegle, null), this.kanGaa);
    this.lag = new LivLag(scene);
    this.flyLag = new FlyLag(scene);
    this.flyLag.tegnBaner(this.baner);

    this.katalog = document.createElement('div');
    this.katalog.className = 'katalog';
    this.katalog.hidden = true;
    for (const gruppe of [LANDBRUGSDYR, DINOER, [...BAADE, 'landingsbane'] as const] as readonly (readonly Valg[])[]) {
      const g = document.createElement('div');
      g.className = 'gruppe';
      for (const art of gruppe) {
        const b = this.katalogKnap(art);
        this.knapper.set(art, b);
        g.append(b);
      }
      this.katalog.append(g);
    }
    this.spoegelse = document.createElement('img');
    this.spoegelse.className = 'spoegelse';
    this.spoegelse.alt = '';
    this.spoegelse.hidden = true;
    rod.append(this.katalog, this.spoegelse);
    this.vaelg('ko', false);
  }

  private ikon(art: Valg): string {
    // Dyrene er tegnet af tools/tegn-dyr.mjs (samme figurer som på kortet). Bådene og landingsbanen er stregtegninger.
    return art === 'landingsbane' || erBaad(art) ? `${import.meta.env.BASE_URL}ikoner/ico-${art}.svg` : `${import.meta.env.BASE_URL}dyr/ikon-${art}.webp`;
  }

  /** En knap i kataloget: et tryk vælger dyret, et træk tager det med ud på kortet. */
  private katalogKnap(art: Valg): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knap lille';
    b.dataset.art = art;
    b.setAttribute('aria-label', art);
    const i = document.createElement('img');
    i.src = this.ikon(art);
    i.alt = '';
    i.draggable = false;
    b.append(i);
    let start: { x: number; y: number; id: number } | null = null;
    let traekker = false;
    /** Blev det sidste tryk til et træk? Så er klikket bagefter ikke et valg. */
    let blevTrukket = false;
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      traekker = false;
      blevTrukket = false;
      b.setPointerCapture?.(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (!traekker && Math.hypot(e.clientX - start.x, e.clientY - start.y) < TRAEK) return;
      if (!traekker) {
        traekker = true;
        this.vaelg(art, false);
        this.spoegelse.src = this.ikon(art);
        this.spoegelse.hidden = false;
      }
      this.flytSpoegelse(e.clientX, e.clientY);
    });
    const slut = (e: PointerEvent, slip: boolean) => {
      if (!start || e.pointerId !== start.id) return;
      start = null;
      this.spoegelse.hidden = true;
      blevTrukket = traekker;
      traekker = false;
      if (blevTrukket && slip) this.slipPaa(e.clientX, e.clientY);
    };
    b.addEventListener('pointerup', (e) => slut(e, true));
    b.addEventListener('pointercancel', (e) => slut(e, false));
    // Et tryk uden træk vælger dyret (click virker med både finger og mus).
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (blevTrukket) return void (blevTrukket = false);
      this.vaelg(art);
    });
    return b;
  }

  private flytSpoegelse(cx: number, cy: number): void {
    const r = this.rod.getBoundingClientRect();
    // Billedet står over fingeren, så fingeren ikke dækker det. Dyret sættes, hvor billedets fod er.
    this.spoegelse.style.left = `${Math.round(cx - r.left)}px`;
    this.spoegelse.style.top = `${Math.round(cy - r.top)}px`;
  }

  /** Et dyr er trukket ud og sluppet på siden i (cx, cy) (CSS-pixel). Er det over kortet, sættes det dér. */
  private slipPaa(cx: number, cy: number): void {
    const canvas = this.scene.game.canvas;
    const r = canvas.getBoundingClientRect();
    const over = document.elementFromPoint(cx, cy);
    if (over && this.katalog.contains(over)) return;
    if (cx < r.left || cy < r.top || cx > r.right || cy > r.bottom) return;
    // Dyret sættes, hvor billedets fod er: lidt over fingeren.
    const fy = cy - 30;
    const w = this.scene.kamera.tilVerden(((cx - r.left) * canvas.width) / r.width, ((fy - r.top) * canvas.height) / r.height);
    this.saet(w.x, w.y);
  }

  /** Vælg et dyr (eller en båd, eller landingsbanen) i kataloget. */
  vaelg(art: Valg, medLyd = true): void {
    this.valgt = art;
    // Hent dyrets billeder nu, så det står der med det samme, når det sættes ud.
    if (art !== 'landingsbane') this.lag.hent(art);
    for (const [a, b] of this.knapper) b.classList.toggle('on', a === art);
    if (medLyd) lydspiller.spil(art === 'landingsbane' ? 'brum' : LYD[art]);
  }

  /** Hvor mange dyr der vises med deres billede på kortet lige nu (til tests). */
  get billeder(): number {
    return this.lag.antalBilleder;
  }

  /** Vis eller skjul kataloget (liv-knappen er valgt eller ej). */
  vis(aaben: boolean): void {
    this.katalog.hidden = !aaben;
    this.spoegelse.hidden = true;
  }

  /** Sæt det valgte dyr på kortet i punktet (wx, wy) i verden. */
  saet(wx: number, wy: number): boolean {
    const t = screenToTileF(wx, wy);
    if (this.valgt === 'landingsbane') return this.saetBane(Math.round(t.col), Math.round(t.row));
    const v = this.liv.saet(this.valgt, Math.round(t.col), Math.round(t.row), this.kanGaa);
    if (!v) {
      lydspiller.spil('forkert');
      return false;
    }
    v.hop = 0.6;
    lydspiller.spil(erBaad(v.art) ? 'plask' : 'hop');
    this.gem();
    return true;
  }

  /** Læg en landingsbane ved ternet (k, r). Dyr på dens tern flytter væk (de fjernes). */
  private saetBane(k: number, r: number): boolean {
    const fri = (a: number, b: number) => this.fri(a, b) && !paaBane(this.baner, a, b);
    const b = this.baner.length < MAKS_BANER ? placerBane(k, r, this.scene.kort.stoerrelse, fri) : null;
    if (!b) {
      lydspiller.spil('forkert');
      return false;
    }
    for (const [a, c] of baneTern(b)) this.liv.fjern(a, c);
    this.baner.push(b);
    this.flyLag.tegnBaner(this.baner);
    lydspiller.spil('plop');
    this.gem();
    return true;
  }

  /** Ligger ternet under en landingsbane (så kan der ikke lægges spor eller vej)? */
  paaBane(k: number, r: number): boolean {
    return paaBane(this.baner, k, r);
  }

  /** Flyene lige nu. */
  fly() {
    return FlyLag.alleFly(this.baner, this.tid, OMGANG);
  }

  /** Rammer et tryk (i verden) et fly, brummer det. */
  private trykPaaFly(wx: number, wy: number): boolean {
    const maks = Math.max(24, RAM / this.scene.status().zoom);
    const ramt = this.fly().some((p) => {
      const s = tileToScreen(p.x, p.y);
      return Math.hypot(s.x - wx, s.y - p.z - 12 - wy) < maks;
    });
    if (ramt) lydspiller.spil('brum');
    return ramt;
  }

  /** Rammer et tryk (i verden) et dyr eller en båd, hopper det og siger sin lyd. Et fly brummer. */
  tryk(wx: number, wy: number): boolean {
    if (this.trykPaaFly(wx, wy)) return true;
    const v = this.lag.ramt(this.liv, wx, wy, Math.max(20, RAM / this.scene.status().zoom));
    if (!v) return false;
    this.liv.tryk(v.id);
    lydspiller.spil(LYD[v.art]);
    return true;
  }

  /** Viskelæderet: fjern dem på ternet. */
  visk(k: number, r: number): boolean {
    const baner = this.baner.filter((b) => !paaBane([b], k, r));
    const bane = baner.length < this.baner.length;
    if (bane) {
      this.baner = baner;
      this.flyLag.tegnBaner(this.baner);
    }
    if (this.liv.fjern(k, r) === 0 && !bane) return false;
    this.gem();
    return true;
  }

  /** Tiden går. `tog` er hvor togenes vogne er (dyrene ser efter dem). */
  tik(dt: number, tog: readonly { x: number; y: number }[], iVand: (x: number, y: number) => boolean, underBro?: (x: number, y: number) => boolean): void {
    for (const v of this.liv.opdater(dt, this.kanGaa, tog)) lydspiller.spil(LYD[v.art]);
    this.lag.tegn(this.liv, dt, iVand, underBro);
    this.tid += dt;
    this.flyLag.tegnFly(this.fly(), dt);
  }

  private gem(): void {
    save(this.lager, this.noegle, this.liv.gem());
    save(this.lager, this.flyNoegle, this.baner);
  }

  luk(): void {
    this.lag.fjern();
    this.flyLag.fjern();
    this.katalog.remove();
    this.spoegelse.remove();
  }
}
