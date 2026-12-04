/**
 * Byerne, stationerne og passagererne på kortet (fase 2).
 *
 * Alt tegnes med Phasers Graphics som kasser set skråt oppefra, i samme stil som toget (tyk mørk kontur, flade
 * farver). Hver by har sin farve på tagene, flaget og stationen, og en passager bærer en ballon i farven på den by,
 * den skal til. Så kan børnene, der ikke kan læse, se, hvor den skal hen.
 */
import Phaser from 'phaser';
import { afstandTilBy, byMidte, byTern, STATION_AFSTAND, type By, type ByFarve } from '../core/byer';
import { DK, DR, type Spor } from '../core/spor';
import type { Passager, Passagerer, Slags, Station } from '../core/passagerer';
import { tileToScreen } from './iso';
import { SKALA } from './tegninger';
import { vognDybde } from './dybde';

const INK = 0x2b2420;

export const BY_FARVE: Record<ByFarve, number> = { roed: 0xe8483d, blaa: 0x2f6fd6, gul: 0xffd23f };

type P = { x: number; y: number };
/** Et punkt i ternenes tal i designets pixel, løftet `h` op. */
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

const moerk = (c: number, f: number) => Phaser.Display.Color.IntegerToColor(c).darken(f).color;

function polygon(g: Phaser.GameObjects.Graphics, pkt: P[], fyld: number, streg = INK, bredde = 1.6, alpha = 1): void {
  g.fillStyle(fyld, alpha);
  g.beginPath();
  g.moveTo(pkt[0].x, pkt[0].y);
  for (const p of pkt.slice(1)) g.lineTo(p.x, p.y);
  g.closePath();
  g.fillPath();
  if (bredde > 0) {
    g.lineStyle(bredde, streg, 1);
    g.strokePath();
  }
}

/** Et punkt i rummet: (x, y) i ternenes tal og z i pixel over jorden. */
type R = [number, number, number];
const fra = (pkt: R[]): P[] => pkt.map(([x, y, z]) => iso(x, y, z));

/**
 * En kasse på jorden med midten (x, y), halve sider ax og ay (tern), fra z0 til z1 (pixel). Kun de sider, der vender
 * mod os (syd og øst), og toppen.
 */
function kasse(g: Phaser.GameObjects.Graphics, x: number, y: number, ax: number, ay: number, z0: number, z1: number, farve: number, top = farve): void {
  const hj: [number, number][] = [[x - ax, y - ay], [x + ax, y - ay], [x + ax, y + ay], [x - ax, y + ay]];
  const b = hj.map(([a, c]) => iso(a, c, z0));
  const t = hj.map(([a, c]) => iso(a, c, z1));
  polygon(g, [b[3], b[2], t[2], t[3]], moerk(farve, 22));
  polygon(g, [b[2], b[1], t[1], t[2]], moerk(farve, 10));
  polygon(g, t, top);
}

/** En passagers tøj og krop. */
const FIGUR: Record<Slags, { krop: number; hoejde: number; dyr?: boolean }> = {
  pige: { krop: 0xff8fc7, hoejde: 13 },
  dreng: { krop: 0x4f9de0, hoejde: 13 },
  mand: { krop: 0x5cb848, hoejde: 17 },
  dame: { krop: 0x9b6ad6, hoejde: 17 },
  hund: { krop: 0xb07a45, hoejde: 8, dyr: true },
  gris: { krop: 0xffa8b8, hoejde: 8, dyr: true },
};
const HUD = 0xf5c9a0;

/** En passager, der går fra perronen ind i byen med et hjerte over hovedet. */
interface Ankomst {
  p: Passager;
  fra: P;
  til: P;
  tid: number;
  g: Phaser.GameObjects.Graphics;
}

/** Så lang tid tager det en passager at gå fra perronen ind i byen. */
const GAA_TID = 1.6;

