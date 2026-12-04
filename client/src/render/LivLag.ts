/**
 * Dyrene og bådene på kortet (core/liv.ts). De er kasser set skråt oppefra (kasser.ts), som togets vogne og bilerne,
 * så de kan vende i alle retninger. Dyrene vugger, når de går, og hopper, når man trykker på dem. Bådene vugger på
 * bølgerne, og motorbåden har et hvidt kølvand.
 */
import Phaser from 'phaser';
import { erBaad, HOP, type Art, type Liv, type Vaesen } from '../core/liv';
import { vognDybde } from './dybde';
import { tileToScreen } from './iso';
import { tegnKasser, type Kasse } from './kasser';
import { SKALA } from './tegninger';

const SORT = 0x2b2420;
const HVID = 0xf4f1ea;
const RUDE = 0x9fd8f5;


/** Fire ben: foran og bagved, i hver side. */
const ben = (frem: number, side: number, hoejde: number, farve: number, tyk = 0.05): Kasse[] =>
  [frem, -frem].flatMap((f) => [side, -side].map((s) => ({ frem: f, side: s, laengde: tyk, bredde: tyk, z0: 0, z1: hoejde, farve })));

/**
 * Hvert dyr og hver båd som kasser. Næsen peger fremad (`frem` > 0). Hovedet er for sig, så det kan dreje om halsen
 * (`hals`, hvor langt fremme hovedet sidder på kroppen) og se efter toget. Hovedets `frem` er regnet fra halsen.
 */
export interface Tegning {
  krop: Kasse[];
  hoved: Kasse[];
  hals: number;
  skygge: { laengde: number; bredde: number };
}

const k = (frem: number, laengde: number, bredde: number, z0: number, z1: number, farve: number, ekstra: Partial<Kasse> = {}): Kasse => ({
  frem,
  laengde,
  bredde,
  z0,
  z1,
  farve,
  ...ekstra,
});
/** To ens kasser, en i hver side. */
const par = (frem: number, side: number, laengde: number, bredde: number, z0: number, z1: number, farve: number): Kasse[] =>
  [side, -side].map((s) => k(frem, laengde, bredde, z0, z1, farve, { side: s }));

