/**
 * Sporet og toget på kortet.
 *
 * Sporets stykker ligger på billedarket (sporTegning.ts) og lægges som jorden. Toget er tre kasser (lokomotiv og to
 * vogne), som tegnes med Phasers Graphics som rigtige kasser set skråt oppefra, så de drejer pænt i alle retninger
 * gennem svingene.
 */
import Phaser from 'phaser';
import type { Spor } from '../core/spor';
import { punkt, type Tog } from '../core/tog';
import { tileToScreen } from './iso';
import { RAMMER, SKALA } from './tegninger';
import { vognDybde } from './dybde';

const INK = 0x2b2420;
/** Dybden for sporet: over jorden og den flade pynt, under alt, der står op. */
const SPOR_DYBDE = 1;

type P = { x: number; y: number };

/** Et punkt i ternenes tal (ternet (k, r) har midten i (k, r)) i designets pixel, løftet `h` op. */
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

function polygon(g: Phaser.GameObjects.Graphics, pkt: P[], fyld: number, streg?: number, bredde = 2): void {
  g.fillStyle(fyld, 1);
  g.beginPath();
  g.moveTo(pkt[0].x, pkt[0].y);
  for (const p of pkt.slice(1)) g.lineTo(p.x, p.y);
  g.closePath();
  g.fillPath();
  if (streg !== undefined) {
    g.lineStyle(bredde, streg, 1);
    g.strokePath();
  }
}

/** Sporet: et stykke fra billedarket (sporTegning.ts) på hvert tern med spor, som jorden. */
export class SporLag {
  private readonly lag: Phaser.GameObjects.Blitter;

  constructor(scene: Phaser.Scene) {
    this.lag = scene.add.blitter(0, 0, 'ark').setDepth(SPOR_DYBDE);
  }

  /** Læg alle stykkerne igen (kun når sporet er ændret). */
  tegn(spor: Spor): void {
    this.lag.clear();
    for (let r = 0; r < spor.n; r++) {
      for (let k = 0; k < spor.n; k++) {
        const m = spor.maske(k, r);
        const f = m ? RAMMER.get(`spor-${m}`) : undefined;
        if (!f) continue;
        const p = tileToScreen(k, r);
        this.lag.create(Math.round(p.x * SKALA - f.ax), Math.round(p.y * SKALA - f.ay), f.navn);
      }
    }
  }

  fjern(): void {
    this.lag.destroy();
  }
}

/** En kasse på en vogn: midten langs vognen (`frem`), bredden og længden i tern, og højden fra z0 til z1 i pixel. */
interface Kasse {
  frem: number;
  laengde: number;
  bredde: number;
  z0: number;
  z1: number;
  farve: number;
  top?: number;
}

const moerk = (c: number, f: number) => Phaser.Display.Color.IntegerToColor(c).darken(f).color;

/** Lokomotivet: et sort chassis, en blå kedel med skorsten foran og et rødt førerhus bagerst. */
const LOKO: Kasse[] = [
  { frem: 0, laengde: 0.7, bredde: 0.4, z0: 2, z1: 9, farve: 0x3a3330 },
  { frem: 0.11, laengde: 0.4, bredde: 0.3, z0: 9, z1: 23, farve: 0x2f6fd6 },
  { frem: 0.23, laengde: 0.09, bredde: 0.11, z0: 23, z1: 36, farve: 0x3a3330 },
  { frem: -0.2, laengde: 0.27, bredde: 0.38, z0: 9, z1: 33, farve: 0xe8483d },
  { frem: -0.2, laengde: 0.32, bredde: 0.43, z0: 33, z1: 37, farve: 0x3a3330 },
];
/** En vogn: chassis og en åben kasse. */
const vogn = (farve: number): Kasse[] => [
  { frem: 0, laengde: 0.66, bredde: 0.4, z0: 2, z1: 9, farve: 0x3a3330 },
  { frem: 0, laengde: 0.62, bredde: 0.37, z0: 9, z1: 21, farve, top: moerk(farve, 25) },
];
const VOGNE = [LOKO, vogn(0xffd23f), vogn(0x5cb848)];