export class ByLag {
  private huse: Phaser.GameObjects.Graphics[] = [];
  private stationsTing: Phaser.GameObjects.Graphics[] = [];
  /** Felterne omkring byerne, hvor en station kan bygges (kun med station-knappen). */
  private readonly zoner: Phaser.GameObjects.Graphics;
  /** En Graphics pr. ventende passager (genbruges hvert billede). */
  private readonly figurer: Phaser.GameObjects.Graphics[] = [];
  private ankomster: Ankomst[] = [];
  private ur = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly byer: readonly By[],
  ) {
    // Over sporet (dybde 1), så de grønne felter ses på sporet, men under alt, der står op.
    this.zoner = scene.add.graphics().setScale(SKALA).setDepth(1.6);
    for (const b of byer) this.tegnBy(b);
  }

  /** Byens huse: et hus på hvert af byens fire tern, tage i byens farve og et flag på det bageste hus. */
  private tegnBy(b: By): void {
    const farve = BY_FARVE[b.farve];
    byTern(b).forEach(([k, r], i) => {
      const g = this.scene.add.graphics().setScale(SKALA).setDepth(vognDybde(k, r) + 0.1);
      this.huse.push(g);
      // Skygge på jorden.
      polygon(g, fra([[k - 0.46, r - 0.46, 0], [k + 0.5, r - 0.46, 0], [k + 0.5, r + 0.5, 0], [k - 0.46, r + 0.5, 0]]), 0x000000, INK, 0, 0.14);
      const vaeg = [0xf4e9d8, 0xfff6e0, 0xf0dcc0, 0xfaf0e6][i % 4];
      const h = [22, 16, 18, 26][i % 4];
      const langs = i % 3 === 0;
      this.hus(g, k, r, 0.34, h, vaeg, farve, langs);
      if (i === 0) this.flag(g, k - 0.2, r - 0.2, h + 12, farve);
    });
  }

  /** Et hus med midten i (k, r), halv bredde a, væghøjde h og saddeltag med rygningen langs kol (langs) eller raek. */
  private hus(g: Phaser.GameObjects.Graphics, k: number, r: number, a: number, h: number, vaeg: number, tag: number, langs: boolean): void {
    kasse(g, k, r, a, a, 0, h, vaeg);
    // Døren på sydsiden og et vindue på østsiden.
    polygon(g, fra([[k - 0.08, r + a, 0], [k + 0.08, r + a, 0], [k + 0.08, r + a, 10], [k - 0.08, r + a, 10]]), 0x8a5a33);
    polygon(g, fra([[k + a, r - 0.14, h - 11], [k + a, r + 0.1, h - 11], [k + a, r + 0.1, h - 4], [k + a, r - 0.14, h - 4]]), 0xbfeaff);
    const o = 0.07;
    const th = 14;
    // (u, v) er langs og på tværs af rygningen. Bagerste tagflade, gavlen, så forreste tagflade.
    const pt = (u: number, v: number, z: number): R => (langs ? [k + u, r + v, z] : [k + v, r + u, z]);
    const A = a + o;
    polygon(g, fra([pt(-A, -A, h), pt(A, -A, h), pt(A, 0, h + th), pt(-A, 0, h + th)]), moerk(tag, 20));
    polygon(g, fra([pt(a, -a, h), pt(a, a, h), pt(a, 0, h + th)]), moerk(vaeg, 8));
    polygon(g, fra([pt(-A, A, h), pt(A, A, h), pt(A, 0, h + th), pt(-A, 0, h + th)]), tag);
  }

  /** En flagstang med et trekantet flag i byens farve. */
  private flag(g: Phaser.GameObjects.Graphics, x: number, y: number, z: number, farve: number): void {
    const fod = iso(x, y, z - 30);
    const top = iso(x, y, z + 20);
    g.lineStyle(4, INK, 1);
    g.lineBetween(fod.x, fod.y, top.x, top.y);
    g.lineStyle(2, 0xd9d2c4, 1);
    g.lineBetween(fod.x, fod.y, top.x, top.y);
    polygon(g, [top, { x: top.x + 22, y: top.y + 6 }, { x: top.x, y: top.y + 13 }], farve, INK, 2);
    g.fillStyle(0xffd23f, 1);
    g.fillCircle(top.x, top.y - 1, 2.5);
  }

  /** Retningen langs sporet på stationens tern og ud mod byen (enhedsvektorer i ternenes tal). */
  static retning(spor: Spor, st: Station, by: By): { langs: P; ud: P } {
    const s = spor.sider(st.k, st.r)[0] ?? 2;
    const l = Math.hypot(DK[s], DR[s]);
    const langs = { x: DK[s] / l, y: DR[s] / l };
    let ud = { x: -langs.y, y: langs.x };
    const m = byMidte(by);
    if (ud.x * (m.x - st.k) + ud.y * (m.y - st.r) < 0) ud = { x: -ud.x, y: -ud.y };
    return { langs, ud };
  }

  /** Hvor ventende nummer i (af n) står på perronen. */
  static plads(spor: Spor, st: Station, by: By, i: number, n: number): P {
    const { langs, ud } = ByLag.retning(spor, st, by);
    const f = n <= 1 ? 0 : -0.3 + (0.6 * i) / (n - 1);
    return { x: st.k + ud.x * 0.4 + langs.x * f, y: st.r + ud.y * 0.4 + langs.y * f };
  }

  /** Stationerne: en perron langs sporet på byens side, et lille tag og et skilt i byens farve. */
  tegnStationer(spor: Spor, pas: Passagerer): void {
    for (const t of this.stationsTing) t.destroy();
    this.stationsTing = [];
    for (const st of pas.stationer) {
      const by = this.byer.find((b) => b.id === st.by);
      if (!by) continue;
      const farve = BY_FARVE[by.farve];
      const { langs, ud } = ByLag.retning(spor, st, by);
      const c = { x: st.k + ud.x * 0.38, y: st.r + ud.y * 0.38 };
      const g = this.scene.add.graphics().setScale(SKALA).setDepth(vognDybde(c.x, c.y) - 0.05);
      this.stationsTing.push(g);
      const L = 0.5;
      const B = 0.13;
      const hj = (fl: number, fu: number): [number, number] => [c.x + langs.x * fl + ud.x * fu, c.y + langs.y * fl + ud.y * fu];
      const ring: [number, number][] = [hj(-L, -B), hj(L, -B), hj(L, B), hj(-L, B)];
      // Perronen: en lav plade med en kant i byens farve mod sporet.
      const bund = ring.map(([x, y]) => iso(x, y, 0));
      const top = ring.map(([x, y]) => iso(x, y, 5));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        polygon(g, [bund[i], bund[j], top[j], top[i]], moerk(0xd9d2c4, 25));
      }
      polygon(g, top, 0xe9e2d4);
      const kant = [hj(-L, -B), hj(L, -B), hj(L, -B + 0.05), hj(-L, -B + 0.05)].map(([x, y]) => iso(x, y, 5));
      polygon(g, kant, farve, INK, 1);
      // Taget over perronen: to stolper og et tag i byens farve.
      const stolper = [hj(-0.32, 0.06), hj(0.32, 0.06)];
      for (const [x, y] of stolper) {
        const a = iso(x, y, 5);
        const b = iso(x, y, 27);
        g.lineStyle(4, INK, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(2, 0xffffff, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      const tag = [hj(-0.42, -0.12), hj(0.42, -0.12), hj(0.42, 0.2), hj(-0.42, 0.2)];
      polygon(g, tag.map(([x, y]) => iso(x, y, 27)), moerk(farve, 15));
      polygon(g, tag.map(([x, y]) => iso(x, y, 31)), farve);
      // Skiltet: en stang med en stor rund plade i byens farve.
      const [sx, sy] = hj(0.52, 0.12);
      const fod = iso(sx, sy, 0);
      const pl = iso(sx, sy, 40);
      g.lineStyle(4, INK, 1);
      g.lineBetween(fod.x, fod.y, pl.x, pl.y);
      g.fillStyle(farve, 1);
      g.fillCircle(pl.x, pl.y, 8);
      g.lineStyle(2, INK, 1);
      g.strokeCircle(pl.x, pl.y, 8);
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(pl.x, pl.y, 3);
    }
  }

  /**
   * Felterne, hvor en station kan bygges: tern tæt ved en by i byens farve, og stærkere grønne, hvor der allerede
   * ligger et lige spor (`kan`). Uden `vis` ingen felter.
   */
  tegnZoner(vis: boolean, kan: (k: number, r: number) => boolean = () => false): void {
    const g = this.zoner;
    g.clear();
    if (!vis) return;
    for (const b of this.byer) {
      for (let r = b.r - STATION_AFSTAND; r <= b.r + 1 + STATION_AFSTAND; r++) {
        for (let k = b.k - STATION_AFSTAND; k <= b.k + 1 + STATION_AFSTAND; k++) {
          if (afstandTilBy(b, k, r) === 0) continue;
          const ok = kan(k, r);
          const hj = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([dx, dy]) => iso(k + dx * 0.9, r + dy * 0.9));
          polygon(g, hj, ok ? 0x7bd389 : BY_FARVE[b.farve], 0xffffff, ok ? 2.5 : 0, ok ? 0.7 : 0.22);
        }
      }
    }
  }

  /** Lad passagerer stå af ved stationen og gå ind i byen. */
  ankomst(spor: Spor, st: Station, af: Passager[]): void {
    const by = this.byer.find((b) => b.id === st.by);
    if (!by) return;
    const m = byMidte(by);
    af.forEach((p, i) => {
      const fra = ByLag.plads(spor, st, by, i, af.length);
      this.ankomster.push({ p, fra, til: { x: m.x + (i % 2) * 0.3 - 0.15, y: m.y + 0.6 }, tid: -i * 0.15, g: this.scene.add.graphics().setScale(SKALA) });
    });
  }

  /** Hvor mange der er på vej ind i en by lige nu (til tests). */
  get paaVej(): number {
    return this.ankomster.length;
  }

  /** Hvert billede: de ventende på perronerne og dem, der går ind i byen. */
  opdater(spor: Spor, pas: Passagerer, dt: number): void {
    this.ur += dt;
    let n = 0;
    for (const st of pas.stationer) {
      const by = this.byer.find((b) => b.id === st.by);
      if (!by) continue;
      const liste = pas.venter(st.by);
      liste.forEach((p, i) => {
        const g = this.figurer[n] ?? this.figurer[this.figurer.push(this.scene.add.graphics().setScale(SKALA)) - 1];
        n++;
        const q = ByLag.plads(spor, st, by, i, MAKS_PAA_PERRON);
        g.clear().setVisible(true).setDepth(vognDybde(q.x, q.y));
        // De ventende hopper lidt, hver i sin takt.
        const hop = Math.max(0, Math.sin(this.ur * 4 + p.nr * 1.7)) * 2;
        tegnPassager(g, q.x, q.y, 5 + hop, p, this.farveTil(p.til));
      });
    }
    for (let i = n; i < this.figurer.length; i++) this.figurer[i].clear().setVisible(false);

    for (const a of this.ankomster) {
      a.tid += dt;
      const u = Math.min(1, Math.max(0, a.tid / GAA_TID));
      const x = a.fra.x + (a.til.x - a.fra.x) * u;
      const y = a.fra.y + (a.til.y - a.fra.y) * u;
      const g = a.g;
      g.clear().setDepth(vognDybde(x, y));
      const hop = Math.abs(Math.sin(u * Math.PI * 4)) * 5;
      tegnPassager(g, x, y, hop, a.p, this.farveTil(a.p.til), true);
      // Et rødt hjerte stiger op over passageren: den er kommet frem.
      const top = iso(x, y, 40 + u * 16);
      hjerte(g, top.x, top.y, 7, 1 - Math.max(0, u - 0.7) / 0.3);
    }
    const faerdige = this.ankomster.filter((a) => a.tid >= GAA_TID);
    for (const a of faerdige) a.g.destroy();
    this.ankomster = this.ankomster.filter((a) => a.tid < GAA_TID);
  }

  farveTil(by: number): number {
    const b = this.byer.find((x) => x.id === by);
    return b ? BY_FARVE[b.farve] : 0xffffff;
  }

  fjern(): void {
    for (const g of [...this.huse, ...this.stationsTing, ...this.figurer, this.zoner, ...this.ankomster.map((a) => a.g)]) g.destroy();
    this.huse = [];
    this.stationsTing = [];
    this.figurer.length = 0;
    this.ankomster = [];
  }
}

