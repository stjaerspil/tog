/**
 * Vejbroerne (core/broer.ts) på kortet:
 * - En vippebro: to vipper af asfalt med rødt og hvidt rækværk, hængslet i hver sin bred. Når broen åbner, vipper de op,
 *   og vandet ses mellem dem. Ved hvert hængsel står et lille brohus af sten.
 * - En højbro: en lang stenbro med buer ned i vandet, set fra siden, der vender mod os.
 *
 * Tegnes med Phasers Graphics som sporets håndtag. Dækket ligger lavt (bilerne kører oven på det), en vippe, der
 * er oppe, står foran det bag den.
 */
import Phaser from 'phaser';
import { DK, DR, type Side } from '../core/spor';
import type { Bro } from '../core/broer';
import { tileToScreen } from './iso';
import { SKALA } from './tegninger';
import { pyntDybde, vognDybde } from './dybde';
import { VEJ_BREDDE } from './vejTegning';

const INK = 0x2b2420;
const ASFALT = 0x7a7f87;
const STEN = 0xcbb894;
const STEN_MOERK = 0xa89572;
const VAND_MOERK = 0x2f86bd;
/** Under vejen (1,2), så bilerne kører oven på dækket, men over sporet. */
const DAEK_DYBDE = 1.25;
/** Skærmpunkter pr. tern langs en lige side (et ternets kant er 64 x 32 / 2). */
const TERN_PX = Math.hypot(32, 16);

type P = { x: number; y: number };
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

