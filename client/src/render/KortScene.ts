// Kopieret fra age-of-stjaer @ 5732eca
import Phaser from 'phaser';
import { lavTogkort, tilfaeldig, type Kort, type Terraen } from '../core/kort';
import { bjergHoejde, vandDybde } from '../core/landskab';
import { FJELD_UDGAVER } from './landskabTegning';
import { mapCorners, screenToTile, tileToScreen, TILE_H, TILE_W } from './iso';
import { Gester, Kamera } from './kamera';
import { frigivLaerred, RAMMER, SKALA, tegnBilledark, type Ramme } from './tegninger';
import { pyntDybde } from './dybde';
import { frigivBilleder, type Billede } from './billedark';

/** Kortet deles i bidder på 16 x 16 tern. Kun de bidder, der kan ses, tegnes. */
const BID = 16;
/** Zoom i skærmpunkter: ved 1 er et tern 64 x 32 punkter, som i designet. */
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2;
export const START_ZOOM = 1;
/** Hvor langt en finger må flytte sig (skærmpunkter) og stadig tælle som et tryk. */
const SLAEK = 10;
/** Det højeste, en tegning rager op over sit tern (træer og bjerge). */
const OVERHOEJDE = 110;

interface Bid {
  jord: Phaser.GameObjects.Blitter;
  /** Flad pynt på jorden (kyst, bølger, blomster), som figurerne altid går hen over. */
  pynt: Phaser.GameObjects.Blitter;
  /**
   * Høj pynt (træer, bjerge, guld), ét lag pr. skrå række af tern (kol + raek), så figurer og bygninger
   * kan stå både foran og bagved. Lagene laves først, når der er noget at tegne.
   */
  hoej: Map<number, Phaser.GameObjects.Blitter>;
  /** Bidden dækker tern k0..k1 og r0..r1. */
  k0: number;
  r0: number;
  k1: number;
  r1: number;
  venstre: number;
  top: number;
  hoejre: number;
  bund: number;
}

/**
 * Byggemodus: én finger tegner (flytter skyggen eller trækker en mur), to fingre flytter og zoomer kortet.
 * Punkterne er i verden, i designets pixel.
 */
export interface Tegner {
  ned(wx: number, wy: number): void;
  flyt(wx: number, wy: number): void;
  op(wx: number, wy: number): void;
  /** Fingeren blev til et knib (en finger mere), eller iPad tog den: intet bygges. */
  annuller(): void;
  /** Glider kortet med, når fingeren tegner tæt på kanten? Kun for mure, der trækkes, ikke når et hus sættes. */
  kantGlid?(): boolean;
}

/** Når fingeren tegner tæt på skærmens kant, glider kortet med (andel af skærmen, og fart i skærmpixel pr. sekund). */
const KANT = 0.08;
const KANT_FART = 600;

/** Det, scenen fortæller omverdenen (main.ts og browsertestene). */
export interface KortStatus {
  x: number;
  y: number;
  zoom: number;
  synligeBidder: number;
  bidder: number;
  fingre: number;
  heleKortet: boolean;
  minZoom: number;
}

/**
 * Kameraet (Kamera) regner i designets pixel, hvor et tern er 64 x 32. Phasers verden er SKALA gange større,
 * fordi billedarket er tegnet i dobbelt opløsning, og Blitters ikke kan skaleres ned.
 *
 * Et isometrisk kort (48 x 48 tern i Tog) med træk, knib og musehjul.
 * Kortet tegnes med Blitters (mange små billeder fra ét billedark), delt i bidder, så kun det synlige tegnes.
 */
export class KortScene extends Phaser.Scene {
  kort!: Kort;
  kamera!: Kamera;
  private gester!: Gester;
  private dpr = 1;
  private bidder: Bid[] = [];
  private rammer = new Map<string, Ramme>();
  private landskab: string[] = ['skoven'];
  private kantFarver: [string, string] = ['#84c853', '#6fae45'];
  private markoer?: Phaser.GameObjects.Image;
  /** Byggemodus (sat af spillet). Så tegner én finger, mens to fingre flytter kortet. */
  tegner: Tegner | null = null;
  private tegnFinger: { id: number; x: number; y: number } | null = null;

  constructor() {
    super('kort');
  }

