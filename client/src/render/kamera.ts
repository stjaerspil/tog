// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Kameraet over kortet og fingrenes bevægelser, uden Phaser og uden DOM, så det kan testes uden browser.
 * Alle skærmtal er i lærredets pixel. Visningen (KortScene) giver kameraets tal videre til Phaser.
 */
import { screenToTileF, tileToScreen } from './iso';

export interface Punkt {
  x: number;
  y: number;
}

export interface KameraValg {
  /** Kortets størrelse i tern (n x n). */
  kortStoerrelse: number;
  minZoom: number;
  maxZoom: number;
  zoom?: number;
}

/** Hvor hurtigt et glid efter et sving med fingeren går i stå (pr. sekund). */
const FRIKTION = 4.5;
/** Under denne fart (skærmpixel pr. sekund) står kortet stille. */
const STOP_FART = 12;
/** Højeste fart for et glid (lærredspixel pr. sekund). */
const MAX_FART = 6000;

export class Kamera {
  /** Det punkt i verden, der er midt på skærmen. */
  x = 0;
  y = 0;
  zoom: number;
  bredde = 1;
  hoejde = 1;
  minZoom: number;
  maxZoom: number;
  readonly kortStoerrelse: number;
  /** Glid efter et sving, i verdenspixel pr. sekund. */
  private vx = 0;
  private vy = 0;

  constructor(v: KameraValg) {
    if (!(v.minZoom > 0 && v.maxZoom >= v.minZoom)) throw new Error('Ugyldige zoomgrænser');
    this.kortStoerrelse = v.kortStoerrelse;
    this.minZoom = v.minZoom;
    this.maxZoom = v.maxZoom;
    this.zoom = this.klemZoom(v.zoom ?? 1);
    const midt = (v.kortStoerrelse - 1) / 2;
    const m = tileToScreen(midt, midt);
    this.x = m.x;
    this.y = m.y;
  }

  /** Nye zoomgrænser (fx når skærmen skifter størrelse). Zoom holdes inden for dem. */
  graenser(minZoom: number, maxZoom: number): void {
    if (!(minZoom > 0 && maxZoom >= minZoom)) throw new Error('Ugyldige zoomgrænser');
    this.minZoom = minZoom;
    this.maxZoom = maxZoom;
    this.zoom = this.klemZoom(this.zoom);
    this.begraens();
  }

  /** Skærmens (lærredets) størrelse. */
  visning(bredde: number, hoejde: number): void {
    this.bredde = Math.max(1, bredde);
    this.hoejde = Math.max(1, hoejde);
  }

  tilVerden(sx: number, sy: number): Punkt {
    return { x: this.x + (sx - this.bredde / 2) / this.zoom, y: this.y + (sy - this.hoejde / 2) / this.zoom };
  }

  tilSkaerm(wx: number, wy: number): Punkt {
    return { x: (wx - this.x) * this.zoom + this.bredde / 2, y: (wy - this.y) * this.zoom + this.hoejde / 2 };
  }

  /** Det udsnit af verden, der kan ses lige nu. */
  udsnit(): { venstre: number; top: number; hoejre: number; bund: number } {
    const a = this.tilVerden(0, 0);
    const b = this.tilVerden(this.bredde, this.hoejde);
    return { venstre: a.x, top: a.y, hoejre: b.x, bund: b.y };
  }

  centrer(wx: number, wy: number): void {
    this.x = wx;
    this.y = wy;
    this.begraens();
  }

  /** Træk med én finger: kortet følger fingeren. */
  flyt(dsx: number, dsy: number): void {
    this.x -= dsx / this.zoom;
    this.y -= dsy / this.zoom;
    this.begraens();
  }

  /** Zoom, så det punkt i verden, der er under (sx, sy), bliver liggende under (sx, sy). */
  zoomOmkring(sx: number, sy: number, faktor: number): void {
    this.knib({ x: sx, y: sy }, { x: sx, y: sy }, faktor);
  }

  /**
   * Knib med to fingre: midtpunktet mellem fingrene flytter sig fra m0 til m1, og afstanden ændres med `faktor`.
   * Det punkt i verden, der var under m0, ender under m1. Så kan man flytte og zoome i samme bevægelse.
   */
  knib(m0: Punkt, m1: Punkt, faktor: number): void {
    const w = this.tilVerden(m0.x, m0.y);
    this.zoom = this.klemZoom(this.zoom * faktor);
    this.x = w.x - (m1.x - this.bredde / 2) / this.zoom;
    this.y = w.y - (m1.y - this.hoejde / 2) / this.zoom;
    this.begraens();
  }

  /** Slip efter et sving: kortet glider videre og går langsomt i stå. Farten er i skærmpixel pr. sekund. */
  glid(vsx: number, vsy: number): void {
    this.vx = -vsx / this.zoom;
    this.vy = -vsy / this.zoom;
  }

  stop(): void {
    this.vx = 0;
    this.vy = 0;
  }

  get glider(): boolean {
    return this.vx !== 0 || this.vy !== 0;
  }

  /** Kør glidet et stykke tid frem (sekunder). Giver true, hvis kortet flyttede sig. */
  opdater(dt: number): boolean {
    if (!this.glider) return false;
    const t = Math.min(Math.max(dt, 0), 0.1);
    this.x += this.vx * t;
    this.y += this.vy * t;
    const d = Math.exp(-FRIKTION * t);
    this.vx *= d;
    this.vy *= d;
    if (Math.hypot(this.vx, this.vy) * this.zoom < STOP_FART) this.stop();
    if (this.begraens()) this.stop();
    return true;
  }

