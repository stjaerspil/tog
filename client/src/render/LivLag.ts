/**
 * Dyr, både, landingsbaner og fly på kortet.
 *
 * Dyr, både og fly er små kasser set skråt oppefra (kasser.ts), som togets vogne, så de drejer pænt i alle retninger.
 * Hvert væsen har sin egen Graphics med sin egen dybde, så det kan stå både foran og bag træer og tog. Et fly i luften
 * ligger over alt andet, og dets skygge glider hen over jorden under det.
 * Landingsbanerne er flade og ligger på jorden som sporet.
 */
import Phaser from 'phaser';
import type { Slags, Vaesen } from '../core/liv';
import { HALV, type Bane, type Fly } from '../core/lufthavn';
import { tileToScreen } from './iso';
import { tegnKasser, polygon, type Kasse } from './kasser';
import { vognDybde } from './dybde';
import { SKALA } from './tegninger';

const INK = 0x2b2420;
/** Over alt andet på kortet (fly i luften). */
const LUFT_DYBDE = 1e6;

const ben = (frem: number, side: number, hoejde: number, farve: number, tyk = 0.06): Kasse => ({ frem, side, laengde: tyk, bredde: tyk, z0: 0, z1: hoejde, farve });
const fireBen = (f: number, s: number, h: number, farve: number, tyk?: number): Kasse[] => [
  ben(f, s, h, farve, tyk),
  ben(f, -s, h, farve, tyk),
  ben(-f, s, h, farve, tyk),
  ben(-f, -s, h, farve, tyk),
];