  create(): void {
    this.dpr = (this.registry.get('dpr') as number | undefined) ?? 1;
    // Spillet lægger kortet i registret, før scenen startes. Ellers vises togkortet.
    this.kort = (this.registry.get('kort') as Kort | undefined) ?? lavTogkort();
    this.bidder = [];

    // Landskabets egne tegninger (fx "landskaber/sne/fyr") bruges før dem, det låner fra sit grundlag
    // ("landskaber/skoven/fyr"), og de bruges før den gamle grafik med samme navn.
    this.landskab = (this.registry.get('landskab') as string[] | undefined) ?? ['skoven'];
    const farver = this.registry.get('landskabFarver') as { kant: [string, string]; baggrund: string } | undefined;
    this.kantFarver = farver?.kant ?? ['#84c853', '#6fae45'];
    this.cameras.main.setBackgroundColor(farver?.baggrund ?? '#2f7a22');
    this.rammer.clear();
    // Billedarkene er de samme for alle baner: de tegnes og lægges på grafikkortet kun første gang.
    if (!this.textures.exists('ark')) {
      const billeder = (this.registry.get('billeder') as Billede[] | undefined) ?? [];
      const { ark, rammer } = tegnBilledark(
        billeder,
        (this.registry.get('landskaber') as string[][] | undefined) ?? [],
      );
      for (const a of ark) {
        // Arket lægges på grafikkortet med det samme. Bagefter frigives lærredet, så billedet ikke også fylder i
        // hukommelsen (en iPad har et loft over, hvor meget lærred en side må bruge). Derfor ikke addCanvas: den
        // tager en kopi af alle punkterne til JavaScript og beholder lærredet.
        const tekstur = this.textures.create(a.navn, a.canvas, a.canvas.width, a.canvas.height)!;
        for (const r of rammer) if (r.ark === a.navn) tekstur.add(r.navn, 0, r.x, r.y, r.w, r.h);
        if (this.game.renderer.type === Phaser.WEBGL) frigivLaerred(a.canvas);
      }
      // Tegningerne er nu på arkene og skal ikke bruges igen (arkene tegnes kun første gang).
      frigivBilleder(billeder);
      this.registry.set('billeder', []);
    }
    for (const [navn, r] of RAMMER) this.rammer.set(navn, r);

    this.tegnKant();
    this.byggBidder();

    this.markoer = this.add.image(0, 0, 'ark', 'markoer').setVisible(false);
    const m = this.rammer.get('markoer')!;
    this.markoer.setOrigin(m.ax / m.w, m.ay / m.h);

    this.kamera = new Kamera({
      kortStoerrelse: this.kort.stoerrelse,
      minZoom: MIN_ZOOM * this.dpr,
      maxZoom: MAX_ZOOM * this.dpr,
      zoom: ((this.registry.get('startZoom') as number | undefined) ?? START_ZOOM) * this.dpr,
    });
    this.gester = new Gester(this.kamera, SLAEK * this.dpr);
    this.kamera.visning(this.scale.width, this.scale.height);
    this.opdaterZoomGraenser();
    const nyStoerrelse = (size: Phaser.Structs.Size) => {
      this.cameras.main.setSize(size.width, size.height);
      this.kamera.visning(size.width, size.height);
      this.opdaterZoomGraenser();
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, nyStoerrelse);
    // Scenen genstartes ved hver ny bane: lytteren må ikke blive hængende.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, nyStoerrelse));

    this.tegner = null;
    this.tegnFinger = null;
    this.lytTilFingre();
    this.opdaterKamera();
    this.game.events.emit('tog-ready');
  }

  override update(_tid: number, delta: number): void {
    this.kamera.opdater(delta / 1000);
    this.kantGlid(delta / 1000);
    this.opdaterKamera();
  }

  /** Kameraets tilstand i skærmpunkter (uden retina-faktoren), til tests og fejlfinding. */
  status(): KortStatus {
    return {
      x: this.kamera.x,
      y: this.kamera.y,
      zoom: this.kamera.zoom / this.dpr,
      synligeBidder: this.bidder.filter((b) => b.jord.visible).length,
      bidder: this.bidder.length,
      fingre: this.gester.antalFingre,
      heleKortet: this.heleKortetSynligt(),
      minZoom: this.kamera.minZoom / this.dpr,
    };
  }

  /** Sæt zoom (i skærmpunkter) omkring skærmens midte. Bruges af browsertestene. */
  saetZoom(z: number): void {
    this.kamera.zoomOmkring(this.kamera.bredde / 2, this.kamera.hoejde / 2, (z * this.dpr) / this.kamera.zoom);
  }