export class TogLag {
  private readonly g: Phaser.GameObjects.Graphics[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Tegn toget (hvert billede). Uden tog skjules det. */
  tegn(spor: Spor, tog: Tog | null): void {
    const vogne = tog ? tog.vogne(spor) : [];
    while (this.g.length < vogne.length) this.g.push(this.scene.add.graphics().setScale(SKALA));
    this.g.forEach((g, i) => {
      g.clear();
      g.setVisible(i < vogne.length);
    });
    if (!tog) return;
    vogne.forEach((plads, i) => {
      const p = punkt(spor, plads);
      // Lokomotivet vender altid fremad mod sin egen ende af toget, også når det skubber vognene.
      const loko = i === tog.loko;
      const vend = loko && !tog.lokoForrest ? -1 : 1;
      // Vognene har samme farve set fra lokomotivet: den gule nærmest, så den grønne.
      const tegning = VOGNE[Math.abs(i - tog.loko)] ?? VOGNE[1];
      const g = this.g[i];
      g.setDepth(vognDybde(p.x, p.y));
      this.vogn(g, p.x, p.y, p.rx * vend, p.ry * vend, tegning);
    });
  }

  /** Tegn en vogn med midten i (x, y) og næsen i retningen (rx, ry), alt i ternenes tal. */
  private vogn(g: Phaser.GameObjects.Graphics, x: number, y: number, rx: number, ry: number, kasser: Kasse[]): void {
    // Skygge på jorden.
    const sk = this.hjoerner(x, y, rx, ry, { frem: 0, laengde: 0.76, bredde: 0.48, z0: 0, z1: 0, farve: 0 });
    g.fillStyle(0x000000, 0.18);
    g.beginPath();
    sk.forEach(([a, b], i) => {
      const p = iso(a, b);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    });
    g.closePath();
    g.fillPath();
    // Kasserne bagfra: dem, der står længst tilbage på skærmen, først.
    const sorteret = [...kasser].sort((a, b) => a.z0 - b.z0 || (a.frem - b.frem) * (rx + ry));
    for (const k of sorteret) this.kasse(g, x, y, rx, ry, k);
  }

  private hjoerner(x: number, y: number, rx: number, ry: number, k: Kasse): [number, number][] {
    const cx = x + rx * k.frem;
    const cy = y + ry * k.frem;
    const l = k.laengde / 2;
    const b = k.bredde / 2;
    // rundt om kassen: for-venstre, for-højre, bag-højre, bag-venstre
    return [
      [cx + rx * l - ry * b, cy + ry * l + rx * b],
      [cx + rx * l + ry * b, cy + ry * l - rx * b],
      [cx - rx * l + ry * b, cy - ry * l - rx * b],
      [cx - rx * l - ry * b, cy - ry * l + rx * b],
    ];
  }

  private kasse(g: Phaser.GameObjects.Graphics, x: number, y: number, rx: number, ry: number, k: Kasse): void {
    const h = this.hjoerner(x, y, rx, ry, k);
    const bund = h.map(([a, b]) => iso(a, b, k.z0));
    const top = h.map(([a, b]) => iso(a, b, k.z1));
    // De sider, der vender mod os (ned ad skærmen), tegnes. Siden fra hjørne i til i + 1 har sin normal udad.
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const [ax, ay] = h[i];
      const [bx, by] = h[j];
      // Normalen udad i ternenes tal: (dy, -dx) for en kasse, der går rundt med uret på skærmen.
      const nx = by - ay;
      const ny = -(bx - ax);
      const cx = (ax + bx) / 2 - (x + rx * k.frem);
      const cy = (ay + by) / 2 - (y + ry * k.frem);
      const ud = nx * cx + ny * cy > 0 ? 1 : -1;
      // Skærmens y for normalen: (nx + ny) * 16. Peger den nedad, ser vi siden.
      if ((nx + ny) * ud <= 0) continue;
      const lys = (nx - ny) * ud > 0 ? 18 : 32;
      polygon(g, [bund[i], bund[j], top[j], top[i]], moerk(k.farve, lys), INK, 1.6);
    }
    polygon(g, top, k.top ?? k.farve, INK, 1.6);
  }

  fjern(): void {
    for (const g of this.g) g.destroy();
    this.g.length = 0;
  }
}
