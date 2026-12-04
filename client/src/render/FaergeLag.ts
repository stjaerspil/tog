/**
 * Færgerne (core/faerge.ts): en flad, rød færge med skinner på dækket og et lille styrehus, og en kaj af træ i hver
 * ende af ruten. Sporet under færgen tegnes ikke (SporLag springer færgeruternes broer over), så der kun er vand.
 */
import Phaser from 'phaser';
import { Faerger, FAERGE_LAENGDE, type Rute } from '../core/faerge';
import { DK, DR } from '../core/spor';
import { vognDybde } from './dybde';
import { tileToScreen } from './iso';
import { moerk, polygon, tegnKasser, type Kasse } from './kasser';
import { SKALA } from './tegninger';

const INK = 0x2b2420;
const TRAE = 0xc98f4e;

type P = { x: number; y: number };
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

/** Retningen langs ruten som en enhedsvektor, og et skridt (ét tern) langs den. */
function akse(rute: Rute) {
  const l = Math.hypot(DK[rute.ret], DR[rute.ret]);
  return { ex: DK[rute.ret] / l, ey: DR[rute.ret] / l, l };
}

export class FaergeLag {
  private readonly faerger: Phaser.GameObjects.Graphics[] = [];
  private readonly kajer: Phaser.GameObjects.Graphics;
  private tid = 0;

  constructor(private readonly scene: Phaser.Scene) {
    // Kajerne ligger fladt, lige over sporet.
    this.kajer = scene.add.graphics().setScale(SKALA).setDepth(1.1);
  }

  /** Kajerne (kun når ruterne er ændret). */
  tegnKajer(ruter: readonly Rute[]): void {
    const g = this.kajer;
    g.clear();
    for (const rute of ruter) {
      const { ex, ey, l } = akse(rute);
      const [k0, r0] = rute.tern[0];
      const L = rute.tern.length;
      // En kaj ved hver ende: en planke ud i vandet på tværs af sporet.
      for (const u of [-0.5, L - 0.5]) {
        const mx = k0 + ex * u * l;
        const my = r0 + ey * u * l;
        const ind = u < 0 ? 1 : -1;
        const hj = [
          [mx - ey * 0.42, my + ex * 0.42],
          [mx + ey * 0.42, my - ex * 0.42],
          [mx + ey * 0.42 + ex * 0.22 * ind, my - ex * 0.42 + ey * 0.22 * ind],
          [mx - ey * 0.42 + ex * 0.22 * ind, my + ex * 0.42 + ey * 0.22 * ind],
        ].map(([x, y]) => iso(x, y, 2));
        polygon(g, hj, TRAE, INK, 1.6);
      }
    }
  }

  /** Færgerne (hvert billede). `dybde` er den laveste dybde af togets vogne på færgen, så færgen er under dem. */
  tegn(faerger: Faerger, dt: number, dybde: (c: { x: number; y: number }) => number = (c) => vognDybde(c.x, c.y)): void {
    this.tid += dt;
    const liste = faerger.liste;
    while (this.faerger.length < liste.length) this.faerger.push(this.scene.add.graphics().setScale(SKALA));
    while (this.faerger.length > liste.length) this.faerger.pop()!.destroy();
    liste.forEach(({ rute, c }, i) => {
      const g = this.faerger[i];
      g.clear();
      const { ex, ey, l } = akse(rute);
      const [k0, r0] = rute.tern[0];
      const x = k0 + ex * c * l;
      const y = r0 + ey * c * l;
      g.setDepth(dybde({ x, y }) - 0.02);
      const vug = Math.sin(this.tid * 1.8 + i) * 0.6;
      const L = FAERGE_LAENGDE;
      // Skroget under vandlinjen ses ikke: kun en lav, rød kasse med et fladt dæk, og hvide bølger om stævnene.
      g.lineStyle(2, 0xffffff, 0.6);
      for (const s of [-1, 1]) {
        const p = iso(x + ex * (L / 2 + 0.08) * s, y + ey * (L / 2 + 0.08) * s);
        g.strokeEllipse(p.x, p.y, 26, 10);
      }
      const krop: Kasse[] = [
        { frem: 0, laengde: L, bredde: 0.8, z0: -3 + vug, z1: 1.5 + vug, farve: 0xe8483d, top: 0x8d8f94 },
        // Rælinger i siderne og et styrehus i den ene side.
        { frem: 0, side: 0.37, laengde: L - 0.1, bredde: 0.05, z0: 1.5 + vug, z1: 5 + vug, farve: 0xf4f1ea },
        { frem: 0, side: -0.37, laengde: L - 0.1, bredde: 0.05, z0: 1.5 + vug, z1: 5 + vug, farve: 0xf4f1ea },
        { frem: 0.3, side: 0.33, laengde: 0.3, bredde: 0.12, z0: 5 + vug, z1: 22 + vug, farve: 0xf4f1ea, top: 0xe8483d },
        { frem: 0.3, side: 0.33, laengde: 0.31, bredde: 0.13, z0: 15 + vug, z1: 19 + vug, farve: 0x9fd8f5 },
      ];
      tegnKasser(g, x, y, ex, ey, krop, { laengde: 0, bredde: 0 });
      // Skinner på dækket.
      for (const s of [-0.12, 0.12]) {
        const a = iso(x - ex * (L / 2 - 0.05) - ey * s, y - ey * (L / 2 - 0.05) + ex * s, 1.5 + vug);
        const b = iso(x + ex * (L / 2 - 0.05) - ey * s, y + ey * (L / 2 - 0.05) + ex * s, 1.5 + vug);
        g.lineStyle(2.4, moerk(0x8d8f94, 45), 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    });
  }

  fjern(): void {
    this.kajer.destroy();
    for (const g of this.faerger) g.destroy();
    this.faerger.length = 0;
  }
}
