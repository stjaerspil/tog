/**
 * Sporet og toget på kortet.
 *
 * Sporets stykker ligger på billedarket (sporTegning.ts) og lægges som jorden: almindelige stykker, krydsninger,
 * sporskifter og broer over vand. Inde i et bjerg ses sporet ikke, kun tunnelåbningerne, hvor det går ind og ud.
 * Ved hvert sporskifte står et stort håndtag, og en hvid pil på sporet viser, hvor toget kører hen.
 *
 * Toget er tre kasser (lokomotiv og to vogne), som tegnes med Phasers Graphics som rigtige kasser set skråt oppefra,
 * så de drejer pænt i alle retninger gennem svingene. En vogn i en tunnel ses ikke.
 */
import Phaser from 'phaser';
import type { Kort } from '../core/kort';
import { afstand, DK, DR, type Side, type Spor } from '../core/spor';
import { sporslags } from '../core/sporTerraen';
import { punkt, type Tog } from '../core/tog';
import { tileToScreen } from './iso';
import { RAMMER, SKALA } from './tegninger';
import { bagside } from './sporTegning';
import { pyntDybde, vognDybde } from './dybde';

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

/** Hvor håndtaget står: så langt fra skiftets midte (i tern) til siden, væk fra grenen. */
export const HAANDTAG_UD = 0.42;

/** Midten af sporskiftets håndtag i ternenes tal: på tværs af stammen, på den side, der vender væk fra grenen. */
export function haandtag(spor: Spor, k: number, r: number): { x: number; y: number } | null {
  const sk = spor.skifte(k, r);
  if (!sk) return null;
  const tvaers = [((sk.stamme + 2) % 8) as Side, ((sk.stamme + 6) % 8) as Side];
  const tom = afstand(tvaers[0], sk.gren) >= afstand(tvaers[1], sk.gren) ? tvaers[0] : tvaers[1];
  const l = Math.hypot(DK[tom], DR[tom]);
  return { x: k + (DK[tom] / l) * HAANDTAG_UD, y: r + (DR[tom] / l) * HAANDTAG_UD };
}

