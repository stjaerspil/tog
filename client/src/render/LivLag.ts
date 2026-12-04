/**
 * Dyrene og bådene på kortet (core/liv.ts).
 *
 * Dyrene er billeder: hvert dyr er formet som en 3D-figur med pels, skæl, lys og skygge og tegnet på forhånd fra 16
 * retninger med hovedet i tre stillinger (tools/tegn-dyr.mjs, client/public/dyr/). Her vælges bare den ramme, der
 * passer til, hvor dyret vender, og hvor det ser hen. Et dyrs ark hentes først, når dyret er på kortet eller vælges
 * i kataloget. Dyrene vugger, når de går, og hopper, når man trykker på dem.
 *
 * Bådene er kasser set skråt oppefra (kasser.ts). De vugger på bølgerne, og motorbåden har et hvidt kølvand.
 */
import Phaser from 'phaser';
import { erBaad, HOP, type Art, type Liv, type Vaesen } from '../core/liv';
import { DYRMAAL, hoved, ramme, retning, RETNINGER, udsnit, type Hoved } from './dyrRammer';
import { vognDybde } from './dybde';
import { tileToScreen } from './iso';
import { tegnKasser, type Kasse } from './kasser';
import { SKALA } from './tegninger';

const HVID = 0xf4f1ea;
const RUDE = 0x9fd8f5;


/** En båd som kasser. Stævnen peger fremad (`frem` > 0). */
export interface Tegning {
  krop: Kasse[];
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
export const TEGNING: Record<string, Tegning> = {
  sejlbaad: {
    krop: [
      k(0, 0.6, 0.26, 0, 6, HVID, { top: 0xb88752 }),
      k(0.32, 0.05, 0.12, 1, 6, HVID, { top: 0xb88752 }),
      k(0.04, 0.03, 0.03, 6, 40, 0x6b4a2b),
      k(-0.08, 0.2, 0.015, 10, 37, 0xffffff),
      k(0.04, 0.07, 0.012, 34, 40, 0xe8483d),
    ],
    skygge: { laengde: 0.64, bredde: 0.3 },
  },
  motorbaad: {
    krop: [
      k(0, 0.52, 0.24, 0, 7, 0xe8483d, { top: HVID }),
      k(0.28, 0.06, 0.12, 1, 7, 0xe8483d, { top: HVID }),
      k(-0.05, 0.18, 0.18, 7, 14, RUDE, { top: HVID }),
      k(-0.25, 0.04, 0.08, 2, 9, 0x3a3330),
    ],
    skygge: { laengde: 0.6, bredde: 0.28 },
  },
};

/** Hvor meget større bådene tegnes end kasserne ovenfor, så børnene kan se dem ved siden af toget. */
const STR = 1.4;
const STREG = 1.1;

/** Så dybt ligger anden i vandet (punkter i verden). */
const SVOEM = 3;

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

/** Et dyrs to billeder: skyggen på jorden og dyret selv. */
interface Billeder {
  skygge: Phaser.GameObjects.Image;
  krop: Phaser.GameObjects.Image;
  hoved: Hoved;
}

const ark = (art: Art) => `dyr-${art}`;
const skyggeark = (art: Art) => `dyr-${art}-skygge`;

export class LivLag {
  private readonly g = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly billeder = new Map<number, Billeder>();
  /** De ark, der er bedt om (de ligger på grafikkortet, når teksturen findes). */
  private readonly bedtOm = new Set<Art>();
  private tid = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /**
   * Er dyrets billedark klar? Ellers hentes det (første gang dyret vælges eller står på kortet), og dyret dukker op,
   * når arket er her.
   */
  hent(art: Art): boolean {
    if (erBaad(art)) return true;
    const t = this.scene.textures;
    if (t.exists(ark(art)) && t.exists(skyggeark(art))) return true;
    if (this.bedtOm.has(art)) return false;
    this.bedtOm.add(art);
    const m = DYRMAAL[art];
    const base = `${import.meta.env.BASE_URL}dyr/`;
    for (const [navn, fil, maal, antal] of [
      [ark(art), `${art}.webp`, m, RETNINGER * 3],
      [skyggeark(art), `${art}-skygge.webp`, m.skygge, RETNINGER],
    ] as const) {
      this.scene.load.once(`filecomplete-image-${navn}`, () => {
        const tekstur = t.get(navn);
        for (let i = 0; i < antal; i++) {
          const u = udsnit(maal, i);
          tekstur.add(i, 0, u.x, u.y, u.w, u.h);
        }
      });
      this.scene.load.image(navn, base + fil);
    }
    this.scene.load.start();
    return false;
  }

  /** Hvor mange dyr der vises med deres billede lige nu (til tests). */
  get antalBilleder(): number {
    return this.billeder.size;
  }