  /**
   * Fingre og mus læses direkte fra lærredet med pointer-hændelser, ikke gennem Phaser:
   * med "pointer capture" følger kortet fingeren, også når den glider ud over topbjælken,
   * og en finger, som iPad tager fra os (systemgestus, håndflade), kommer som "pointercancel".
   */
  private lytTilFingre(): void {
    const canvas = this.game.canvas;
    const punkt = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height };
    };
    const ned = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return; // kun venstre musetast
      canvas.setPointerCapture?.(e.pointerId);
      const p = punkt(e);
      if (this.tegner && !this.tegnFinger && this.gester.antalFingre === 0) {
        this.tegnFinger = { id: e.pointerId, x: p.x, y: p.y };
        this.kamera.stop(); // et kort, der glider efter et svirp, må ikke glide under fingeren
        const w = this.kamera.tilVerden(p.x, p.y);
        this.tegner.ned(w.x, w.y);
        return;
      }
      if (this.tegnFinger && this.tegnFinger.id !== e.pointerId) {
        // En finger mere: det er et knib. Tegningen droppes, og begge fingre flytter kortet.
        const f = this.tegnFinger;
        this.tegnFinger = null;
        this.tegner?.annuller();
        this.gester.ned(f.id, f.x, f.y, e.timeStamp);
      }
      this.gester.ned(e.pointerId, p.x, p.y, e.timeStamp);
    };
    const flyt = (e: PointerEvent) => {
      const p = punkt(e);
      if (this.tegnFinger?.id === e.pointerId) {
        this.tegnFinger.x = p.x;
        this.tegnFinger.y = p.y;
        const w = this.kamera.tilVerden(p.x, p.y);
        this.tegner?.flyt(w.x, w.y);
        return;
      }
      this.gester.flyt(e.pointerId, p.x, p.y, e.timeStamp);
    };
    const op = (e: PointerEvent) => {
      const p = punkt(e);
      if (this.tegnFinger?.id === e.pointerId) {
        this.tegnFinger = null;
        const w = this.kamera.tilVerden(p.x, p.y);
        this.tegner?.op(w.x, w.y);
        return;
      }
      const slut = this.gester.op(e.pointerId, p.x, p.y, e.timeStamp);
      if (slut) this.tryk(slut.tryk.x, slut.tryk.y);
    };
    const annuller = (e: PointerEvent) => {
      if (this.tegnFinger?.id === e.pointerId) {
        this.tegnFinger = null;
        this.tegner?.annuller();
        return;
      }
      this.gester.annuller(e.pointerId);
    };
    const hjul = (e: WheelEvent) => {
      e.preventDefault();
      const p = punkt(e);
      const linje = e.deltaMode === 1 ? 32 : 1;
      this.gester.hjul(p.x, p.y, e.deltaY * linje);
    };
    canvas.addEventListener('pointerdown', ned);
    canvas.addEventListener('pointermove', flyt);
    canvas.addEventListener('pointerup', op);
    canvas.addEventListener('pointercancel', annuller);
    canvas.addEventListener('lostpointercapture', annuller);
    canvas.addEventListener('wheel', hjul, { passive: false });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', ned);
      canvas.removeEventListener('pointermove', flyt);
      canvas.removeEventListener('pointerup', op);
      canvas.removeEventListener('pointercancel', annuller);
      canvas.removeEventListener('lostpointercapture', annuller);
      canvas.removeEventListener('wheel', hjul);
    });
  }

  /** Fingre, der flytter eller zoomer kortet lige nu. */
  get kortFingre(): number {
    return this.gester.antalFingre;
  }

  /** Et punkt i verden som CSS-pixel på siden (til knapper, der skal følge kortet, fx hammeren). */
  tilSide(wx: number, wy: number): { x: number; y: number } {
    const canvas = this.game.canvas;
    const r = canvas.getBoundingClientRect();
    const p = this.kamera.tilSkaerm(wx, wy);
    return { x: (p.x * r.width) / canvas.width, y: (p.y * r.height) / canvas.height };
  }

  /** Slå byggemodus til eller fra. En finger, der er i gang med at tegne, glemmes. */
  saetTegner(t: Tegner | null): void {
    if (this.tegnFinger) this.tegner?.annuller();
    this.tegnFinger = null;
    this.tegner = t;
  }

  /** Tegner fingeren tæt på kanten, glider kortet med, så en lang mur kan trækkes ud over skærmen. */
  private kantGlid(dt: number): void {
    const f = this.tegnFinger;
    if (!f || !this.tegner?.kantGlid?.()) return;
    const b = this.kamera.bredde;
    const h = this.kamera.hoejde;
    const kant = Math.min(b, h) * KANT;
    const fart = KANT_FART * this.dpr * Math.min(dt, 0.1);
    const dx = f.x < kant ? fart : f.x > b - kant ? -fart : 0;
    const dy = f.y < kant ? fart : f.y > h - kant ? -fart : 0;
    if (dx === 0 && dy === 0) return;
    this.kamera.flyt(dx, dy);
    const w = this.kamera.tilVerden(f.x, f.y);
    this.tegner.flyt(w.x, w.y);
  }

  /** Man kan altid zoome så langt ud, at hele kortet kan ses, men aldrig længere ud end MIN_ZOOM, hvis det er nok. */
  private opdaterZoomGraenser(): void {
    const { left, right, top, bottom } = mapCorners(this.kort.stoerrelse);
    const passer = Math.min(this.kamera.bredde / (right.x - left.x), this.kamera.hoejde / (bottom.y + 20 - top.y)) * 0.95;
    this.kamera.graenser(Math.min(MIN_ZOOM * this.dpr, passer), MAX_ZOOM * this.dpr);
  }

  /** Kan hele kortet ses lige nu? */
  private heleKortetSynligt(): boolean {
    const { left, right, top, bottom } = mapCorners(this.kort.stoerrelse);
    const u = this.kamera.udsnit();
    return left.x >= u.venstre && right.x <= u.hoejre && top.y >= u.top && bottom.y <= u.bund;
  }

  /** Et tryk på kortet markerer ternet og sendes videre til spillet (punktet i verden, i designets pixel). */
  private tryk(sx: number, sy: number): void {
    const w = this.kamera.tilVerden(sx, sy);
    this.game.events.emit('tog-tryk', w.x, w.y);
    const t = screenToTile(w.x, w.y);
    if (!this.kort.indenfor(t.col, t.row)) {
      this.markoer?.setVisible(false);
      return;
    }
    const p = tileToScreen(t.col, t.row);
    // I spillet viser spillet selv, hvad trykket gjorde. Markøren er kun til kameraets browsertests.
    this.markoer?.setPosition(p.x * SKALA, p.y * SKALA).setVisible(!!this.registry.get('visMarkoer'));
    this.game.events.emit('tog-tern', t.col, t.row, this.kort.hent(t.col, t.row));
  }

  private opdaterKamera(): void {
    const cam = this.cameras.main;
    cam.setZoom(this.kamera.zoom / SKALA);
    cam.centerOn(this.kamera.x * SKALA, this.kamera.y * SKALA);
    const u = this.kamera.udsnit();
    for (const b of this.bidder) {
      const synlig = b.hoejre >= u.venstre && b.venstre <= u.hoejre && b.bund >= u.top && b.top <= u.bund;
      if (b.jord.visible !== synlig) {
        b.jord.setVisible(synlig);
        b.pynt.setVisible(synlig);
        for (const h of b.hoej.values()) h.setVisible(synlig);
      }
    }
  }

  /** Spillepladens kant under kortet, som i designet. */
  private tegnKant(): void {
    const { right, bottom, left } = mapCorners(this.kort.stoerrelse);
    const dyb = 20;
    const strimmel = 7;
    // Blitters kan ikke skaleres, så Phasers verden er i billedarkets opløsning: alle tal ganges med SKALA.
    const g = this.add.graphics().setScale(SKALA);
    type P = { x: number; y: number };
    const polygon = (punkter: P[], luk: boolean) => {
      g.beginPath();
      g.moveTo(punkter[0].x, punkter[0].y);
      for (const p of punkter.slice(1)) g.lineTo(p.x, p.y);
      if (luk) g.closePath();
    };
    const flade = (a: P, b: P, d: number, farve: number) => {
      g.fillStyle(farve, 1);
      polygon([a, b, { x: b.x, y: b.y + d }, { x: a.x, y: a.y + d }], true);
      g.fillPath();
    };
    flade(left, bottom, dyb, 0x9b6a3c);
    flade(bottom, right, dyb, 0x7a4f2a);
    flade(left, bottom, strimmel, Phaser.Display.Color.HexStringToColor(this.kantFarver[0]).color);
    flade(bottom, right, strimmel, Phaser.Display.Color.HexStringToColor(this.kantFarver[1]).color);
    g.lineStyle(2.5, 0x2b2420, 1);
    polygon([left, { x: left.x, y: left.y + dyb }, { x: bottom.x, y: bottom.y + dyb }, { x: right.x, y: right.y + dyb }, right], false);
    g.strokePath();
  }

  /** Terrænet på et tern er ændret (fx skov, der er hugget om til græs): tegn ternets bid igen. */
  tegnTernIgen(kol: number, raek: number): void {
    const b = this.bidder.find((x) => kol >= x.k0 && kol <= x.k1 && raek >= x.r0 && raek <= x.r1);
    if (!b) return;
    b.jord.clear();
    b.pynt.clear();
    for (const h of b.hoej.values()) h.clear();
    this.fyldBid(b);
  }

  /**
   * Mange tern er ændret (landskabets pensel): tegn hver bid, de ligger i, igen én gang. Bidderne med naboer op til to
   * tern væk tegnes også, fordi kysten, skovens tæthed og bjergets højde afhænger af naboerne.
   */
  tegnTerneneIgen(tern: Iterable<readonly [number, number]>): void {
    const bidder = new Set<Bid>();
    for (const [kol, raek] of tern) {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dk = -2; dk <= 2; dk++) {
          const k = kol + dk;
          const r = raek + dr;
          const b = this.bidder.find((x) => k >= x.k0 && k <= x.k1 && r >= x.r0 && r <= x.r1);
          if (b) bidder.add(b);
        }
      }
    }
    for (const b of bidder) {
      b.jord.clear();
      b.pynt.clear();
      for (const h of b.hoej.values()) h.clear();
      this.fyldBid(b);
    }
  }

  /** Tegn en bids jord og pynt. Pynten er tilfældig, men den samme hver gang for den samme bid. */
  private fyldBid(b: Bid): void {
    const rnd = tilfaeldig(11 + b.r0 * 1000 + b.k0);
    for (let r = b.r0; r <= b.r1; r++) {
      for (let k = b.k0; k <= b.k1; k++) {
        const t = this.kort.hent(k, r);
        const v = (k + r) % 2;
        // Bjergets jord og det dybe vand afhænger af naboerne (core/landskab.ts).
        const jordNavn =
          t === 'bjerg' ? `klippe-${bjergHoejde(this.kort, k, r)}-${v}` : t === 'vand' && vandDybde(this.kort, k, r) >= 2 ? `vanddyb-${v}` : `jord-${t}-${v}`;
        this.saet(b.jord, jordNavn, k, r);
        this.pynt(b, t, k, r, rnd);
      }
    }
  }

  private byggBidder(): void {
    const n = this.kort.stoerrelse;
    const antal = Math.ceil(n / BID);
    const jordLag: Phaser.GameObjects.Blitter[] = [];
    for (let br = 0; br < antal; br++) {
      for (let bk = 0; bk < antal; bk++) {
        const jord = this.add.blitter(0, 0, 'ark');
        const pynt = this.add.blitter(0, 0, 'ark');
        const k0 = bk * BID;
        const r0 = br * BID;
        const k1 = Math.min(n, k0 + BID) - 1;
        const r1 = Math.min(n, r0 + BID) - 1;
        const b: Bid = {
          jord,
          pynt,
          hoej: new Map(),
          k0,
          r0,
          k1,
          r1,
          venstre: tileToScreen(k0, r1).x - TILE_W,
          hoejre: tileToScreen(k1, r0).x + TILE_W,
          top: tileToScreen(k0, r0).y - TILE_H - OVERHOEJDE,
          bund: tileToScreen(k1, r1).y + TILE_H,
        };
        this.fyldBid(b);
        this.bidder.push(b);
        jordLag.push(jord, pynt);
      }
    }
    // Al jord og flad pynt nederst. Den høje pynt har sin egen dybde (se hoejtLag).
    for (const j of jordLag) this.children.bringToTop(j);
  }

  /** Navnet på tegningen på arket: landskabets egen, ellers grundlagets, ellers den gamle. */
  private tegning(navn: string): string | null {
    for (const l of this.landskab) {
      const egen = `landskaber/${l}/${navn}`;
      if (this.rammer.has(egen)) return egen;
    }
    return this.rammer.has(navn) ? navn : null;
  }

  private saet(lag: Phaser.GameObjects.Blitter, navn: string, kol: number, raek: number, dx = 0, dy = 0): void {
    const frame = this.tegning(navn);
    if (!frame) return;
    const f = this.rammer.get(frame)!;
    const p = tileToScreen(kol, raek);
    lag.create(Math.round((p.x + dx) * SKALA - f.ax), Math.round((p.y + dy) * SKALA - f.ay), frame);
  }

  /** Laget til høj pynt på ternets skrå række. Dybden er som for bygninger og figurer på samme tern. */
  private hoejtLag(b: Bid, kol: number, raek: number): Phaser.GameObjects.Blitter {
    const d = kol + raek;
    let lag = b.hoej.get(d);
    if (!lag) {
      lag = this.add.blitter(0, 0, 'ark').setDepth(pyntDybde(kol, raek)).setVisible(b.jord.visible);
      b.hoej.set(d, lag);
    }
    return lag;
  }

  private vaad(kol: number, raek: number): boolean {
    if (!this.kort.indenfor(kol, raek)) return true; // ingen kystlinje mod kortets kant
    const t = this.kort.hent(kol, raek);
    return t === 'vand' || t === 'vadested';
  }

  /** Træer, blomster, bølger og kystlinjer på et tern. Tilfældigt, men det samme hver gang. */
  private pynt(b: Bid, t: Terraen, k: number, r: number, rnd: () => number): void {
    const u = (a: number) => (rnd() * 2 - 1) * a;
    const lag = b.pynt;
    const hoej = () => this.hoejtLag(b, k, r);
    switch (t) {
      case 'skov': {
        // En fyldig skov: to træer på hvert tern, tre inde i skoven, de bageste først.
        const skov = (a: number, c: number) => !this.kort.indenfor(a, c) || this.kort.hent(a, c) === 'skov';
        const inde = skov(k - 1, r) && skov(k + 1, r) && skov(k, r - 1) && skov(k, r + 1);
        const steder = inde ? [[-13, -4], [13, -3], [0, 7]] : [[-10, -2], [10, 5]];
        for (const [dx, dy] of steder) {
          const navn = rnd() < 0.45 ? 'fyr' : `trae-${[0, 0, 1, 2][Math.floor(rnd() * 4)]}`;
          this.saet(hoej(), navn, k, r, dx + u(3), dy + u(2));
        }
        break;
      }
      case 'graes': {
        const x = rnd();
        // Ingen buske på græsset i Tog: de er høje og ville stå oven på sporet.
        if (x < 0.15) this.saet(lag, `blomst-${Math.floor(rnd() * 4)}`, k, r, u(14), u(4));
        else if (x < 0.25) this.saet(lag, `tot-${Math.floor(rnd() * 3)}`, k, r, u(16), u(5));
        break;
      }
      case 'bjerg': {
        // Et bjerg på hvert tern, højere og med sne midt i en stor bjerggruppe (core/landskab.ts).
        const h = bjergHoejde(this.kort, k, r);
        this.saet(hoej(), `fjeld-${h}-${Math.floor(rnd() * FJELD_UDGAVER)}`, k, r, u(3), 3 + u(2));
        break;
      }
      case 'guld':
        this.saet(hoej(), 'guld', k, r, 0, 6);
        break;
      case 'lava':
        if ((k * 5 + r) % 3 === 0) this.saet(lag, 'lava-boble', k, r);
        break;
      case 'vand':
      case 'vadested':
        if (!this.vaad(k, r - 1)) this.saet(lag, 'kyst-n', k, r);
        if (!this.vaad(k + 1, r)) this.saet(lag, 'kyst-o', k, r);
        if (!this.vaad(k, r + 1)) this.saet(lag, 'kyst-s', k, r);
        if (!this.vaad(k - 1, r)) this.saet(lag, 'kyst-v', k, r);
        if (t === 'vadested') this.saet(lag, 'sten', k, r);
        else if ((k * 7 + r * 3) % 4 === 0) this.saet(lag, 'boelge', k, r);
        else if (t === 'vand') {
          // Siv ved bredden og åkander på vandet (flade, så sporets og vejens broer ligger over dem).
          const land = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).filter(([dk, dr]) => !this.vaad(k + dk, r + dr));
          const x = rnd();
          if (land.length > 0 && x < 0.4) {
            const [dk, dr] = land[Math.floor(rnd() * land.length)];
            const p = tileToScreen(dk * 0.28, dr * 0.28);
            const o = tileToScreen(0, 0);
            this.saet(lag, 'siv', k, r, p.x - o.x + u(4), p.y - o.y + 4);
          } else if (x > 0.82) this.saet(lag, 'aakande', k, r, u(10), u(4));
        }
        break;
    }
  }
}
