/**
 * Spillet: tegn spor med fingeren, visk ud, og sæt ét tog på sporet.
 *
 * - Spor-knappen: én finger tegner spor, hvor den går. To fingre flytter og zoomer kortet, også mens der tegnes.
 * - Viskelæderet: én finger fjerner spor, hvor den går.
 * - Tog-knappen: et tryk på sporet sætter toget dér (der er ét tog). Én finger flytter kortet.
 * - Et tryk på toget får det til at fløjte og stoppe, og et tryk mere får det til at køre igen.
 * - Trykkes den valgte knap igen, er ingen valgt, og én finger flytter kortet.
 * - Sporskifter, krydsninger, broer og tunneler tegnes med sporet (core/spor.ts og core/sporTerraen.ts). Et tryk på
 *   et sporskifte eller dets håndtag skifter vej med et klonk (med spor-knappen, tog-knappen eller ingen knap valgt).
 * Sporet gemmes i localStorage pr. profil og ligger der igen, når siden genindlæses.
 *
 * Kun knapper og tryk (click virker med både finger og mus). Ingen tekst, hover, højreklik eller tastatur.
 */
import { load, save, storageKey, type KeyValueStore } from '../core/profil';
import { Spor, SporTraek, ternPaaVejen, type Skridt } from '../core/spor';
import { kanLigge, kanSkifte } from '../core/sporTerraen';
import { punkt, Tog } from '../core/tog';
import type { KortScene, Tegner } from '../render/KortScene';
import { screenToTile, screenToTileF, tileToScreen } from '../render/iso';
import { haandtag, SporLag, TogLag } from '../render/SporLag';
import { lydspiller } from './lydspiller';

export type Vaerktoej = 'spor' | 'visk' | 'tog';

/** Hvor tæt på toget (i skærmpunkter) et tryk skal være for at ramme det. */
const RAM_TOG = 44;
/** Hvor tæt på et sporskiftes håndtag (i skærmpunkter) et tryk skal være (mindst 64 punkter bredt i alt). */
const RAM_HAANDTAG = 40;

function knap(navn: string, ikon: string, tryk: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'knap';
  b.dataset.knap = navn;
  // aria-label er til skærmlæsere og tests, ikke til børnene.
  b.setAttribute('aria-label', navn);
  const i = document.createElement('img');
  // Relativt til mappen, spillet ligger i (/spil/tog/ på portalens domæne).
  i.src = `${import.meta.env.BASE_URL}ikoner/ico-${ikon}.svg`;
  i.alt = '';
  i.draggable = false;
  b.append(i);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    tryk();
  });
  return b;
}

export class Spil {
  spor: Spor;
  tog: Tog | null = null;
  vaerktoej: Vaerktoej | null = 'spor';
  private traek: SporTraek | null = null;
  /** Sporet, mens viskelæderet er i gang (et knib fortryder det). */
  private visket: Spor | null = null;
  /** Hvor fingeren var sidst, i ternenes tal. */
  private sidst: { x: number; y: number } | null = null;
  /** Fingeren er gået ud over noget, der ikke kan have spor: der siges kun nej én gang pr. træk. */
  private sagdeNej = false;
  private readonly sporLag: SporLag;
  private readonly togLag: TogLag;
  private readonly rod: HTMLElement;
  private readonly knapper = new Map<Vaerktoej, HTMLButtonElement>();
  private readonly kanLigge: (k: number, r: number) => boolean;
  private readonly kanSkifte: (k: number, r: number) => boolean;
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
    const kort = scene.kort;
    this.kanLigge = kanLigge(kort);
    this.kanSkifte = kanSkifte(kort);
    this.iTunnel = (k, r) => kort.indenfor(k, r) && kort.hent(k, r) === 'bjerg';
    this.spor = Spor.laes(load(lager, this.noegle(), null), kort.stoerrelse, this.kanLigge, this.kanSkifte) ?? new Spor(kort.stoerrelse);
    this.sporLag = new SporLag(scene, kort);
    this.togLag = new TogLag(scene);
    this.sporLag.tegn(this.spor);