/** Tegningerne: kasser og skyggens størrelse. */
const FIGUR: Record<Slags, { kasser: Kasse[]; skygge: { laengde: number; bredde: number } }> = {
  ko: {
    kasser: [
      ...fireBen(0.15, 0.08, 7, 0x3a3330),
      { frem: 0, laengde: 0.46, bredde: 0.24, z0: 7, z1: 16, farve: 0xfaf7f0 },
      { frem: -0.06, side: 0.03, laengde: 0.16, bredde: 0.2, z0: 16, z1: 17, farve: 0x2b2420 },
      { frem: 0.27, laengde: 0.13, bredde: 0.15, z0: 12, z1: 21, farve: 0x2b2420 },
      { frem: 0.34, laengde: 0.04, bredde: 0.12, z0: 12, z1: 16, farve: 0xf4a3b4 },
      { frem: 0.24, laengde: 0.04, bredde: 0.24, z0: 20, z1: 22, farve: 0xd9d2c4 },
    ],
    skygge: { laengde: 0.55, bredde: 0.3 },
  },
  gris: {
    kasser: [
      ...fireBen(0.1, 0.07, 4, 0xe58aa0),
      { frem: 0, laengde: 0.34, bredde: 0.2, z0: 4, z1: 12, farve: 0xf6b3c2 },
      { frem: 0.2, laengde: 0.09, bredde: 0.15, z0: 6, z1: 13, farve: 0xf6b3c2 },
      { frem: 0.26, laengde: 0.04, bredde: 0.08, z0: 7, z1: 10, farve: 0xe58aa0 },
      { frem: -0.18, laengde: 0.03, bredde: 0.03, z0: 10, z1: 13, farve: 0xe58aa0 },
    ],
    skygge: { laengde: 0.4, bredde: 0.24 },
  },
  faar: {
    kasser: [
      ...fireBen(0.1, 0.07, 5, 0x2b2420),
      { frem: 0, laengde: 0.34, bredde: 0.26, z0: 5, z1: 15, farve: 0xf3ede0, top: 0xfffdf6 },
      { frem: 0.21, laengde: 0.1, bredde: 0.11, z0: 9, z1: 16, farve: 0x2b2420 },
    ],
    skygge: { laengde: 0.4, bredde: 0.3 },
  },
  hest: {
    kasser: [
      ...fireBen(0.16, 0.06, 10, 0x5b3a1e, 0.05),
      { frem: 0, laengde: 0.46, bredde: 0.17, z0: 10, z1: 19, farve: 0x9a6236 },
      { frem: 0.24, laengde: 0.1, bredde: 0.1, z0: 15, z1: 27, farve: 0x9a6236 },
      { frem: 0.32, laengde: 0.12, bredde: 0.09, z0: 21, z1: 27, farve: 0x9a6236 },
      { frem: 0.2, laengde: 0.05, bredde: 0.05, z0: 19, z1: 29, farve: 0x2b2420 },
      { frem: -0.25, laengde: 0.05, bredde: 0.05, z0: 9, z1: 18, farve: 0x2b2420 },
    ],
    skygge: { laengde: 0.55, bredde: 0.22 },
  },
  hoene: {
    kasser: [
      ...fireBen(0, 0.03, 3, 0xf2a93b, 0.03).slice(0, 2),
      { frem: 0, laengde: 0.17, bredde: 0.11, z0: 3, z1: 9, farve: 0xfdfaf2 },
      { frem: -0.08, laengde: 0.05, bredde: 0.08, z0: 7, z1: 12, farve: 0xfdfaf2 },
      { frem: 0.08, laengde: 0.07, bredde: 0.07, z0: 8, z1: 14, farve: 0xfdfaf2 },
      { frem: 0.08, laengde: 0.06, bredde: 0.025, z0: 14, z1: 17, farve: 0xe8483d },
      { frem: 0.13, laengde: 0.04, bredde: 0.03, z0: 10, z1: 12, farve: 0xf2a93b },
    ],
    skygge: { laengde: 0.2, bredde: 0.14 },
  },
  and: {
    kasser: [
      { frem: 0, laengde: 0.2, bredde: 0.13, z0: 0, z1: 6, farve: 0xffd23f },
      { frem: -0.09, laengde: 0.05, bredde: 0.08, z0: 4, z1: 8, farve: 0xffd23f },
      { frem: 0.08, laengde: 0.08, bredde: 0.08, z0: 6, z1: 13, farve: 0xffd23f },
      { frem: 0.14, laengde: 0.05, bredde: 0.05, z0: 8, z1: 10, farve: 0xf28c28 },
    ],
    skygge: { laengde: 0.24, bredde: 0.16 },
  },
  sejlbaad: {
    kasser: [
      { frem: 0, laengde: 0.6, bredde: 0.24, z0: -1, z1: 6, farve: 0xfaf7f0, top: 0xc58a4f },
      { frem: 0.3, laengde: 0.08, bredde: 0.12, z0: 0, z1: 6, farve: 0xfaf7f0 },
      { frem: 0, laengde: 0.6, bredde: 0.25, z0: -1, z1: 2, farve: 0x2f6fd6 },
      { frem: 0.06, laengde: 0.03, bredde: 0.03, z0: 6, z1: 46, farve: 0x8a5a33 },
    ],
    skygge: { laengde: 0.66, bredde: 0.3 },
  },
  motorbaad: {
    kasser: [
      { frem: 0, laengde: 0.56, bredde: 0.24, z0: -1, z1: 6, farve: 0xe8483d, top: 0xfaf7f0 },
      { frem: 0.29, laengde: 0.08, bredde: 0.12, z0: 0, z1: 6, farve: 0xe8483d },
      { frem: -0.06, laengde: 0.2, bredde: 0.18, z0: 6, z1: 14, farve: 0xfaf7f0 },
      { frem: 0.05, laengde: 0.03, bredde: 0.17, z0: 9, z1: 14, farve: 0x8fd3f5 },
      { frem: -0.3, laengde: 0.05, bredde: 0.08, z0: 0, z1: 8, farve: 0x3a3330 },
    ],
    skygge: { laengde: 0.6, bredde: 0.3 },
  },
};

/** Figurerne er tegnet i lille målestok og forstørres, så små fingre kan ramme dem, og børn kan se dem. */
const STOR = (s: Slags) => (s === 'sejlbaad' || s === 'motorbaad' ? 1.3 : s === 'hoene' || s === 'and' ? 1.8 : 1.55);
const skaler = (k: Kasse, f: number): Kasse => ({
  ...k,
  frem: k.frem * f,
  laengde: k.laengde * f,
  bredde: k.bredde * f,
  side: (k.side ?? 0) * f,
  z0: k.z0 * f,
  z1: k.z1 * f,
});

