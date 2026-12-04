/**
 * Vejene, bommene og trafikken på kortet.
 *
 * Vejenes stykker ligger på deres eget billedark ("ark-vej", vejTegning.ts) og lægges som jorden, lige over sporet,
 * så en overkørsel (skinnerne på asfalten) ligger over sporets eget stykke. Ved hver overkørsel står to bomme, en i
 * hver side, med røde lys, der blinker, når et tog kommer. Køretøjerne er kasser (kasser.ts) som togets vogne.
 */
import Phaser from 'phaser';
import type { Bomme, Overkoersel } from '../core/bomme';
import { DK, DR, modsat, type Side, type Spor } from '../core/spor';
import { bilPunkt, type Slags, type Trafik } from '../core/trafik';
import { erOverkoersel } from '../core/vej';
import { pyntDybde, vognDybde } from './dybde';
import type { Sporslags } from '../core/sporTerraen';
import { bagside } from './sporTegning';
import { tileToScreen } from './iso';
import { tegnKasser, type Kasse } from './kasser';
import { Billedpulje, rundRetning, Stempler, type Tegneflade } from './stempel';
import { RAMMER, SKALA } from './tegninger';
import { VEJ_BREDDE } from './vejTegning';

const INK = 0x2b2420;
/** Over sporet (1) og under sporskifternes pile (1,5). */
const VEJ_DYBDE = 1.2;

type P = { x: number; y: number };
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

const HJUL = 0x2b2420;
const RUDE = 0x9fd8f5;
const hjul = (frem: number, bredde: number, laengde = 0.12, hoejde = 6): Kasse => ({ frem, laengde, bredde, z0: 0, z1: hoejde, farve: HJUL });

/** Farverne på hver slags (køretøjets `farve` vælger en af dem). */
const FARVER: Record<Slags, number[]> = {
  bil: [0xe8483d, 0x2f6fd6, 0xffd23f, 0xf4f1ea],
  traktor: [0x5cb848, 0xe8483d, 0x2f6fd6, 0xffa62b],
  bus: [0xffd23f, 0xe8483d, 0x2f6fd6, 0x5cb848],
  lastbil: [0xe8483d, 0x2f6fd6, 0xffa62b, 0x5cb848],
};

/** Køretøjets kasser: hjul, karosseri, ruder og tag. */
export function tegning(slags: Slags, farve: number): Kasse[] {
  const f = FARVER[slags][farve % FARVER[slags].length];
  switch (slags) {
    case 'bil':
      return [
        hjul(0.13, 0.32),
        hjul(-0.13, 0.32),
        { frem: 0, laengde: 0.46, bredde: 0.28, z0: 3, z1: 11, farve: f },
        { frem: -0.03, laengde: 0.24, bredde: 0.24, z0: 11, z1: 18, farve: RUDE, top: f },
      ];
    case 'traktor':
      return [
        hjul(0.15, 0.28, 0.1, 6),
        hjul(-0.1, 0.38, 0.2, 13),
        { frem: 0.08, laengde: 0.28, bredde: 0.2, z0: 4, z1: 13, farve: f },
        { frem: 0.17, laengde: 0.04, bredde: 0.05, z0: 13, z1: 22, farve: 0x3a3330 },
        { frem: -0.1, laengde: 0.2, bredde: 0.24, z0: 4, z1: 24, farve: RUDE, top: f },
      ];
    case 'bus':
      return [
        hjul(0.24, 0.32),
        hjul(-0.24, 0.32),
        { frem: 0, laengde: 0.78, bredde: 0.3, z0: 3, z1: 13, farve: f },
        { frem: 0, laengde: 0.76, bredde: 0.29, z0: 13, z1: 20, farve: RUDE },
        { frem: 0, laengde: 0.78, bredde: 0.3, z0: 20, z1: 23, farve: f },
      ];
    case 'lastbil':
      return [
        hjul(0.24, 0.32),
        hjul(-0.2, 0.32),
        { frem: 0.24, laengde: 0.2, bredde: 0.28, z0: 3, z1: 12, farve: f },
        { frem: 0.24, laengde: 0.18, bredde: 0.26, z0: 12, z1: 19, farve: RUDE, top: f },
        { frem: -0.1, laengde: 0.48, bredde: 0.3, z0: 4, z1: 24, farve: 0xe9e4da },
      ];
  }
}

const LAENGDE: Record<Slags, number> = { bil: 0.5, traktor: 0.48, bus: 0.82, lastbil: 0.76 };

/** Bommene går ned i så mange trin. */
const BOM_TRIN = 12;

