/**
 * Landingsbanerne og flyene (core/fly.ts). Banen er grå asfalt med hvide striber og en vindpose ved siden af. Flyene
 * er kasser (kasser.ts) som togets vogne. I luften tegnes de over alt andet med en skygge på jorden under sig.
 */
import Phaser from 'phaser';
import { BANE_LAENGDE, flyPunkt, type FlyPunkt, type Landingsbane } from '../core/fly';
import { vognDybde } from './dybde';
import { tileToScreen } from './iso';
import { tegnKasser, type Kasse } from './kasser';
import { SKALA } from './tegninger';

const INK = 0x2b2420;
/** Over jorden og den flade pynt, under sporet (1). */
const BANE_DYBDE = 0.95;
/** Fly i luften er over alt på kortet. */
const LUFT_DYBDE = 1e6;
const STR = 1.6;
const RUDE = 0x9fd8f5;

type P = { x: number; y: number };
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

/** Flyenes farver: krop og vinger. */
const FARVER: [number, number][] = [
  [0xe8483d, 0xffd23f],
  [0x2f6fd6, 0xf4f1ea],
  [0x5cb848, 0xffa62b],
  [0xf4f1ea, 0xe8483d],
  [0xffd23f, 0x2f6fd6],
  [0xa86ad6, 0xf4f1ea],
];

/** Et lille propelfly. Propellen drejer (to stillinger, der skiftes hurtigt), når motoren kører. */
function flyTegning(krop: number, vinge: number, propel: number): Kasse[] {
  return [
    { frem: 0.08, laengde: 0.03, bredde: 0.03, side: 0.08, z0: 0, z1: 4, farve: INK },
    { frem: 0.08, laengde: 0.03, bredde: 0.03, side: -0.08, z0: 0, z1: 4, farve: INK },
    { frem: 0, laengde: 0.55, bredde: 0.12, z0: 3, z1: 11, farve: krop },
    { frem: 0.05, laengde: 0.14, bredde: 0.8, z0: 7, z1: 9, farve: vinge },
    { frem: -0.24, laengde: 0.08, bredde: 0.3, z0: 9, z1: 10.5, farve: vinge },
    { frem: -0.25, laengde: 0.08, bredde: 0.02, z0: 10.5, z1: 19, farve: krop },
    { frem: 0.1, laengde: 0.12, bredde: 0.1, z0: 11, z1: 14, farve: RUDE },
    { frem: 0.285, laengde: 0.02, bredde: propel, z0: 4, z1: 10, farve: INK },
  ].map((k) => ({
    ...k,
    frem: k.frem * STR,
    side: (k.side ?? 0) * STR,
    laengde: k.laengde * STR,
    bredde: k.bredde * STR,
    z0: k.z0 * STR,
    z1: k.z1 * STR,
    streg: 1.1,
  }));
}

export class FlyLag {
  private readonly bane: Phaser.GameObjects.Graphics;
  private readonly fly: Phaser.GameObjects.Graphics[] = [];
  private tid = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.bane = scene.add.graphics().setScale(SKALA).setDepth(BANE_DYBDE);
  }

  /** Tegn banerne (kun når de er ændret). */
  tegnBaner(baner: readonly Landingsbane[]): void {
    const g = this.bane;
    g.clear();
    for (const b of baner) {
      const du = b.ret === 'oe' ? [1, 0] : [0, 1];
      const dv = [-du[1], du[0]];
      const pkt = (u: number, v: number) => iso(b.k + du[0] * u + dv[0] * v, b.r + du[1] * u + dv[1] * v);
      const a = -0.5;
      const e = BANE_LAENGDE - 0.5;
      const B = 0.42;
      // Græskant, asfalt og striber.
      const flade = (u0: number, u1: number, v0: number, v1: number, farve: number, streg?: number) => {
        const p = [pkt(u0, v0), pkt(u1, v0), pkt(u1, v1), pkt(u0, v1)];
        g.fillStyle(farve, 1);
        g.beginPath();
        g.moveTo(p[0].x, p[0].y);
        for (const q of p.slice(1)) g.lineTo(q.x, q.y);
        g.closePath();
        g.fillPath();
        if (streg !== undefined) {
          g.lineStyle(2, streg, 1);
          g.strokePath();
        }
      };
      flade(a, e, -B, B, 0x6f747c, INK);
      // Midterstriben.
      for (let u = a + 0.9; u < e - 0.9; u += 0.5) flade(u, u + 0.25, -0.03, 0.03, 0xffffff);
      // Tærskelstriber i begge ender.
      for (const u0 of [a + 0.12, e - 0.42]) {
        for (let v = -B + 0.08; v < B - 0.1; v += 0.12) flade(u0, u0 + 0.3, v, v + 0.06, 0xffffff);
      }
      // Vindposen ved siden af banens start, på den side, flyene ikke flyver.
      const fod = pkt(0.4, -(B + 0.3) * b.side);
      g.lineStyle(3, INK, 1);
      g.lineBetween(fod.x, fod.y, fod.x, fod.y - 34);
      g.lineStyle(1.6, 0xf4f1ea, 1);
      g.lineBetween(fod.x, fod.y, fod.x, fod.y - 34);
      for (let i = 0; i < 3; i++) {
        g.fillStyle(i % 2 ? 0xffffff : 0xff7a1a, 1);
        g.lineStyle(1.4, INK, 1);
        g.fillRect(fod.x + 2 + i * 7, fod.y - 34 + i * 0.8, 7, 8 - i * 1.4);
        g.strokeRect(fod.x + 2 + i * 7, fod.y - 34 + i * 0.8, 7, 8 - i * 1.4);
      }
    }
  }

  /** Alle flyene på banerne: to pr. bane, en halv runde fra hinanden. */
  static alleFly(baner: readonly Landingsbane[], tid: number, omgang: number): FlyPunkt[] {
    return baner.flatMap((b, j) => [0, 1].map((i) => flyPunkt(b, tid + (i * omgang) / 2 + j * 7)));
  }

  /** Tegn flyene (hvert billede). */
  tegnFly(fly: readonly FlyPunkt[], dt: number): void {
    this.tid += dt;
    while (this.fly.length < fly.length) this.fly.push(this.scene.add.graphics().setScale(SKALA));
    while (this.fly.length > fly.length) this.fly.pop()!.destroy();
    fly.forEach((p, i) => {
      const g = this.fly[i];
      g.clear();
      g.setDepth(p.iLuften ? LUFT_DYBDE + p.y + p.x : vognDybde(p.x, p.y));
      const propel = p.motor ? (Math.floor(this.tid * 30 + i) % 2 ? 0.3 : 0.06) : 0.24;
      const [krop, vinge] = FARVER[i % FARVER.length];
      const kasser = flyTegning(krop, vinge, propel).map((k) => ({ ...k, z0: k.z0 + p.z, z1: k.z1 + p.z }));
      tegnKasser(g, p.x, p.y, p.rx, p.ry, kasser, { laengde: 0.6 * STR, bredde: 0.5 * STR });
    });
  }

  fjern(): void {
    this.bane.destroy();
    for (const g of this.fly) g.destroy();
    this.fly.length = 0;
  }
}