    this.rod = document.createElement('div');
    this.rod.className = 'hud';
    const bund = document.createElement('div');
    bund.className = 'vaerktoej';
    for (const [navn, ikon] of [['spor', 'spor'], ['visk', 'viskelaeder'], ['tog', 'tog']] as const) {
      const b = knap(navn, ikon, () => this.vaelg(this.vaerktoej === navn ? null : navn));
      this.knapper.set(navn, b);
      bund.append(b);
    }
    this.rod.append(bund);
    forælder.append(this.rod);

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
    for (const [navn, b] of this.knapper) b.classList.toggle('on', navn === v);
    if (medLyd) lydspiller.spil('tryk');
    this.scene.saetTegner(v === 'spor' ? this.sporTegner() : v === 'visk' ? this.viskTegner() : null);
  }

  /** Et punkt i verden (designets pixel) i ternenes tal. */
  private tern(wx: number, wy: number): { x: number; y: number } {
    const t = screenToTileF(wx, wy);
    return { x: t.col, y: t.row };
  }

  private sporTegner(): Tegner {
    return {
      ned: (wx, wy) => {
        const p = this.tern(wx, wy);
        this.sidst = p;
        this.sagdeNej = false;
        this.traek = new SporTraek(this.spor, this.kanLigge, this.kanSkifte);
        if (!this.traek.start(Math.round(p.x), Math.round(p.y))) {
          this.traek = null;
          this.nej();
        }
      },
      flyt: (wx, wy) => {
        const p = this.tern(wx, wy);
        const fra = this.sidst ?? p;
        this.sidst = p;
        let vej = ternPaaVejen(fra, p);
        if (!this.traek) {
          // Startede fingeren på vand eller skov, begynder sporet, når den kommer ind på græsset.
          const i = vej.findIndex(([k, r]) => this.kanLigge(k, r));
          if (i < 0) return;
          this.traek = new SporTraek(this.spor, this.kanLigge, this.kanSkifte);
          this.traek.start(vej[i][0], vej[i][1]);
          vej = vej.slice(i + 1);
        }
        let aendret = false;
        for (const [k, r] of vej) {
          const s: Skridt = this.traek.til(k, r);
          if (s === 'nej') {
            this.nej();
            break;
          }
          if (s === 'spor') lydspiller.spil('klik');
          if (s === 'rundt') lydspiller.spil('rundt');
          if (s !== 'intet') aendret = true;
        }
        if (aendret) this.sporLag.tegn(this.traek.spor);
      },
      op: (wx, wy) => {
        const t = this.traek;
        this.traek = null;
        this.sidst = null;
        if (!t || t.sti.length < 2) {
          // Et tryk uden træk: rammer det toget, fløjter det. Ellers skifter et sporskifte vej.
          if (!this.trykPaaToget(wx, wy)) this.trykPaaSkifte(wx, wy);
          this.sporLag.tegn(this.spor);
          return;
        }
        this.nytSpor(t.slut());
        lydspiller.spil('plop');
      },
      annuller: () => {
        this.traek = null;
        this.sidst = null;
        this.sporLag.tegn(this.spor);
      },
      kantGlid: () => true,
    };
  }

  private viskTegner(): Tegner {
    // Der viskes på en kopi, så toget kører videre på det gamle spor, til fingeren slipper.
    const visk = (k: number, r: number) => {
      if (this.visket?.fjern(k, r)) {
        lydspiller.spil('visk');
        return true;
      }
      return false;
    };
    return {
      ned: (wx, wy) => {
        const p = this.tern(wx, wy);
        this.sidst = p;
        this.visket = this.spor.kopi();
        // Et tryk på toget fløjter, og sletter ikke sporet under det.
        if (this.ramtVogn(wx, wy) === null && visk(Math.round(p.x), Math.round(p.y))) this.sporLag.tegn(this.visket);
      },
      flyt: (wx, wy) => {
        const p = this.tern(wx, wy);
        const fra = this.sidst ?? p;
        this.sidst = p;
        let aendret = false;
        for (const [k, r] of ternPaaVejen(fra, p)) aendret = visk(k, r) || aendret;
        if (aendret && this.visket) this.sporLag.tegn(this.visket);
      },
      op: (wx, wy) => {
        const nyt = this.visket;
        this.visket = null;
        this.sidst = null;
        if (!nyt || nyt.lig(this.spor)) {
          this.trykPaaToget(wx, wy);
          return;
        }
        this.nytSpor(nyt);
      },
      annuller: () => {
        this.visket = null;
        this.sidst = null;
        this.sporLag.tegn(this.spor);
      },
      kantGlid: () => true,
    };
  }

  /** Et nyt spor er lagt: gem det, og løft toget af, hvis sporet under det er væk. */
  private nytSpor(nyt: Spor): void {
    const foer = this.spor;
    this.spor = nyt;
    if (this.tog && !this.tog.tilpas(nyt, foer)) {
      this.tog = null;
      lydspiller.spil('puf');
    }
    this.sporLag.tegn(this.spor);
    save(this.lager, this.noegle(), this.spor.gem());
  }

  private nej(): void {
    if (this.sagdeNej) return;
    this.sagdeNej = true;
    lydspiller.spil('forkert');
  }

  /** Et tryk på kortet uden tegneværktøj (tog-knappen eller ingen knap valgt). */
  private trykPaaKortet(wx: number, wy: number): void {
    if (this.trykPaaToget(wx, wy)) return;
    if (this.trykPaaSkifte(wx, wy)) return;
    if (this.vaerktoej !== 'tog') return;
    const t = this.tern(wx, wy);
    const tog = Tog.paa(this.spor, Math.round(t.x), Math.round(t.y));
    if (!tog) return void lydspiller.spil('forkert');
    this.tog = tog;
    lydspiller.spil('saet');
  }

  /** Rammer trykket toget, fløjter det og stopper (eller kører igen). */
  private trykPaaToget(wx: number, wy: number): boolean {
    if (!this.tog || this.ramtVogn(wx, wy) === null) return false;
    this.tog.tryk();
    lydspiller.spil('floejt');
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

  /** Er vognen i en tunnel (og kan ikke ses)? */
  vognSkjult(x: number, y: number): boolean {
    return this.iTunnel(Math.round(x), Math.round(y));
  }

  /** Den vogn, et punkt i verden rammer, eller null. */
  private ramtVogn(wx: number, wy: number): number | null {
    if (!this.tog) return null;
    const zoom = this.scene.status().zoom;
    const maks = Math.max(26, RAM_TOG / zoom);
    let bedst: number | null = null;
    let afstand = maks;
    this.tog.vogne(this.spor).forEach((v, i) => {
      const p = punkt(this.spor, v);
      const s = tileToScreen(p.x, p.y);
      const d = Math.hypot(s.x - wx, s.y - 10 - wy);
      if (d < afstand) {
        afstand = d;
        bedst = i;
      }
    });
    return bedst;
  }

  /** Tiden går. */
  tik(dt: number): void {
    this.tog?.opdater(this.spor, Math.min(dt, 0.1));
    this.togLag.tegn(this.spor, this.tog, this.iTunnel);
  }

  /** Til browsertestene: sæt toget på et tern. */
  saetTog(k: number, r: number): boolean {
    this.tog = Tog.paa(this.spor, k, r);
    return !!this.tog;
  }

  luk(): void {
    this.scene.events.off('update', this.opdater);
    this.scene.game.events.off('tog-tryk', this.tryk);
    this.scene.saetTegner(null);
    this.sporLag.fjern();
    this.togLag.fjern();
    this.rod.remove();
  }
}