/** Så mange pladser er der på perronen (de ventende står på hver sin). */
const MAKS_PAA_PERRON = 4;

function hjerte(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, alpha: number): void {
  g.fillStyle(0xe63946, alpha);
  g.lineStyle(2, INK, alpha);
  g.beginPath();
  g.moveTo(x, y + s);
  g.lineTo(x - s, y);
  g.arc(x - s / 2, y - s / 3, s / 2 + 0.6, Math.PI * 0.85, Math.PI * 1.95, false);
  g.arc(x + s / 2, y - s / 3, s / 2 + 0.6, Math.PI * 1.05, Math.PI * 0.15, false);
  g.lineTo(x, y + s);
  g.closePath();
  g.fillPath();
  g.strokePath();
}

/** En ballon på en snor i farven på byen, passageren skal til. */
export function ballon(g: Phaser.GameObjects.Graphics, hx: number, hy: number, bx: number, by: number, farve: number): void {
  g.lineStyle(1.5, INK, 1);
  g.lineBetween(hx, hy, bx, by + 7);
  g.fillStyle(farve, 1);
  g.fillEllipse(bx, by, 12, 14);
  g.lineStyle(2, INK, 1);
  g.strokeEllipse(bx, by, 12, 14);
  g.fillStyle(0xffffff, 0.65);
  g.fillCircle(bx - 2.5, by - 3, 2);
}