function polygon(g: Phaser.GameObjects.Graphics, pkt: P[], fyld: number, streg?: number, bredde = 2, alpha = 1): void {
  g.fillStyle(fyld, alpha);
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

export class VejBroLag {
  /** Dækket og højbroerne (tegnes kun, når broerne ændres). */
  private readonly fast: Phaser.GameObjects.Graphics;
  /** Hver vippebros to vipper (tegnes hvert billede, de bevæger sig). */
  private vipper = new Map<Bro, Phaser.GameObjects.Graphics[]>();
  private ting: Phaser.GameObjects.Graphics[] = [];
  private tegnet = new Map<Bro, number>();

  constructor(private readonly scene: Phaser.Scene) {
    this.fast = scene.add.graphics().setScale(SKALA).setDepth(DAEK_DYBDE);
  }

  /** Broerne er ændret: tegn dem forfra. */
  tegn(broer: readonly Bro[]): void {
    this.fast.clear();
    for (const t of this.ting) t.destroy();
    this.ting = [];
    for (const gs of this.vipper.values()) for (const g of gs) g.destroy();
    this.vipper.clear();
    this.tegnet.clear();
    for (const b of broer) {
      if (b.type === 'hoej') this.hoejbro(b);
      else {
        this.brohuse(b);
        this.vipper.set(b, [0, 1].map(() => this.scene.add.graphics().setScale(SKALA)));
      }
    }
    this.opdater(broer);
  }

  /** Vipperne (hvert billede): tegnes kun igen, når de har flyttet sig. */
  opdater(broer: readonly Bro[]): void {
    for (const b of broer) {
      const gs = this.vipper.get(b);
      if (!gs || this.tegnet.get(b) === b.aaben) continue;
      this.tegnet.set(b, b.aaben);
      const { a, z } = ender(b);
      const m = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
      this.vippe(gs[0], a, m, b.aaben);
      this.vippe(gs[1], z, m, b.aaben);
    }
  }

  /** En vippe fra hængslet `h` mod midten `m`, vippet op med andelen `aaben` (0 er nede, 1 er næsten lodret). */
  private vippe(g: Phaser.GameObjects.Graphics, h: P, m: P, aaben: number): void {
    g.clear();
    const v = aaben * 1.25;
    const dx = m.x - h.x;
    const dy = m.y - h.y;
    const l = Math.hypot(dx, dy);
    const ux = dx / l;
    const uy = dy / l;
    // På tværs af broen.
    const tx = -uy;
    const ty = ux;
    const B = VEJ_BREDDE + 0.08;
    const enden = { x: h.x + dx * Math.cos(v), y: h.y + dy * Math.cos(v) };
    const hoejde = l * TERN_PX * Math.sin(v);
    const hj = (p: P, s: number, z: number) => iso(p.x + tx * B * s, p.y + ty * B * s, z);
    // Oppe står vippen foran det bag hængslet. Nede ligger den som dækket.
    const hk = Math.round(h.x - ux * 0.01);
    const hr = Math.round(h.y - uy * 0.01);
    g.setDepth(aaben > 0.01 ? pyntDybde(hk, hr) + 0.2 : DAEK_DYBDE + 0.01);
    const top = [hj(h, -1, 0), hj(enden, -1, hoejde), hj(enden, 1, hoejde), hj(h, 1, 0)];
    // Undersiden ses, når vippen er oppe.
    if (aaben > 0.01) polygon(g, top.map((p) => ({ x: p.x, y: p.y + 4 })), 0x4c5056, INK, 1.6);
    polygon(g, top, ASFALT, INK, 2);
    // Den hvide midterstribe og rækværket i rødt og hvidt.
    const c0 = iso(h.x, h.y, 0);
    const c1 = iso(enden.x, enden.y, hoejde);
    g.lineStyle(1.8, 0xffffff, 0.9);
    g.lineBetween(c0.x + (c1.x - c0.x) * 0.15, c0.y + (c1.y - c0.y) * 0.15, c0.x + (c1.x - c0.x) * 0.75, c0.y + (c1.y - c0.y) * 0.75);
    for (const s of [-1, 1]) {
      const a = hj(h, s, 0);
      const e = hj(enden, s, hoejde);
      for (let i = 0; i < 4; i++) {
        const t0 = i / 4;
        const t1 = (i + 1) / 4;
        g.lineStyle(3.2, i % 2 === 0 ? 0xe8483d : 0xffffff, 1);
        g.lineBetween(a.x + (e.x - a.x) * t0, a.y + (e.y - a.y) * t0 - 5, a.x + (e.x - a.x) * t1, a.y + (e.y - a.y) * t1 - 5);
      }
    }
  }

  /** Et lille brohus af sten ved hvert hængsel, i den side, der vender væk fra os. */
  private brohuse(b: Bro): void {
    const { a, z, tvaers } = ender(b);
    const B = VEJ_BREDDE + 0.26;
    for (const h of [a, z]) {
      const p = { x: h.x - tvaers.x * B, y: h.y - tvaers.y * B };
      const g = this.scene.add.graphics().setScale(SKALA).setDepth(vognDybde(p.x, p.y));
      this.ting.push(g);
      const s = 0.14;
      const hj = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => ({ x: p.x + x, y: p.y + y }));
      const bund = hj.map((q) => iso(q.x, q.y, 0));
      const top = hj.map((q) => iso(q.x, q.y, 20));
      polygon(g, [bund[3], bund[2], top[2], top[3]], STEN_MOERK, INK, 1.6);
      polygon(g, [bund[2], bund[1], top[1], top[2]], STEN, INK, 1.6);
      // Et rødt tag.
      const spids = iso(p.x, p.y, 30);
      polygon(g, [top[3], top[2], spids], 0xc23b30, INK, 1.6);
      polygon(g, [top[2], top[1], spids], 0xe8483d, INK, 1.6);
      // Et lille vindue.
      const w = iso(p.x + s, p.y, 12);
      g.fillStyle(0x9fd8f5, 1);
      g.fillRect(w.x - 2, w.y - 2.5, 4, 5);
    }
  }

  /** En højbro: stenbuer ned i vandet på den side, der vender mod os, og dækket oven på. */
  private hoejbro(b: Bro): void {
    const g = this.fast;
    const { a, z, tvaers } = ender(b);
    const B = VEJ_BREDDE + 0.1;
    const foran = (p: P, h = 0) => iso(p.x + tvaers.x * B, p.y + tvaers.y * B, h);
    const bag = (p: P, h = 0) => iso(p.x - tvaers.x * B, p.y - tvaers.y * B, h);
    const DYB = 16;
    // Skyggen på vandet.
    polygon(g, [foran(a, -DYB - 4), foran(z, -DYB - 4), bag(z, -6), bag(a, -6)], 0x000000, undefined, 0, 0.15);
    // Siden mod os med buer: stenen, og mørkt vand under hver bue.
    polygon(g, [foran(a), foran(z), foran(z, -DYB), foran(a, -DYB)], STEN_MOERK, INK, 2);
    const n = b.tern.length;
    for (let i = 0; i < n; i++) {
      const t0 = (i + 0.18) / n;
      const t1 = (i + 0.82) / n;
      const pkt: P[] = [];
      for (let j = 0; j <= 10; j++) {
        const t = t0 + ((t1 - t0) * j) / 10;
        const q = { x: a.x + (z.x - a.x) * t, y: a.y + (z.y - a.y) * t };
        const u = (j / 10) * 2 - 1;
        pkt.push(foran(q, -DYB + (DYB - 4) * Math.sqrt(1 - u * u)));
      }
      polygon(g, pkt, VAND_MOERK, INK, 1.4);
    }
    // Dækket og rækværket.
    polygon(g, [bag(a), bag(z), foran(z), foran(a)], ASFALT, INK, 2);
    const m0 = iso(a.x, a.y);
    const m1 = iso(z.x, z.y);
    const stk = n * 2;
    for (let i = 0; i < stk; i++) {
      if (i % 2 === 1) continue;
      g.lineStyle(1.8, 0xffffff, 0.9);
      g.lineBetween(m0.x + ((m1.x - m0.x) * (i + 0.3)) / stk, m0.y + ((m1.y - m0.y) * (i + 0.3)) / stk, m0.x + ((m1.x - m0.x) * (i + 0.9)) / stk, m0.y + ((m1.y - m0.y) * (i + 0.9)) / stk);
    }
    for (const side of [bag, foran]) {
      const p0 = side(a);
      const p1 = side(z);
      g.lineStyle(3, INK, 1);
      g.lineBetween(p0.x, p0.y - 6, p1.x, p1.y - 6);
      g.lineStyle(1.6, 0xf4f1ea, 1);
      g.lineBetween(p0.x, p0.y - 6, p1.x, p1.y - 6);
      for (let i = 0; i <= n * 2; i++) {
        const t = i / (n * 2);
        g.lineStyle(1.6, INK, 1);
        g.lineBetween(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t - 6);
      }
    }
  }

  fjern(): void {
    this.fast.destroy();
    for (const t of this.ting) t.destroy();
    for (const gs of this.vipper.values()) for (const g of gs) g.destroy();
    this.vipper.clear();
  }
}

/** Broens to ender ved bredderne (i ternenes tal) og retningen på tværs mod os. */
function ender(b: Bro): { a: P; z: P; tvaers: P } {
  const s: Side = b.side;
  const [k0, r0] = b.tern[0];
  const [k1, r1] = b.tern[b.tern.length - 1];
  const a = { x: k0 - DK[s] / 2, y: r0 - DR[s] / 2 };
  const z = { x: k1 + DK[s] / 2, y: r1 + DR[s] / 2 };
  // På tværs: mod øst eller syd, den side, der vender mod os.
  const tvaers = s === 2 ? { x: 0, y: 1 } : { x: 1, y: 0 };
  return { a, z, tvaers };
}
