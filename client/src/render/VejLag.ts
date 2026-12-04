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
import { bilPunkt, type Koeretoej, type Slags, type Trafik } from '../core/trafik';
import { erOverkoersel } from '../core/vej';
import { pyntDybde, vognDybde } from './dybde';
import type { Sporslags } from '../core/sporTerraen';
import { bagside } from './sporTegning';
import { tileToScreen } from './iso';
import { tegnKasser, type Kasse } from './kasser';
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

export class VejLag {
  private readonly lag: Phaser.GameObjects.Blitter | null;
  /** To bomme ved hver overkørsel, efter ternet. */
  private bomme = new Map<number, Phaser.GameObjects.Graphics[]>();
  private readonly biler = new Map<number, Phaser.GameObjects.Graphics>();
  private tid = 0;
  /** Tunnelåbningerne, hvor en vej går ind i et bjerg. */
  private tunneler: Phaser.GameObjects.Image[] = [];

  /** `slags` siger, om vejen på ternet ligger på jorden, er en bro over vand eller en tunnel gennem et bjerg. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly slags: (k: number, r: number) => Sporslags | null = () => 'jord',
  ) {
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

  /** Bommene ved overkørslerne (hvert billede): de går ned og op, og lysene blinker. */
  tegnBomme(vej: Spor, bomme: Bomme, dt: number): void {
    this.tid += dt;
    const liste = bomme.liste;
    const findes = new Set(liste.map((o) => o.k * 1000 + o.r));
    for (const [n, gs] of this.bomme) {
      if (findes.has(n)) continue;
      for (const g of gs) g.destroy();
      this.bomme.delete(n);
    }
    for (const o of liste) {
      const s = vej.sider(o.k, o.r)[0];
      if (s === undefined) continue;
      let gs = this.bomme.get(o.k * 1000 + o.r);
      if (!gs) {
        gs = [this.scene.add.graphics().setScale(SKALA), this.scene.add.graphics().setScale(SKALA)];
        this.bomme.set(o.k * 1000 + o.r, gs);
      }
      this.bom(gs[0], o, s, bomme.blinker(o), 0);
      this.bom(gs[1], o, modsat(s), bomme.blinker(o), 1);
    }
  }

  /**
   * Én bom: på den side af overkørslen, vejen kommer fra (`fra`), i højre side for bilerne, der kører ind. Bommen
   * peger ind over deres vognbane og går fra lodret (oppe) til vandret (nede).
   */
  private bom(g: Phaser.GameObjects.Graphics, o: Overkoersel, fra: Side, blink: boolean, nr: number): void {
    g.clear();
    const l = Math.hypot(DK[fra], DR[fra]);
    // Ind mod overkørslen (bilens retning) og højre for den.
    const hx = -DK[fra] / l;
    const hy = -DR[fra] / l;
    const hoejre = { x: -hy, y: hx };
    const ud = 0.42;
    const fod = { x: o.k - hx * ud + hoejre.x * (VEJ_BREDDE + 0.08), y: o.r - hy * ud + hoejre.y * (VEJ_BREDDE + 0.08) };
    g.setDepth(vognDybde(fod.x, fod.y));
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
    const lys = iso(fod.x, fod.y, H - 7);
    g.fillStyle(INK, 1);
    g.fillRoundedRect(lys.x - 8, lys.y - 4, 16, 8, 3);
    const fase = Math.floor(this.tid * 3 + nr) % 2;
    for (const [i, dx] of [[0, -4], [1, 4]] as const) {
      const taendt = blink && fase === i;
      if (taendt) {
        g.fillStyle(0xff3b30, 0.35);
        g.fillCircle(lys.x + dx, lys.y, 7);
      }
      g.fillStyle(taendt ? 0xff3b30 : 0x6b1f1a, 1);
      g.fillCircle(lys.x + dx, lys.y, 2.8);
    }
  }

  /** Køretøjerne (hvert billede). */
  tegnTrafik(vej: Spor, trafik: Trafik): void {
    const findes = new Set(trafik.koeretoejer.map((b) => b.id));
    for (const [id, g] of this.biler) {
      if (findes.has(id)) continue;
      g.destroy();
      this.biler.delete(id);
    }
    for (const b of trafik.koeretoejer) this.koeretoej(vej, b);
  }

  private koeretoej(vej: Spor, b: Koeretoej): void {
    let g = this.biler.get(b.id);
    if (!g) {
      g = this.scene.add.graphics().setScale(SKALA);
      this.biler.set(b.id, g);
    }
    g.clear();
    const p = bilPunkt(vej, b.p);
    // I en tunnel ses køretøjet ikke.
    const skjult = this.slags(Math.round(p.x), Math.round(p.y)) === 'tunnel';
    g.setVisible(!skjult);
    if (skjult) return;
    g.setDepth(vognDybde(p.x, p.y));
    tegnKasser(g, p.x, p.y, p.rx, p.ry, tegning(b.slags, b.farve), { laengde: LAENGDE[b.slags], bredde: 0.36 });
  }

  fjern(): void {
    this.lag?.destroy();
    for (const t of this.tunneler) t.destroy();
    for (const gs of this.bomme.values()) for (const g of gs) g.destroy();
    this.bomme.clear();
    for (const g of this.biler.values()) g.destroy();
    this.biler.clear();
  }
}