/** Hvor bommens stolpe står (i ternenes tal): i højre side af vejen, der kommer fra `fra`. */
function bomFod(o: { k: number; r: number }, fra: Side): { x: number; y: number; hoejre: P } {
  const l = Math.hypot(DK[fra], DR[fra]);
  // Ind mod overkørslen (bilens retning) og højre for den.
  const hx = -DK[fra] / l;
  const hy = -DR[fra] / l;
  const hoejre = { x: -hy, y: hx };
  const ud = 0.42;
  return { x: o.k - hx * ud + hoejre.x * (VEJ_BREDDE + 0.08), y: o.r - hy * ud + hoejre.y * (VEJ_BREDDE + 0.08), hoejre };
}

/** Tegn én bom. `lys` er det røde lys, der er tændt (0 eller 1), eller -1. */
function tegnBom(g: Tegneflade, o: { k: number; r: number; nede: number }, fra: Side, lys: number): void {
  const fod = bomFod(o, fra);
  const hoejre = fod.hoejre;
  const bund = iso(fod.x, fod.y);
  // Skygge og stolpe.
  g.fillStyle(0x000000, 0.18);
  g.fillEllipse(bund.x, bund.y + 1, 14, 7);
  const H = 20;
  g.lineStyle(5, INK, 1);
  g.lineBetween(bund.x, bund.y, bund.x, bund.y - H);
  g.lineStyle(2.6, 0xf4f1ea, 1);
  g.lineBetween(bund.x, bund.y, bund.x, bund.y - H);
  // Bommen: rød og hvid, fra lodret op til vandret ind over vognbanen.
  const v = (o.nede * Math.PI) / 2;
  const L = VEJ_BREDDE + 0.08;
  const LH = 30;
  const led = { x: fod.x, y: fod.y, h: H - 2 };
  const ende = { x: fod.x - hoejre.x * L * Math.sin(v), y: fod.y - hoejre.y * L * Math.sin(v), h: led.h + LH * Math.cos(v) };
  const pkt = (t: number) => iso(led.x + (ende.x - led.x) * t, led.y + (ende.y - led.y) * t, led.h + (ende.h - led.h) * t);
  const a = pkt(0);
  const b = pkt(1);
  g.lineStyle(6.5, INK, 1);
  g.lineBetween(a.x, a.y, b.x, b.y);
  for (let i = 0; i < 5; i++) {
    const p = pkt(i / 5);
    const q = pkt((i + 1) / 5);
    g.lineStyle(3.8, i % 2 === 0 ? 0xe8483d : 0xffffff, 1);
    g.lineBetween(p.x, p.y, q.x, q.y);
  }
  // Lysene: en sort plade med to røde lys, der blinker skiftevis.
  const plade = iso(fod.x, fod.y, H - 7);
  g.fillStyle(INK, 1);
  g.fillRoundedRect(plade.x - 8, plade.y - 4, 16, 8, 3);
  for (const [i, dx] of [[0, -4], [1, 4]] as const) {
    const taendt = lys === i;
    if (taendt) {
      g.fillStyle(0xff3b30, 0.35);
      g.fillCircle(plade.x + dx, plade.y, 7);
    }
    g.fillStyle(taendt ? 0xff3b30 : 0x6b1f1a, 1);
    g.fillCircle(plade.x + dx, plade.y, 2.8);
  }
}

export class VejLag {
  private readonly lag: Phaser.GameObjects.Blitter | null;
  /** Bommene og køretøjerne er stempler (render/stempel.ts): tegnet én gang og genbrugt hvert billede. */
  private readonly stempler: Stempler;
  private readonly bommeBilleder: Billedpulje;
  private readonly biler: Billedpulje;
  private tid = 0;
  /** Tunnelåbningerne, hvor en vej går ind i et bjerg. */
  private tunneler: Phaser.GameObjects.Image[] = [];