export const TEGNING: Record<Art, Tegning> = {
  ko: {
    krop: [...ben(0.12, 0.07, 7, HVID), k(0, 0.36, 0.2, 7, 16, HVID), k(-0.06, 0.13, 0.12, 12, 16.4, SORT, { side: 0.045 }), k(0.08, 0.08, 0.08, 8, 13, SORT, { side: -0.065 }), k(-0.2, 0.03, 0.03, 8, 15, SORT)],
    hals: 0.18,
    hoved: [k(0.04, 0.1, 0.13, 12, 20, HVID), k(0.105, 0.04, 0.11, 12, 16, 0xf2a7b5), ...par(0.02, 0.075, 0.03, 0.03, 20, 23, 0xe9dcc0)],
    skygge: { laengde: 0.44, bredde: 0.24 },
  },
  gris: {
    krop: [...ben(0.1, 0.06, 4, 0xe98a9d), k(0, 0.32, 0.2, 4, 12, 0xf6a9b8), k(-0.17, 0.03, 0.04, 9, 12, 0xe98a9d)],
    hals: 0.15,
    hoved: [k(0.04, 0.08, 0.15, 6, 13, 0xf6a9b8), k(0.09, 0.03, 0.08, 7, 10, 0xe98a9d), ...par(0.02, 0.05, 0.03, 0.04, 13, 16, 0xe98a9d)],
    skygge: { laengde: 0.36, bredde: 0.22 },
  },
  faar: {
    krop: [...ben(0.1, 0.07, 5, SORT, 0.04), k(0, 0.32, 0.25, 5, 14, 0xfbf9f3, { top: 0xffffff })],
    hals: 0.15,
    hoved: [k(0.05, 0.09, 0.11, 8, 16, 0x3a3330), ...par(0.02, 0.07, 0.04, 0.04, 12, 14, 0x3a3330)],
    skygge: { laengde: 0.36, bredde: 0.27 },
  },
  hest: {
    krop: [...ben(0.14, 0.06, 10, 0x6b3f20, 0.045), k(0, 0.42, 0.17, 10, 18, 0xa8642f), k(-0.23, 0.04, 0.04, 7, 17, 0x4a2c16)],
    hals: 0.19,
    hoved: [k(0, 0.08, 0.1, 15, 27, 0xa8642f), k(-0.03, 0.03, 0.04, 17, 28, 0x4a2c16), k(0.07, 0.12, 0.09, 21, 27, 0xa8642f)],
    skygge: { laengde: 0.5, bredde: 0.2 },
  },
  ged: {
    krop: [...ben(0.1, 0.06, 7, 0x8a7a66, 0.04), k(0, 0.3, 0.17, 7, 15, 0xe6dccb), k(-0.16, 0.03, 0.04, 13, 17, 0xe6dccb)],
    hals: 0.15,
    hoved: [k(0.03, 0.07, 0.09, 13, 21, 0xe6dccb), k(0.05, 0.03, 0.03, 9, 13, 0x8a7a66), ...par(-0.01, 0.03, 0.03, 0.02, 21, 26, 0x8a7a66)],
    skygge: { laengde: 0.34, bredde: 0.2 },
  },
  hoene: {
    krop: [...par(0, 0.03, 0.02, 0.02, 0, 4, 0xffa62b), k(0, 0.16, 0.12, 4, 10, 0xc9542e), k(-0.08, 0.05, 0.08, 8, 14, 0x3a3330)],
    hals: 0.07,
    hoved: [k(0.01, 0.06, 0.06, 10, 16, 0xc9542e), k(0.005, 0.04, 0.02, 16, 19, 0xe8483d), k(0.05, 0.03, 0.02, 12, 14, 0xffd23f)],
    skygge: { laengde: 0.18, bredde: 0.14 },
  },
  and: {
    krop: [k(0, 0.2, 0.13, 1, 7, HVID), k(-0.1, 0.04, 0.07, 5, 9, HVID)],
    hals: 0.07,
    hoved: [k(0.01, 0.07, 0.07, 7, 13, 0x2f8a3a), k(0.065, 0.05, 0.04, 8.5, 10.5, 0xffa62b)],
    skygge: { laengde: 0.22, bredde: 0.14 },
  },
  kanin: {
    krop: [k(0, 0.18, 0.13, 0, 8, 0xc8b6a0), k(-0.1, 0.04, 0.06, 4, 8, 0xffffff)],
    hals: 0.08,
    hoved: [k(0.02, 0.08, 0.09, 5, 12, 0xc8b6a0), ...par(-0.01, 0.025, 0.025, 0.02, 12, 21, 0xc8b6a0), k(0.065, 0.015, 0.03, 8, 10, 0xf2a7b5)],
    skygge: { laengde: 0.2, bredde: 0.15 },
  },
  hund: {
    krop: [...ben(0.08, 0.05, 5, 0xb07a45, 0.04), k(0, 0.28, 0.14, 5, 12, 0xd99a5b), k(-0.17, 0.04, 0.03, 10, 16, 0xd99a5b)],
    hals: 0.13,
    hoved: [k(0.03, 0.09, 0.11, 10, 18, 0xd99a5b), k(0.09, 0.05, 0.06, 11, 14, 0xd99a5b), k(0.12, 0.015, 0.03, 13, 15, SORT), ...par(0, 0.06, 0.04, 0.02, 12, 18, 0x8a5a30)],
    skygge: { laengde: 0.32, bredde: 0.18 },
  },
  trex: {
    krop: [
      ...par(-0.04, 0.07, 0.08, 0.06, 0, 14, 0x3f8f3a),
      k(-0.28, 0.22, 0.07, 12, 18, 0x5cb848),
      k(-0.02, 0.3, 0.2, 12, 26, 0x5cb848),
      k(0.12, 0.1, 0.15, 22, 32, 0x5cb848),
      ...par(0.12, 0.09, 0.06, 0.03, 19, 22, 0x3f8f3a),
    ],
    hals: 0.16,
    hoved: [k(0.06, 0.18, 0.15, 28, 38, 0x5cb848), k(0.11, 0.1, 0.14, 26, 29, 0xffffff), k(0.08, 0.04, 0.155, 34, 36, SORT)],
    skygge: { laengde: 0.6, bredde: 0.24 },
  },
  triceratops: {
    krop: [...ben(0.12, 0.08, 7, 0xc4642b, 0.07), k(-0.28, 0.16, 0.06, 6, 11, 0xe58a3c), k(0, 0.38, 0.24, 6, 18, 0xe58a3c)],
    hals: 0.19,
    hoved: [
      k(0.01, 0.04, 0.3, 8, 24, 0xffd23f),
      k(0.07, 0.12, 0.15, 7, 16, 0xe58a3c),
      ...par(0.13, 0.05, 0.1, 0.025, 16, 18, 0xf4f1ea),
      k(0.15, 0.04, 0.025, 11, 15, 0xf4f1ea),
    ],
    skygge: { laengde: 0.62, bredde: 0.32 },
  },
  langhals: {
    krop: [...ben(0.12, 0.09, 12, 0x4f7fc4, 0.08), k(-0.32, 0.24, 0.06, 10, 15, 0x6a9be0), k(-0.02, 0.42, 0.26, 11, 26, 0x6a9be0), k(0.24, 0.07, 0.08, 20, 40, 0x6a9be0)],
    hals: 0.24,
    hoved: [k(0, 0.07, 0.08, 38, 50, 0x6a9be0), k(0.06, 0.14, 0.1, 46, 54, 0x6a9be0)],
    skygge: { laengde: 0.7, bredde: 0.3 },
  },
  stegosaurus: {
    krop: [
      ...ben(0.12, 0.08, 7, 0x6c8f3a, 0.07),
      k(-0.3, 0.2, 0.06, 6, 11, 0x8bb34a),
      k(-0.39, 0.03, 0.08, 10, 13, 0xf4f1ea, { side: 0.04 }),
      k(0, 0.4, 0.22, 7, 19, 0x8bb34a),
      ...[-0.14, -0.04, 0.06, 0.15].map((f, i) => k(f, 0.07, 0.02, 19, i % 3 === 0 ? 25 : 29, 0xe8483d)),
    ],
    hals: 0.2,
    hoved: [k(0.05, 0.1, 0.09, 7, 13, 0x8bb34a)],
    skygge: { laengde: 0.66, bredde: 0.28 },
  },
  sejlbaad: {
    krop: [
      k(0, 0.6, 0.26, 0, 6, HVID, { top: 0xb88752 }),
      k(0.32, 0.05, 0.12, 1, 6, HVID, { top: 0xb88752 }),
      k(0.04, 0.03, 0.03, 6, 40, 0x6b4a2b),
      k(-0.08, 0.2, 0.015, 10, 37, 0xffffff),
      k(0.04, 0.07, 0.012, 34, 40, 0xe8483d),
    ],
    hals: 0,
    hoved: [],
    skygge: { laengde: 0.64, bredde: 0.3 },
  },
  motorbaad: {
    krop: [
      k(0, 0.52, 0.24, 0, 7, 0xe8483d, { top: HVID }),
      k(0.28, 0.06, 0.12, 1, 7, 0xe8483d, { top: HVID }),
      k(-0.05, 0.18, 0.18, 7, 14, RUDE, { top: HVID }),
      k(-0.25, 0.04, 0.08, 2, 9, 0x3a3330),
    ],
    hals: 0,
    hoved: [],
    skygge: { laengde: 0.6, bredde: 0.28 },
  },
};

