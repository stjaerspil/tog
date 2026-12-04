/**
 * Køretøjer tegnet som kasser set skråt oppefra med Phasers Graphics, som togets vogne (SporLag.ts), så de drejer pænt
 * i alle retninger. En kasse har en midte langs køretøjet (`frem`), en længde og bredde i tern og en højde i pixel.
 */
import Phaser from 'phaser';
import { tileToScreen } from './iso';

const INK = 0x2b2420;

export interface Kasse {
  frem: number;
  laengde: number;
  bredde: number;
  z0: number;
  z1: number;
  farve: number;
  top?: number;
  /** Til siden af køretøjets midte (i tern, mod højre). */
  side?: number;
  /** Stregens bredde (1,6, hvis den ikke er sat). Små kasser (dyrenes ben) har en tyndere streg. */
  streg?: number;
}

type P = { x: number; y: number };

const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

export const moerk = (c: number, f: number) => Phaser.Display.Color.IntegerToColor(c).darken(f).color;

export function polygon(g: Phaser.GameObjects.Graphics, pkt: P[], fyld: number, streg?: number, bredde = 2): void {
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

/** Kassens fire hjørner på jorden: for-venstre, for-højre, bag-højre, bag-venstre. */
function hjoerner(x: number, y: number, rx: number, ry: number, k: Kasse): [number, number][] {
  const s = k.side ?? 0;
  const cx = x + rx * k.frem - ry * s;
  const cy = y + ry * k.frem + rx * s;
  const l = k.laengde / 2;
  const b = k.bredde / 2;
  return [
    [cx + rx * l - ry * b, cy + ry * l + rx * b],
    [cx + rx * l + ry * b, cy + ry * l - rx * b],
    [cx - rx * l + ry * b, cy - ry * l - rx * b],
    [cx - rx * l - ry * b, cy - ry * l + rx * b],
  ];
}

function kasse(g: Phaser.GameObjects.Graphics, x: number, y: number, rx: number, ry: number, k: Kasse): void {
  const h = hjoerner(x, y, rx, ry, k);
  const bund = h.map(([a, b]) => iso(a, b, k.z0));
  const top = h.map(([a, b]) => iso(a, b, k.z1));
  const s = k.side ?? 0;
  const mx = x + rx * k.frem - ry * s;
  const my = y + ry * k.frem + rx * s;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [ax, ay] = h[i];
    const [bx, by] = h[j];
    const nx = by - ay;
    const ny = -(bx - ax);
    const ud = nx * ((ax + bx) / 2 - mx) + ny * ((ay + by) / 2 - my) > 0 ? 1 : -1;
    // Kun de sider, der vender mod os (ned ad skærmen).
    if ((nx + ny) * ud <= 0) continue;
    const lys = (nx - ny) * ud > 0 ? 18 : 32;
    polygon(g, [bund[i], bund[j], top[j], top[i]], moerk(k.farve, lys), INK, k.streg ?? 1.6);
  }
  polygon(g, top, k.top ?? k.farve, INK, k.streg ?? 1.6);
}

/** Tegn et køretøj med midten i (x, y) og næsen i retningen (rx, ry), alt i ternenes tal, med en skygge under. */
export function tegnKasser(g: Phaser.GameObjects.Graphics, x: number, y: number, rx: number, ry: number, kasser: Kasse[], skygge: { laengde: number; bredde: number }): void {
  const sk = hjoerner(x, y, rx, ry, { frem: 0, ...skygge, z0: 0, z1: 0, farve: 0 });
  g.fillStyle(0x000000, 0.18);
  g.beginPath();
  sk.forEach(([a, b], i) => {
    const p = iso(a, b);
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  g.closePath();
  g.fillPath();
  // Bagfra: de laveste først, og af dem, der står lige højt, den bageste på skærmen først.
  const sorteret = [...kasser].sort((a, b) => a.z0 - b.z0 || (a.frem - b.frem) * (rx + ry) || ((a.side ?? 0) - (b.side ?? 0)) * (rx - ry));
  for (const k of sorteret) kasse(g, x, y, rx, ry, k);
}
