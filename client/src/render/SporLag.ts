/**
 * Sporet og toget på kortet.
 *
 * Sporets stykker ligger på billedarket (sporTegning.ts) og lægges som jorden: almindelige stykker, krydsninger,
 * sporskifter og broer over vand. Inde i et bjerg ses sporet ikke, kun tunnelåbningerne, hvor det går ind og ud.
 * Ved hvert sporskifte står et stort håndtag, og en hvid pil på sporet viser, hvor toget kører hen.
 *
 * Togene er kasser (render/togTegning.ts), som tegnes med Phasers Graphics som rigtige kasser set skråt oppefra,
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
import { moerk, roegSted, vognFlader, vognTegning, type Flade } from './togTegning';
import type { TogType } from '../core/togtyper';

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

/** Mal togenes flader (render/togTegning.ts) med Phaser: fyld, kontur og tykke streger. */
function malFlader(g: Phaser.GameObjects.Graphics, flader: Flade[]): void {
  for (const f of flader) {
    if (f.linje) {
      g.lineStyle(f.linje, f.fyld, 1);
      g.beginPath();
      f.pkt.forEach((q, j) => (j === 0 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y)));
      g.strokePath();
      continue;
    }
    g.beginPath();
    f.pkt.forEach((q, j) => (j === 0 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y)));
    g.closePath();
    if ((f.alfa ?? 1) > 0) {
      g.fillStyle(f.fyld, f.alfa ?? 1);
      g.fillPath();
    }
    if (f.streg) {
      g.lineStyle(1.6, INK, 1);
      g.strokePath();
    }
  }
}

/** En sky af røg fra et damplokomotiv: hvor den startede (designets pixel) og hvor gammel den er (sekunder). */
interface Puf {
  x: number;
  y: number;
  alder: number;
  dybde: number;
}
/** Så længe lever en røgsky, og så tit kommer der en ny fra skorstenen, mens toget kører. */
const PUF_LIV = 1.6;
const PUF_HVER = 0.28;

export class TogLag {
  private readonly g: Phaser.GameObjects.Graphics[] = [];
  /** Røgen tegnes for sig, over togene. */
  private readonly roeg: Phaser.GameObjects.Graphics;
  private pufs: Puf[] = [];
  private readonly ur = new Map<Tog, number>();

  constructor(private readonly scene: Phaser.Scene) {
    this.roeg = scene.add.graphics().setScale(SKALA);
  }

  /**
   * Tegn togene (hvert billede). Hver vogn er sin egen Graphics, så den kan ligge i rigtig dybde. En vogn, hvis midte er
   * i et tern, hvor `skjult` siger ja (en tunnel), ses ikke.
   */
  tegn(
    spor: Spor,
    alle: readonly Tog[],
    skjult: (k: number, r: number) => boolean = () => false,
    dt = 0,
    /** Passagererne i hvert tog (fase 2): ballonernes farve. To i hver vogn bag lokomotivet. */
    passagerer: (t: Tog) => readonly number[] = () => [],
  ): void {
    this.tegnRoeg(spor, alle, skjult, dt);
    let n = 0;
    for (const tog of alle) {
      const folk = passagerer(tog);
      tog.vogne(spor).forEach((plads, i) => {
        const p = punkt(spor, plads);
        if (skjult(Math.round(p.x), Math.round(p.y))) return;
        if (n === this.g.length) this.g.push(this.scene.add.graphics().setScale(SKALA));
        const g = this.g[n++];
        g.clear();
        g.setVisible(true);
        g.setDepth(vognDybde(p.x, p.y));
        // Lokomotivet vender altid fremad mod sin egen ende af toget, også når det skubber vognene.
        const vend = i === tog.loko && !tog.lokoForrest ? -1 : 1;
        // Vognene har samme rækkefølge set fra lokomotivet.
        const kasser = vognTegning(tog.type as TogType, Math.abs(i - tog.loko));
        malFlader(g, vognFlader(p.x, p.y, p.rx * vend, p.ry * vend, kasser));
        const nr = Math.abs(i - tog.loko);
        if (nr > 0 && folk.length > 0) this.passagerer(g, p.x, p.y, p.rx, p.ry, folk.slice((nr - 1) * 2, nr * 2));
      });
    }
    for (let i = n; i < this.g.length; i++) this.g[i].clear().setVisible(false);
  }

  /** Hoveder med balloner, der stikker op af en vogn. */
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

  /** Damplokomotiverne puster røg ud af skorstenen, mens de kører. Skyerne stiger op, vokser og forsvinder. */
  private tegnRoeg(spor: Spor, alle: readonly Tog[], skjult: (k: number, r: number) => boolean, dt: number): void {
    for (const p of this.pufs) p.alder += dt;
    this.pufs = this.pufs.filter((p) => p.alder < PUF_LIV);
    for (const tog of alle) {
      const koerer = tog.koerer && tog.holder <= 0;
      const tid = (this.ur.get(tog) ?? 0) + (koerer ? dt : 0);
      if (tid < PUF_HVER) {
        this.ur.set(tog, tid);
        continue;
      }
      this.ur.set(tog, tid - PUF_HVER);
      const p = punkt(spor, tog.vogne(spor)[tog.loko]);
      if (skjult(Math.round(p.x), Math.round(p.y))) continue;
      const vend = tog.lokoForrest ? 1 : -1;
      const s = roegSted(tog.type as TogType, p.x, p.y, p.rx * vend, p.ry * vend);
      if (s) this.pufs.push({ x: s.x, y: s.y, alder: 0, dybde: vognDybde(p.x, p.y) + 0.5 });
    }
    for (const t of [...this.ur.keys()]) if (!alle.includes(t)) this.ur.delete(t);
    const g = this.roeg;
    g.clear();
    if (this.pufs.length === 0) return;
    g.setDepth(Math.max(...this.pufs.map((p) => p.dybde)));
    for (const p of this.pufs) {
      const u = p.alder / PUF_LIV;
      const r = 4 + 8 * u;
      const x = p.x + 6 * u;
      const y = p.y - 4 - 30 * u;
      g.fillStyle(0xffffff, 0.85 * (1 - u));
      g.fillCircle(x, y, r);
      g.fillStyle(0xd9d2c4, 0.5 * (1 - u));
      g.fillCircle(x + r * 0.3, y + r * 0.3, r * 0.6);
    }
  }

  fjern(): void {
    for (const g of this.g) g.destroy();
    this.g.length = 0;
    this.roeg.destroy();
  }
}