/**
 * Hvor meget større dyrene tegnes end kasserne ovenfor, så børnene kan se dem ved siden af toget. Stregen bliver
 * tyndere, så de små dele (ben, ører) ikke bliver sorte.
 */
const STR: Record<Art, number> = {
  ko: 1.6,
  gris: 1.7,
  faar: 1.7,
  hest: 1.5,
  ged: 1.7,
  hoene: 2,
  and: 1.9,
  kanin: 2,
  hund: 1.8,
  trex: 1.9,
  triceratops: 1.8,
  langhals: 1.5,
  stegosaurus: 1.8,
  sejlbaad: 1.4,
  motorbaad: 1.4,
};
const STREG = 1.1;

/** Gør kasserne `f` gange større og løft dem `h` pixel. */
const skaler = (kasser: Kasse[], f: number, h: number): Kasse[] =>
  kasser.map((k) => ({
    ...k,
    frem: k.frem * f,
    side: (k.side ?? 0) * f,
    laengde: k.laengde * f,
    bredde: k.bredde * f,
    z0: k.z0 * f + h,
    z1: k.z1 * f + h,
    streg: STREG,
  }));

export class LivLag {
  private readonly g = new Map<number, Phaser.GameObjects.Graphics>();
  private tid = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** Tegn alle (hvert billede). */
  tegn(liv: Liv, dt: number, iVand: (x: number, y: number) => boolean): void {
    this.tid += dt;
    const findes = new Set(liv.vaesner.map((v) => v.id));
    for (const [id, g] of this.g) {
      if (findes.has(id)) continue;
      g.destroy();
      this.g.delete(id);
    }
    for (const v of liv.vaesner) this.vaesen(v, iVand(v.x, v.y));
  }