const FLY_FARVE = [0xe8483d, 0x2f6fd6, 0x5cb848, 0xffd23f, 0x9b5de5, 0xf28c28];

/** Flyet: en hvid krop med farvede vinger og haleror, et vindue foran og en propel. */
function flyKasser(farve: number, z: number, propel: number): Kasse[] {
  const hjul = z < 1 ? 5 : 0;
  const op = (k: Kasse): Kasse => ({ ...k, z0: k.z0 + z + hjul, z1: k.z1 + z + hjul });
  return [
    ...(z < 1 ? [ben(0.18, 0, 5, 0x3a3330, 0.05), ben(-0.05, 0.14, 5, 0x3a3330, 0.05), ben(-0.05, -0.14, 5, 0x3a3330, 0.05)].map((b) => ({ ...b, z1: 5 })) : []),
    ...[
      { frem: 0, laengde: 0.82, bredde: 0.15, z0: 0, z1: 11, farve: 0xfaf7f0 },
      { frem: 0.04, laengde: 0.22, bredde: 0.98, z0: 5, z1: 8, farve },
      { frem: -0.34, laengde: 0.12, bredde: 0.38, z0: 8, z1: 10, farve },
      { frem: -0.35, laengde: 0.13, bredde: 0.03, z0: 11, z1: 24, farve },
      { frem: 0.24, laengde: 0.12, bredde: 0.13, z0: 11, z1: 13, farve: 0x8fd3f5 },
      { frem: 0.42, laengde: 0.03, bredde: 0.04 + 0.3 * Math.abs(Math.sin(propel)), z0: 3, z1: 8, farve: 0x3a3330 },
    ].map(op),
  ];
}