/** Sporet: et stykke fra billedarket (sporTegning.ts) på hvert tern med spor, som jorden, og håndtag og tunneler. */
export class SporLag {
  private readonly lag: Phaser.GameObjects.Blitter;
  /** Pilene på sporskifterne (fladt på sporet, under toget). */
  private readonly pile: Phaser.GameObjects.Graphics;
  /** Håndtag og tunnelåbninger, der står op og har hver sin dybde. */
  private ting: Phaser.GameObjects.GameObject[] = [];
  /** Spøgelsessporet: grønne og røde felter under en streg, der endnu ikke er bygget. */
  private readonly spoegelse: Phaser.GameObjects.Graphics;
  /** Tern, hvor broen er en færgerute (core/faerge.ts): her tegnes intet spor, kun vand og færgen. */
  faerge: (k: number, r: number) => boolean = () => false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly kort: Kort,
  ) {
    this.lag = scene.add.blitter(0, 0, 'ark').setDepth(SPOR_DYBDE);
    this.pile = scene.add.graphics().setScale(SKALA).setDepth(SPOR_DYBDE + 0.5);
    this.spoegelse = scene.add.graphics().setScale(SKALA).setDepth(SPOR_DYBDE - 0.5);
  }

  /**
   * Stregen, der venter på hammeren: et grønt felt under hvert tern, der kan bygges, og et rødt, hvor stregen
   * er stoppet. Uden tern er der intet spøgelsesspor.
   */
  forslag(tern: readonly (readonly [number, number])[], ok: number): void {
    const g = this.spoegelse;
    g.clear();
    tern.forEach(([k, r], i) => {
      const gul = i < ok;
      const hj = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([dx, dy]) => iso(k + dx * 0.92, r + dy * 0.92));
      g.fillStyle(gul ? 0x7bd389 : 0xe63946, gul ? 0.55 : 0.6);
      g.beginPath();
      g.moveTo(hj[0].x, hj[0].y);
      for (const p of hj.slice(1)) g.lineTo(p.x, p.y);
      g.closePath();
      g.fillPath();
      g.lineStyle(2, gul ? 0xffffff : 0x8a1c24, 0.9);
      g.strokePath();
    });
  }

  private slags(k: number, r: number) {
    return this.kort.indenfor(k, r) ? sporslags(this.kort.hent(k, r)) : null;
  }

  /** Læg alle stykkerne igen (kun når sporet eller et sporskifte er ændret). */
  tegn(spor: Spor, spoegelse: readonly (readonly [number, number])[] = []): void {
    const lys = new Set(spoegelse.map(([k, r]) => k * 1000 + r));
    this.lag.clear();
    this.pile.clear();
    for (const t of this.ting) t.destroy();
    this.ting = [];
    for (let r = 0; r < spor.n; r++) {
      for (let k = 0; k < spor.n; k++) {
        const m = spor.maske(k, r);
        if (!m) continue;
        const slags = this.slags(k, r);
        if (slags === 'tunnel') {
          // Inde i bjerget: kun en åbning, hvor sporet går ud af bjerget.
          for (const s of spor.sider(k, r)) {
            if (this.slags(k + DK[s], r + DR[s]) === 'tunnel') continue;
            // En åbning, der vender væk fra os, ses ikke: sporet forsvinder bag bjergets skråning, som i virkeligheden.
            this.billede(bagside(s) ? `tunnel-fjeld-${s}` : `tunnel-${s}`, k, r, pyntDybde(k, r) + 0.1);
          }
          continue;
        }
        if (slags === 'bro' && this.faerge(k, r)) continue;
        const sk = spor.skifte(k, r);
        const navn = sk ? `skifte-${m}-${sk.stamme}` : slags === 'bro' ? `bro-${m}` : `spor-${m}`;
        const f = RAMMER.get(navn);
        if (!f) continue;
        const p = tileToScreen(k, r);
        const bob = this.lag.create(Math.round(p.x * SKALA - f.ax), Math.round(p.y * SKALA - f.ay), f.navn);
        // Spøgelsessporet (ikke bygget endnu) er halvt gennemsigtigt.
        if (lys.has(k * 1000 + r)) bob.setAlpha(0.6);
        if (sk) this.skifte(spor, k, r);
      }
    }
  }

  private billede(navn: string, k: number, r: number, dybde: number): void {
    const f = RAMMER.get(navn);
    if (!f) return;
    const p = tileToScreen(k, r);
    const b = this.scene.add.image(p.x * SKALA, p.y * SKALA, 'ark', navn).setOrigin(f.ax / f.w, f.ay / f.h).setDepth(dybde);
    this.ting.push(b);
  }

  /** Pilen, der viser vejen fra stammen, og håndtaget ved siden af sporet, der læner sig til samme side. */
  private skifte(spor: Spor, k: number, r: number): void {
    const sk = spor.skifte(k, r)!;
    const ud: Side = sk.modGrenen ? sk.gren : sk.hoved;
    const pkt = (t: number) => {
      const q = punkt(spor, { k, r, ind: sk.stamme, ud, t });
      return { ...q, s: tileToScreen(q.x, q.y) };
    };
    // Pilen: en tyk hvid streg med sort kant og et spidst hoved.
    const krop = Array.from({ length: 9 }, (_, i) => pkt(0.08 + (0.6 * i) / 8).s);
    const g = this.pile;
    for (const [bredde, farve] of [[11, INK], [6.5, 0xffffff]] as const) {
      g.lineStyle(bredde, farve, 1);
      g.beginPath();
      g.moveTo(krop[0].x, krop[0].y);
      for (const p of krop.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
    }
    const rod = pkt(0.62);
    const spids = pkt(0.95);
    const B = 0.21;
    const hoved = [iso(rod.x - rod.ry * B, rod.y + rod.rx * B), spids.s, iso(rod.x + rod.ry * B, rod.y - rod.rx * B)];
    polygon(g, hoved, 0xffffff, INK, 2.2);

    // Håndtaget: en lille kasse på jorden, en stang og en stor rød kugle. Stangen læner sig mod den vej, pilen viser.
    const h = haandtag(spor, k, r)!;
    const hg = this.scene.add.graphics().setScale(SKALA).setDepth(vognDybde(h.x, h.y));
    this.ting.push(hg);
    const fod = iso(h.x, h.y);
    const kasse = (x: number, y: number, z0: number, z1: number, a: number, farve: number) => {
      const hj = [[-a, -a], [a, -a], [a, a], [-a, a]].map(([dx, dy]) => [x + dx, y + dy]);
      const bund = hj.map(([x2, y2]) => iso(x2, y2, z0));
      const top = hj.map(([x2, y2]) => iso(x2, y2, z1));
      polygon(hg, [bund[3], bund[2], top[2], top[3]], moerk(farve, 25), INK, 1.6);
      polygon(hg, [bund[2], bund[1], top[1], top[2]], moerk(farve, 12), INK, 1.6);
      polygon(hg, top, farve, INK, 1.6);
    };
    hg.fillStyle(0x000000, 0.18);
    hg.fillEllipse(fod.x, fod.y + 1, 30, 14);
    kasse(h.x, h.y, 0, 6, 0.13, 0x8a5a33);
    // Stangen læner sig mod den side af skiftet, toget kører ud ad (set på skærmen).
    const maal = pkt(1).s;
    const midt = tileToScreen(k, r);
    const lean = Math.sign(maal.x - midt.x) || 1;
    const top = { x: fod.x + lean * 9, y: fod.y - 30 };
    hg.lineStyle(6.5, INK, 1);
    hg.lineBetween(fod.x, fod.y - 5, top.x, top.y);
    hg.lineStyle(3.5, 0xd9d2c4, 1);
    hg.lineBetween(fod.x, fod.y - 5, top.x, top.y);
    hg.fillStyle(sk.modGrenen ? 0xffd23f : 0xe8483d, 1);
    hg.fillCircle(top.x, top.y, 8);
    hg.lineStyle(2, INK, 1);
    hg.strokeCircle(top.x, top.y, 8);
    hg.fillStyle(0xffffff, 0.7);
    hg.fillCircle(top.x - 2.5, top.y - 2.5, 2.5);
  }

  fjern(): void {
    this.lag.destroy();
    this.pile.destroy();
    this.spoegelse.destroy();
    for (const t of this.ting) t.destroy();
    this.ting = [];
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

  /** Tegn toget (hvert billede). Uden tog skjules det. En vogn, hvis midte er i et tern, hvor `skjult` siger ja (en tunnel), ses ikke. */
  tegn(
    spor: Spor,
    tog: Tog | null,
    skjult: (k: number, r: number) => boolean = () => false,
    /** Passagererne i toget (fase 2): ballonens farve. To i hver vogn bag lokomotivet. */
    passagerer: readonly number[] = [],
  ): void {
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
      if (skjult(Math.round(p.x), Math.round(p.y))) return void g.setVisible(false);
      g.setDepth(vognDybde(p.x, p.y));
      this.vogn(g, p.x, p.y, p.rx * vend, p.ry * vend, tegning);
      const nr = Math.abs(i - tog.loko);
      if (nr > 0) this.passagerer(g, p.x, p.y, p.rx, p.ry, passagerer.slice((nr - 1) * 2, nr * 2));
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

  /** Hoveder med balloner, der stikker op af en åben vogn. */
  private passagerer(g: Phaser.GameObjects.Graphics, x: number, y: number, rx: number, ry: number, farver: readonly number[]): void {
    farver.forEach((farve, i) => {
      const f = farver.length === 1 ? 0 : i === 0 ? 0.14 : -0.14;
      const h = iso(x + rx * f, y + ry * f, 24);
      g.fillStyle(0xf5c9a0, 1);
      g.fillCircle(h.x, h.y, 4.5);
      g.lineStyle(1.8, INK, 1);
      g.strokeCircle(h.x, h.y, 4.5);
      g.lineStyle(1.5, INK, 1);
      g.lineBetween(h.x + 3, h.y, h.x + 5, h.y - 12);
      g.fillStyle(farve, 1);
      g.fillEllipse(h.x + 5, h.y - 18, 12, 14);
      g.lineStyle(2, INK, 1);
      g.strokeEllipse(h.x + 5, h.y - 18, 12, 14);
      g.fillStyle(0xffffff, 0.65);
      g.fillCircle(h.x + 2.5, h.y - 21, 2);
    });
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