/**
 * En passager med fødderne i (x, y) (ternenes tal), løftet `z` pixel. Folk er en krop og et hoved, dyr er en krop på
 * langs med hoved og ører. Ballonen viser, hvor de skal hen (`glad`: på vej ind i byen, med armene oppe).
 */
export function tegnPassager(g: Phaser.GameObjects.Graphics, x: number, y: number, z: number, p: { slags: Slags }, farve: number, glad = false): void {
  const f = FIGUR[p.slags];
  const fod = iso(x, y, z);
  g.fillStyle(0x000000, 0.18);
  const jord = iso(x, y, 0);
  g.fillEllipse(jord.x, jord.y + (z > 4 ? 0 : 0), f.dyr ? 14 : 10, 5);
  if (f.dyr) {
    // Krop på langs, hoved foran, fire små ben.
    const kx = fod.x;
    const ky = fod.y - 6;
    g.fillStyle(INK, 1);
    for (const dx of [-4, 4]) g.fillRect(kx + dx - 1, ky + 2, 2.5, 5);
    g.fillStyle(f.krop, 1);
    g.fillEllipse(kx, ky, 16, 9);
    g.lineStyle(1.8, INK, 1);
    g.strokeEllipse(kx, ky, 16, 9);
    g.fillCircle(kx + 8, ky - 4, 4.5);
    g.strokeCircle(kx + 8, ky - 4, 4.5);
    if (p.slags === 'gris') {
      g.fillStyle(0xff7f9c, 1);
      g.fillEllipse(kx + 12, ky - 3, 4, 3.5);
      g.strokeEllipse(kx + 12, ky - 3, 4, 3.5);
    } else {
      g.fillStyle(moerk(f.krop, 30), 1);
      g.fillEllipse(kx + 6, ky - 6, 3, 6);
    }
    g.fillStyle(INK, 1);
    g.fillCircle(kx + 9, ky - 5, 1);
    ballon(g, kx - 6, ky - 2, kx - 9, ky - 22 - (glad ? 3 : 0), farve);
    return;
  }
  const h = f.hoejde;
  // Ben, krop (en kjole er en trekant), arme og hoved.
  g.fillStyle(INK, 1);
  g.fillRect(fod.x - 3, fod.y - 4, 2, 4);
  g.fillRect(fod.x + 1, fod.y - 4, 2, 4);
  const kjole = p.slags === 'pige' || p.slags === 'dame';
  g.fillStyle(f.krop, 1);
  g.lineStyle(1.8, INK, 1);
  if (kjole) {
    g.fillTriangle(fod.x - 5.5, fod.y - 3, fod.x + 5.5, fod.y - 3, fod.x, fod.y - h);
    g.strokeTriangle(fod.x - 5.5, fod.y - 3, fod.x + 5.5, fod.y - 3, fod.x, fod.y - h);
  } else {
    g.fillRoundedRect(fod.x - 4, fod.y - h, 8, h - 3, 2);
    g.strokeRoundedRect(fod.x - 4, fod.y - h, 8, h - 3, 2);
  }
  const hand = glad ? { x: fod.x + 7, y: fod.y - h - 4 } : { x: fod.x + 6, y: fod.y - h + 5 };
  g.lineStyle(2, INK, 1);
  g.lineBetween(fod.x + 3, fod.y - h + 2, hand.x, hand.y);
  if (glad) g.lineBetween(fod.x - 3, fod.y - h + 2, fod.x - 7, fod.y - h - 4);
  g.fillStyle(HUD, 1);
  g.fillCircle(fod.x, fod.y - h - 3.5, 4.5);
  g.lineStyle(1.8, INK, 1);
  g.strokeCircle(fod.x, fod.y - h - 3.5, 4.5);
  // Hår: mørkt for mand og dreng, brunt for pige og dame.
  g.fillStyle(kjole ? 0x8a5a33 : 0x3a3330, 1);
  g.fillEllipse(fod.x, fod.y - h - 7, 8, 3.5);
  ballon(g, hand.x, hand.y, hand.x + 3, hand.y - 16, farve);
}