  /** Tegn alle (hvert billede). */
  tegn(liv: Liv, dt: number, iVand: (x: number, y: number) => boolean, underBro: (x: number, y: number) => boolean = () => false): void {
    this.tid += dt;
    const findes = new Set(liv.vaesner.map((v) => v.id));
    for (const [id, g] of this.g) {
      if (findes.has(id)) continue;
      g.destroy();
      this.g.delete(id);
    }
    for (const [id, b] of this.billeder) {
      if (findes.has(id)) continue;
      b.krop.destroy();
      b.skygge.destroy();
      this.billeder.delete(id);
    }
    for (const v of liv.vaesner) {
      // En båd under en højbro ses ikke (den sejler under broen).
      if (erBaad(v.art)) this.baad(v, underBro(v.x, v.y));
      else this.dyr(v, iVand(v.x, v.y));
    }
  }

  private grafik(v: Vaesen): Phaser.GameObjects.Graphics {
    let g = this.g.get(v.id);
    if (!g) {
      g = this.scene.add.graphics().setScale(SKALA);
      this.g.set(v.id, g);
    }
    g.clear();
    g.setDepth(vognDybde(v.x, v.y));
    return g;
  }

  private baad(v: Vaesen, skjult: boolean): void {
    const g = this.grafik(v);
    g.setVisible(!skjult);
    if (skjult) return;
    const hop = v.hop > 0 ? Math.sin((Math.PI * (HOP - v.hop)) / HOP) : 0;
    // Bådene vugger på bølgerne, og et tryk får dem til at gynge.
    const h = Math.sin(this.tid * 2.2 + v.id) * 1.2 + hop * 5;
    this.boelger(g, v);
    const t = TEGNING[v.art];
    tegnKasser(g, v.x, v.y, v.rx, v.ry, skaler(t.krop, STR, h), { laengde: t.skygge.laengde * STR, bredde: t.skygge.bredde * STR });
  }

  private dyr(v: Vaesen, iVand: boolean): void {
    if (!this.hent(v.art)) return;
    const m = DYRMAAL[v.art];
    let b = this.billeder.get(v.id);
    if (!b) {
      b = {
        skygge: this.scene.add.image(0, 0, skyggeark(v.art), 0).setOrigin(m.skygge.ax / m.skygge.w, m.skygge.ay / m.skygge.h).setScale(SKALA / m.skygge.skala),
        krop: this.scene.add.image(0, 0, ark(v.art), 0).setOrigin(m.ax / m.w, m.ay / m.h).setScale(SKALA / m.skala),
        hoved: 1,
      };
      this.billeder.set(v.id, b);
    }
    const hop = v.hop > 0 ? Math.sin((Math.PI * (HOP - v.hop)) / HOP) : 0;
    // Et dyr vugger, når det går, og hopper, når man trykker.
    let h = Math.abs(Math.sin(v.gaaet * 9)) * 1.5 + hop * 14;
    // En and på vandet svømmer: den ligger lidt nede i vandet, så benene ikke ses, og laver ringe.
    const svoemmer = iVand && v.art === 'and';
    if (svoemmer) {
      h = Math.sin(this.tid * 2 + v.id) * 0.6 - SVOEM;
      this.ringe(this.grafik(v), v);
    } else if (this.g.has(v.id)) {
      this.g.get(v.id)!.destroy();
      this.g.delete(v.id);
    }
    const p = tileToScreen(v.x, v.y);
    const ret = retning(v.rx, v.ry);
    b.hoved = hoved(v.rx, v.ry, v.hx, v.hy, b.hoved);
    const dybde = vognDybde(v.x, v.y);
    b.skygge.setVisible(!svoemmer).setFrame(ret).setPosition(p.x * SKALA, p.y * SKALA).setDepth(dybde - 0.0001);
    // Skyggen bliver mindre og lysere, når dyret hopper.
    b.skygge.setAlpha(1 - hop * 0.45).setScale((SKALA / m.skygge.skala) * (1 - hop * 0.12));
    b.krop.setFrame(ramme(ret, b.hoved)).setPosition(p.x * SKALA, (p.y - h) * SKALA).setDepth(dybde);
    if (svoemmer) b.krop.setCrop(0, 0, m.w, m.ay - SVOEM * m.skala);
    else if (b.krop.isCropped) b.krop.setCrop();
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
      // Midten af kroppen sidder lidt over jorden (sejlet og de høje dyrs hoveder endnu højere).
      const top = erBaad(v.art) ? 24 : Math.max(8, (DYRMAAL[v.art].ay / DYRMAAL[v.art].skala) * 0.6);
      const d = Math.min(Math.hypot(p.x - wx, p.y - 8 - wy), Math.hypot(p.x - wx, p.y - top - wy));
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
    for (const b of this.billeder.values()) {
      b.krop.destroy();
      b.skygge.destroy();
    }
    this.billeder.clear();
  }
}