  private klemZoom(z: number): number {
    return Math.min(this.maxZoom, Math.max(this.minZoom, z));
  }

  /** Skærmens midte må ikke forlade kortet. Giver true, hvis kameraet blev holdt tilbage. */
  private begraens(): boolean {
    const n = this.kortStoerrelse;
    const t = screenToTileF(this.x, this.y);
    const kol = Math.min(n - 0.5, Math.max(-0.5, t.col));
    const raek = Math.min(n - 0.5, Math.max(-0.5, t.row));
    if (kol === t.col && raek === t.row) return false;
    const p = tileToScreen(kol, raek);
    this.x = p.x;
    this.y = p.y;
    return true;
  }
}

/** Hvad en bevægelse endte med, når den sidste finger slipper. */
export type Slut = { tryk: Punkt } | null;

interface Finger {
  x: number;
  y: number;
}

/**
 * Oversætter fingre (og musen) til kamerabevægelser:
 * - én finger, der flytter sig mere end `slaek` pixel, trækker kortet,
 * - to fingre kniber (zoomer) og flytter på samme tid,
 * - én finger, der slipper uden at have flyttet sig, er et tryk,
 * - musehjulet zoomer omkring musen.
 */
export class Gester {
  private readonly fingre = new Map<number, Finger>();
  private start: (Finger & { t: number }) | null = null;
  private flyttet = false;
  private flere = false;
  /** Fingeren stoppede et glid: når den slipper, er det ikke et tryk. */
  private stoppedeGlid = false;
  private fart: Punkt = { x: 0, y: 0 };
  private sidst = 0;

  constructor(
    private readonly kamera: Kamera,
    /** Hvor langt en finger må flytte sig og stadig være et tryk (lærredspixel). */
    private readonly slaek = 10,
  ) {}

  get antalFingre(): number {
    return this.fingre.size;
  }

  ned(id: number, x: number, y: number, t: number): void {
    const gled = this.kamera.glider;
    this.kamera.stop();
    this.fingre.set(id, { x, y });
    if (this.fingre.size === 1) {
      this.start = { x, y, t };
      this.flyttet = false;
      this.flere = false;
      this.stoppedeGlid = gled;
      this.fart = { x: 0, y: 0 };
      this.sidst = t;
    } else {
      this.flere = true;
    }
  }

  flyt(id: number, x: number, y: number, t: number): void {
    const f = this.fingre.get(id);
    if (!f) return;
    const fx = f.x;
    const fy = f.y;
    // Positionen gemmes altid, også for en finger, der ikke styrer noget lige nu, så intet hopper senere.
    f.x = x;
    f.y = y;
    if (this.fingre.size === 1) {
      let dx = x - fx;
      let dy = y - fy;
      if (!this.flyttet) {
        if (!this.start || Math.hypot(x - this.start.x, y - this.start.y) <= this.slaek) return;
        // Kortet hopper ikke: det følger fingeren fra der, hvor den blev sat.
        this.flyttet = true;
        dx = x - this.start.x;
        dy = y - this.start.y;
      }
      this.kamera.flyt(dx, dy);
      // Mindst 8 ms mellem to målinger, og et loft over farten, så to hændelser tæt på hinanden ikke skyder kortet af sted.
      const dt = Math.max(8, t - this.sidst) / 1000;
      const vx = this.fart.x * 0.3 + (dx / dt) * 0.7;
      const vy = this.fart.y * 0.3 + (dy / dt) * 0.7;
      const v = Math.hypot(vx, vy);
      const k = v > MAX_FART ? MAX_FART / v : 1;
      this.fart = { x: vx * k, y: vy * k };
      this.sidst = t;
      return;
    }
    // To fingre (en tredje ignoreres): knib omkring midtpunktet.
    const [a, b] = [...this.fingre.values()];
    if (f !== a && f !== b) return;
    const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d1 = Math.hypot(a.x - b.x, a.y - b.y);
    f.x = fx;
    f.y = fy;
    const m0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d0 = Math.hypot(a.x - b.x, a.y - b.y);
    f.x = x;
    f.y = y;
    this.kamera.knib(m0, m1, d0 > 0 && d1 > 0 ? d1 / d0 : 1);
    this.flyttet = true;
  }

  op(id: number, x: number, y: number, t: number): Slut {
    if (!this.fingre.has(id)) return null;
    this.fingre.delete(id);
    if (this.fingre.size > 0) {
      // Fra knib til træk: den finger, der er tilbage, trækker videre uden at hoppe.
      this.fart = { x: 0, y: 0 };
      this.sidst = t;
      return null;
    }
    const start = this.start;
    this.start = null;
    // Også et langt tryk er et tryk: børn holder tit fingeren nede et øjeblik.
    if (!this.flyttet && !this.flere && !this.stoppedeGlid && start) return { tryk: { x, y } };
    if (this.flyttet && !this.flere && t - this.sidst < 80) this.kamera.glid(this.fart.x, this.fart.y);
    return null;
  }

  /** Fingeren forsvandt (fx en systemgestus eller en håndflade, iPad afviste). Intet tryk og intet glid. */
  annuller(id: number): void {
    if (!this.fingre.delete(id)) return;
    this.flere = true;
    if (this.fingre.size === 0) {
      this.start = null;
      this.flyttet = false;
    }
  }

  /** Musehjul eller touchpad: negativ deltaY zoomer ind. */
  hjul(x: number, y: number, deltaY: number): void {
    this.kamera.stop();
    const d = Math.max(-200, Math.min(200, deltaY));
    this.kamera.zoomOmkring(x, y, Math.exp(-d * 0.0015));
  }
}