export class LivLag {
  private readonly g: Phaser.GameObjects.Graphics[] = [];
  /** Landingsbanerne (flade, på jorden). */
  private readonly baner: Phaser.GameObjects.Graphics;
  private tid = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.baner = scene.add.graphics().setScale(SKALA).setDepth(0.8);
  }

  private graphics(i: number): Phaser.GameObjects.Graphics {
    while (this.g.length <= i) this.g.push(this.scene.add.graphics().setScale(SKALA));
    return this.g[i];
  }

  /** Tegn alle væsner og fly (hvert billede). */
  tegn(vaesner: readonly Vaesen[], fly: readonly Fly[], dt: number): void {
    this.tid += dt;
    let i = 0;
    for (const v of vaesner) {
      const g = this.graphics(i++);
      g.clear().setVisible(true);
      g.setDepth(vognDybde(v.x, v.y) - 0.05);
      const f = FIGUR[v.slags];
      // Et dyr vipper lidt op og ned, når det går, og hopper, når barnet trykker på det. En båd gynger.
      const hop = v.hop > 0 ? Math.sin((v.hop / 0.5) * Math.PI) * 14 : 0;
      const z = v.vand ? Math.sin(this.tid * 2.2 + v.hjem[0]) * 1.2 : (v.gaar ? Math.abs(Math.sin(v.gaaet * 14)) * 2 : 0) + hop;
      const st = STOR(v.slags);
      const kasser = f.kasser.map((k) => skaler({ ...k, z0: k.z0 + z / st, z1: k.z1 + z / st }, st));
      if (v.vand && v.gaar) this.koelvand(g, v);
      tegnKasser(g, v.x, v.y, v.rx, v.ry, kasser, { laengde: f.skygge.laengde * st, bredde: f.skygge.bredde * st });
      if (v.slags === 'sejlbaad') this.sejl(g, v, z, st);
    }
    fly.forEach((f, n) => {
      const g = this.graphics(i++);
      g.clear().setVisible(true);
      const p = f.pose;
      g.setDepth(p.z > 3 ? LUFT_DYBDE + p.z : vognDybde(p.x, p.y));
      const farve = FLY_FARVE[n % FLY_FARVE.length];
      const propel = f.tilstand === 'parkeret' ? 0.3 : this.tid * 40;
      tegnKasser(g, p.x, p.y, p.rx, p.ry, flyKasser(farve, p.z / 1.3, propel).map((k) => skaler(k, 1.3)), { laengde: 0.8 * Math.max(0.6, 1 - p.z / 300), bredde: 0.9 * Math.max(0.6, 1 - p.z / 300) });
    });
    for (let j = i; j < this.g.length; j++) this.g[j].clear().setVisible(false);
  }

  /** Sejlet: en hvid trekant fra masten bagud. */
  private sejl(g: Phaser.GameObjects.Graphics, v: Vaesen, z: number, st: number): void {
    const p = (frem: number, h: number) => {
      const s = tileToScreen(v.x + v.rx * frem * st, v.y + v.ry * frem * st);
      return { x: s.x, y: s.y - h * st - z };
    };
    polygon(g, [p(0.07, 44), p(0.07, 9), p(-0.26, 9)], 0xffffff, INK, 1.6);
    polygon(g, [p(0.1, 40), p(0.1, 12), p(0.3, 10)], 0xffd23f, INK, 1.6);
  }

  /** Kølvandet: to hvide streger bag en båd, der sejler. */
  private koelvand(g: Phaser.GameObjects.Graphics, v: Vaesen): void {
    g.lineStyle(2.5, 0xffffff, 0.75);
    for (const s of [-1, 1]) {
      const a = tileToScreen(v.x - v.rx * 0.3 + -v.ry * 0.1 * s, v.y - v.ry * 0.3 + v.rx * 0.1 * s);
      const b = tileToScreen(v.x - v.rx * 0.75 + -v.ry * 0.3 * s, v.y - v.ry * 0.75 + v.rx * 0.3 * s);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /** Tegn landingsbanerne (kun når de ændres). */
  tegnBaner(baner: readonly Bane[]): void {
    const g = this.baner;
    g.clear();
    for (const b of baner) {
      const ux = b.retning === 'k' ? 1 : 0;
      const uy = 1 - ux;
      const hj = (l: number, s: number) => tileToScreen(b.k + ux * l - uy * s, b.r + uy * l + ux * s);
      // Pladserne til flyene ved enderne.
      for (const e of [-HALV, HALV]) {
        for (const s of [-1, 1]) {
          const m = { k: b.k + ux * e + uy * s, r: b.r + uy * e + ux * s };
          const q = [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]].map(([x, y]) => tileToScreen(m.k + x, m.r + y));
          polygon(g, q, 0xb9b4a8, INK, 1.5);
        }
      }
      // Asfalten.
      polygon(g, [hj(-HALV - 0.5, -0.42), hj(HALV + 0.5, -0.42), hj(HALV + 0.5, 0.42), hj(-HALV - 0.5, 0.42)], 0x55565c, INK, 2);
      // Hvide striber i hver ende og en stiplet midterlinje.
      for (const e of [-1, 1]) {
        for (let i = -2; i <= 2; i++) {
          const s = i * 0.14;
          const l0 = e * (HALV + 0.38);
          const l1 = e * (HALV + 0.08);
          const q = [hj(l0, s - 0.04), hj(l1, s - 0.04), hj(l1, s + 0.04), hj(l0, s + 0.04)];
          polygon(g, q, 0xffffff);
        }
      }
      for (let l = -HALV + 0.2; l < HALV - 0.1; l += 0.55) {
        const q = [hj(l, -0.025), hj(l + 0.3, -0.025), hj(l + 0.3, 0.025), hj(l, 0.025)];
        polygon(g, q, 0xffffff);
      }
      // Små lamper langs kanterne.
      for (let l = -HALV - 0.4; l <= HALV + 0.41; l += 0.8) {
        for (const s of [-0.46, 0.46]) {
          const p = hj(l, s);
          g.fillStyle(0xffd23f, 1);
          g.fillCircle(p.x, p.y, 2.6);
          g.lineStyle(1.2, INK, 1);
          g.strokeCircle(p.x, p.y, 2.6);
        }
      }
    }
  }

  fjern(): void {
    for (const g of this.g) g.destroy();
    this.g.length = 0;
    this.baner.destroy();
  }
}