  private vaesen(v: Vaesen, iVand: boolean): void {
    let g = this.g.get(v.id);
    if (!g) {
      g = this.scene.add.graphics().setScale(SKALA);
      this.g.set(v.id, g);
    }
    g.clear();
    g.setDepth(vognDybde(v.x, v.y));
    const hop = v.hop > 0 ? Math.sin((Math.PI * (HOP - v.hop)) / HOP) : 0;
    let h = 0;
    if (erBaad(v.art)) {
      // Bådene vugger på bølgerne, og et tryk får dem til at gynge.
      h = Math.sin(this.tid * 2.2 + v.id) * 1.2 + hop * 5;
      this.boelger(g, v);
    } else {
      // Et dyr vugger, når det går, og hopper, når man trykker. En and på vandet svømmer (ingen ben at stå på).
      h = Math.abs(Math.sin(v.gaaet * 9)) * 1.5 + hop * 14;
      if (iVand && v.art === 'and') {
        h = Math.sin(this.tid * 2 + v.id) * 0.6 - 2;
        this.ringe(g, v);
      }
    }
    const t = TEGNING[v.art];
    const f = STR[v.art];
    const krop = () => tegnKasser(g, v.x, v.y, v.rx, v.ry, skaler(t.krop, f, h), { laengde: t.skygge.laengde * f, bredde: t.skygge.bredde * f });
    const hoved = () => {
      if (t.hoved.length === 0) return;
      // Hovedet drejer om halsen: den sidder `hals` fremme på kroppen.
      const hx = v.x + v.rx * t.hals * f;
      const hy = v.y + v.ry * t.hals * f;
      tegnKasser(g, hx, hy, v.hx, v.hy, skaler(t.hoved, f, h), { laengde: 0, bredde: 0 });
    };
    // Det, der er længst tilbage på skærmen, tegnes først: vender hovedet væk fra os, tegnes det før kroppen.
    const hovedBag = v.rx + v.ry < -0.2 && v.hx + v.hy < 0;
    if (hovedBag) {
      hoved();
      krop();
    } else {
      krop();
      hoved();
    }
  }

  /** Hvide bølger om båden, og et kølvand bag motorbåden, når den sejler. */
  private boelger(g: Phaser.GameObjects.Graphics, v: Vaesen): void {
    const sejler = !!v.maal;
    const n = v.art === 'motorbaad' && sejler ? 4 : 0;
    g.lineStyle(2, 0xffffff, 0.75);
    for (let i = 1; i <= n; i++) {
      const bag = 0.25 + i * 0.13;
      const bred = 0.08 + i * 0.05;
      const a = tileToScreen(v.x - v.rx * bag - v.ry * bred, v.y - v.ry * bag + v.rx * bred);
      const b = tileToScreen(v.x - v.rx * bag + v.ry * bred, v.y - v.ry * bag - v.rx * bred);
      const m = tileToScreen(v.x - v.rx * (bag - 0.06), v.y - v.ry * (bag - 0.06));
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(m.x, m.y);
      g.lineTo(b.x, b.y);
      g.strokePath();
    }
    const p = tileToScreen(v.x, v.y);
    const r = 20 + Math.sin(this.tid * 3 + v.id) * 2;
    g.lineStyle(1.6, 0xffffff, 0.5);
    g.strokeEllipse(p.x, p.y, r * 1.6, r * 0.7);
  }

  /** Små ringe i vandet om anden. */
  private ringe(g: Phaser.GameObjects.Graphics, v: Vaesen): void {
    const p = tileToScreen(v.x, v.y);
    const f = (this.tid * 0.8 + v.id * 0.37) % 1;
    g.lineStyle(1.4, 0xffffff, 0.6 * (1 - f));
    g.strokeEllipse(p.x, p.y + 1, 14 + f * 18, (14 + f * 18) / 2);
  }

  /** Det væsen, et punkt i verden (designets pixel) rammer inden for `maks` pixel, eller null. */
  ramt(liv: Liv, wx: number, wy: number, maks: number): Vaesen | null {
    let bedst: Vaesen | null = null;
    let afstand = maks;
    for (const v of liv.vaesner) {
      const p = tileToScreen(v.x, v.y);
      // Midten af kroppen sidder lidt over jorden (sejlet endnu højere).
      const d = Math.min(Math.hypot(p.x - wx, p.y - 8 - wy), erBaad(v.art) ? Math.hypot(p.x - wx, p.y - 24 - wy) : Infinity);
      if (d < afstand) {
        afstand = d;
        bedst = v;
      }
    }
    return bedst;
  }

  fjern(): void {
    for (const g of this.g.values()) g.destroy();
    this.g.clear();
  }
}