  /** `slags` siger, om vejen på ternet ligger på jorden, er en bro over vand eller en tunnel gennem et bjerg. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly slags: (k: number, r: number) => Sporslags | null = () => 'jord',
  ) {
    this.stempler = new Stempler(scene, 'vej');
    this.bommeBilleder = new Billedpulje(scene);
    this.biler = new Billedpulje(scene);
    this.lag = scene.textures.exists('ark-vej') ? scene.add.blitter(0, 0, 'ark-vej').setDepth(VEJ_DYBDE) : null;
  }

  /** Læg alle vejstykkerne igen (kun når vejen eller sporet er ændret). Ternene i `spoegelse` er halvt gennemsigtige. */
  tegn(vej: Spor, spor: Spor, spoegelse: readonly (readonly [number, number])[] = []): void {
    if (!this.lag) return;
    const lys = new Set(spoegelse.map(([k, r]) => k * 1000 + r));
    this.lag.clear();
    for (const t of this.tunneler) t.destroy();
    this.tunneler = [];
    for (let r = 0; r < vej.n; r++) {
      for (let k = 0; k < vej.n; k++) {
        const m = vej.maske(k, r);
        if (!m) continue;
        const slags = this.slags(k, r);
        // Over vand er vejen en bro (VejBroLag). Inde i et bjerg ses den ikke, kun åbningerne, som sporets tunneler.
        if (slags === 'bro') continue;
        if (slags === 'tunnel') {
          for (const s of vej.sider(k, r)) {
            if (this.slags(k + DK[s], r + DR[s]) === 'tunnel') continue;
            const navn = bagside(s) ? `tunnel-fjeld-${s}` : `tunnel-${s}`;
            const f = RAMMER.get(navn);
            if (!f) continue;
            const p = tileToScreen(k, r);
            const b = this.scene.add.image(p.x * SKALA, p.y * SKALA, 'ark', navn).setOrigin(f.ax / f.w, f.ay / f.h).setDepth(pyntDybde(k, r) + 0.1);
            if (lys.has(k * 1000 + r)) b.setAlpha(0.6);
            this.tunneler.push(b);
          }
          continue;
        }
        const f = RAMMER.get(erOverkoersel(spor, vej, k, r) ? `overkoersel-${m}` : `vej-${m}`);
        if (!f) continue;
        const p = tileToScreen(k, r);
        const bob = this.lag.create(Math.round(p.x * SKALA - f.ax), Math.round(p.y * SKALA - f.ay), f.navn);
        if (lys.has(k * 1000 + r)) bob.setAlpha(0.6);
      }
    }
  }

  /** Bommene ved overkørslerne (hvert billede): de går ned og op, og lysene blinker. Hver bom er et stempel. */
  tegnBomme(vej: Spor, bomme: Bomme, dt: number): void {
    this.tid += dt;
    this.bommeBilleder.start();
    for (const o of bomme.liste) {
      const s = vej.sider(o.k, o.r)[0];
      if (s === undefined) continue;
      this.bom(o, s, bomme.blinker(o), 0);
      this.bom(o, modsat(s), bomme.blinker(o), 1);
    }
    this.bommeBilleder.slut();
  }

  /**
   * Én bom: på den side af overkørslen, vejen kommer fra (`fra`), i højre side for bilerne, der kører ind. Bommen
   * peger ind over deres vognbane og går fra lodret (oppe) til vandret (nede). Hvor langt nede den er, rundes til
   * BOM_TRIN trin, så de samme stempler kan bruges igen.
   */
  private bom(o: Overkoersel, fra: Side, blink: boolean, nr: number): void {
    const nede = Math.round(o.nede * BOM_TRIN) / BOM_TRIN;
    const fase = Math.floor(this.tid * 3 + nr) % 2;
    const lys = blink ? fase : -1;
    const fod = bomFod(o, fra);
    const p = iso(fod.x, fod.y);
    const st = this.stempler.hent(`bom-${fra}-${nede}-${lys}`, (g) => tegnBom(g, { ...o, nede }, fra, lys), -p.x, -p.y);
    this.bommeBilleder.vis(st, p.x, p.y, vognDybde(fod.x, fod.y));
  }

  /** Køretøjerne (hvert billede). Hver slags, farve og retning er et stempel. */
  tegnTrafik(vej: Spor, trafik: Trafik): void {
    this.biler.start();
    for (const b of trafik.koeretoejer) {
      const p = bilPunkt(vej, b.p);
      // I en tunnel ses køretøjet ikke.
      if (this.slags(Math.round(p.x), Math.round(p.y)) === 'tunnel') continue;
      const ret = rundRetning(p.rx, p.ry);
      const st = this.stempler.hent(`${b.slags}-${b.farve % FARVER[b.slags].length}-${ret.trin}`, (g) =>
        tegnKasser(g, 0, 0, ret.rx, ret.ry, tegning(b.slags, b.farve), { laengde: LAENGDE[b.slags], bredde: 0.36 }),
      );
      const m = iso(p.x, p.y);
      this.biler.vis(st, m.x, m.y, vognDybde(p.x, p.y));
    }
    this.biler.slut();
  }

  /** Til tests og målinger: køretøjer og bomme på kortet, og stempler. */
  get tal(): { biler: number; bomme: number; stempler: number } {
    return { biler: this.biler.synlige, bomme: this.bommeBilleder.synlige, stempler: this.stempler.antal };
  }

  fjern(): void {
    this.lag?.destroy();
    for (const t of this.tunneler) t.destroy();
    this.bommeBilleder.fjern();
    this.biler.fjern();
    this.stempler.fjern();
  }
}

