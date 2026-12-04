/**
 * Togenes tegninger: lokomotiver og vogne bygget af kasser, set skråt oppefra, så de drejer pænt i alle retninger.
 *
 * Her regnes kun fladerne ud (polygoner i designets pixel med en farve). TogLag (SporLag.ts) maler dem med Phaser på
 * kortet, og kataloget (ui/katalog.ts) maler dem på et lærred, så billederne i kataloget er de samme tog.
 */
import type { TogType } from '../core/togtyper';
import { tileToScreen } from './iso';

export type P = { x: number; y: number };

/** En kasse på en vogn: midten langs vognen (`frem`), bredden og længden i tern, og højden fra z0 til z1 i pixel. */
export interface Kasse {
  frem: number;
  laengde: number;
  bredde: number;
  z0: number;
  z1: number;
  farve: number;
  /** Farven på toppen (ellers samme som siderne). */
  top?: number;
  /** Toppen er et telt (en pyramide), der går `telt` pixel op. */
  telt?: number;
  /** Kun langsiderne (en stribe på siden) eller kun forenden (en rude), uden top. */
  kun?: 'sider' | 'for';
}

/** En flade, der skal males: hjørnerne og farven. Stregen er altid INK. */
export interface Flade {
  pkt: P[];
  fyld: number;
  alfa?: number;
  streg?: boolean;
}

export const INK = 0x2b2420;
const SORT = 0x3a3330;

/** En farve gjort mørkere: lysheden (HSL) sænkes `f` procentpoint, som Phasers Color.darken. */
export function moerk(c: number, f: number): number {
  const r = ((c >> 16) & 255) / 255;
  const g = ((c >> 8) & 255) / 255;
  const b = (c & 255) / 255;
  const maks = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (maks + min) / 2;
  const d = maks - min;
  if (d > 0) {
    s = l > 0.5 ? d / (2 - maks - min) : d / (maks + min);
    if (maks === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (maks === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  l = Math.max(0, l - f / 100);
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let rr = l;
  let gg = l;
  let bb = l;
  if (s > 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    rr = hue(p, q, h + 1 / 3);
    gg = hue(p, q, h);
    bb = hue(p, q, h - 1 / 3);
  }
  return (Math.round(rr * 255) << 16) | (Math.round(gg * 255) << 8) | Math.round(bb * 255);
}

/** Et punkt i ternenes tal i designets pixel, løftet `h` op. */
export const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

// ---------- Byggeklodserne ----------

const chassis = (l = 0.66): Kasse => ({ frem: 0, laengde: l, bredde: 0.4, z0: 2, z1: 9, farve: SORT });
/** En åben vogn (passagererne sidder i den). */
const aaben = (farve: number): Kasse[] => [chassis(), { frem: 0, laengde: 0.62, bredde: 0.37, z0: 9, z1: 21, farve, top: moerk(farve, 25) }];
/** En personvogn med tag. */
const person = (farve: number, tag: number): Kasse[] => [
  chassis(),
  { frem: 0, laengde: 0.62, bredde: 0.36, z0: 9, z1: 26, farve },
  { frem: 0, laengde: 0.66, bredde: 0.4, z0: 26, z1: 29, farve: tag },
];
/** En container på en flad vogn. */
const container = (farve: number): Kasse[] => [chassis(), { frem: 0, laengde: 0.6, bredde: 0.36, z0: 9, z1: 25, farve, top: moerk(farve, 12) }];
/** Træstammer på en flad vogn med stolper. */
const toemmer = (): Kasse[] => [
  chassis(),
  { frem: 0, laengde: 0.64, bredde: 0.4, z0: 9, z1: 11, farve: 0x8a5a33 },
  { frem: 0, laengde: 0.58, bredde: 0.32, z0: 11, z1: 20, farve: 0xb07a45, top: 0xe2b77d },
  { frem: 0.29, laengde: 0.04, bredde: 0.4, z0: 9, z1: 22, farve: SORT },
  { frem: -0.29, laengde: 0.04, bredde: 0.4, z0: 9, z1: 22, farve: SORT },
];
/** En tankvogn. */
const tank = (farve: number): Kasse[] => [
  chassis(),
  { frem: 0, laengde: 0.6, bredde: 0.34, z0: 9, z1: 22, farve, top: moerk(farve, 8) },
  { frem: 0, laengde: 0.1, bredde: 0.12, z0: 22, z1: 26, farve: SORT },
];
/** En cirkusvogn: et bur med et dyr og et stribet telt på taget. */
const cirkus = (farve: number, dyr: number): Kasse[] => [
  chassis(),
  { frem: 0, laengde: 0.62, bredde: 0.37, z0: 9, z1: 13, farve },
  { frem: 0, laengde: 0.2, bredde: 0.16, z0: 13, z1: 23, farve: dyr },
  { frem: 0.27, laengde: 0.05, bredde: 0.37, z0: 13, z1: 25, farve: 0xffd23f },
  { frem: -0.27, laengde: 0.05, bredde: 0.37, z0: 13, z1: 25, farve: 0xffd23f },
  { frem: 0, laengde: 0.62, bredde: 0.37, z0: 25, z1: 27, farve, telt: 12, top: 0xffffff },
];

// ---------- Lokomotiverne ----------

/** Et damplokomotiv: kedel med skorsten og dom foran, førerhus bagerst. */
const damp = (kedel: number, hus: number): Kasse[] => [
  chassis(0.7),
  { frem: 0.11, laengde: 0.4, bredde: 0.3, z0: 9, z1: 23, farve: kedel },
  { frem: 0.24, laengde: 0.08, bredde: 0.1, z0: 23, z1: 38, farve: SORT },
  { frem: 0.05, laengde: 0.09, bredde: 0.12, z0: 23, z1: 28, farve: 0xffd23f },
  { frem: 0.32, laengde: 0.06, bredde: 0.32, z0: 4, z1: 12, farve: 0xe8483d },
  { frem: -0.2, laengde: 0.27, bredde: 0.38, z0: 9, z1: 33, farve: hus },
  { frem: -0.2, laengde: 0.32, bredde: 0.43, z0: 33, z1: 37, farve: SORT },
];
/** Et lokomotiv som en lang kasse med førerhus i begge ender (diesel og el). */
const kasseLoko = (farve: number, tag: number, ekstra: Kasse[] = []): Kasse[] => [
  chassis(0.7),
  { frem: 0, laengde: 0.66, bredde: 0.38, z0: 9, z1: 28, farve },
  { frem: 0, laengde: 0.6, bredde: 0.34, z0: 28, z1: 31, farve: tag },
  { frem: 0.33, laengde: 0.012, bredde: 0.3, z0: 17, z1: 26, farve: 0xbfeaff, kun: 'for' },
  { frem: -0.33, laengde: 0.012, bredde: 0.3, z0: 17, z1: 26, farve: 0xbfeaff, kun: 'for' },
  ...ekstra,
];
/** Hurtigtogets lokomotiv: lav, spids næse. */
const hurtigLoko: Kasse[] = [
  chassis(0.72),
  { frem: -0.06, laengde: 0.56, bredde: 0.38, z0: 9, z1: 28, farve: 0xf4f1ea, top: 0xdcd6ca },
  { frem: 0.27, laengde: 0.16, bredde: 0.36, z0: 9, z1: 19, farve: 0xe8483d },
  { frem: 0.24, laengde: 0.1, bredde: 0.32, z0: 19, z1: 25, farve: 0x3a6fa8 },
  { frem: -0.06, laengde: 0.56, bredde: 0.39, z0: 12, z1: 15, farve: 0xe8483d, kun: 'sider' },
  { frem: -0.06, laengde: 0.4, bredde: 0.39, z0: 18, z1: 24, farve: 0x3a6fa8, kun: 'sider' },
];
const hurtigVogn = (): Kasse[] => [
  chassis(),
  { frem: 0, laengde: 0.64, bredde: 0.38, z0: 9, z1: 28, farve: 0xf4f1ea, top: 0xdcd6ca },
  { frem: 0, laengde: 0.64, bredde: 0.39, z0: 12, z1: 15, farve: 0xe8483d, kun: 'sider' },
  { frem: 0, laengde: 0.5, bredde: 0.39, z0: 18, z1: 24, farve: 0x3a6fa8, kun: 'sider' },
];

export interface TogTegning {
  loko: Kasse[];
  /** Vognene efter hinanden (gentages, hvis toget er længere). */
  vogne: Kasse[][];
  /** Lokomotivet ryger (damp): skorstenens sted langs lokomotivet og højden. */
  roeg?: { frem: number; z: number };
}

export const TEGNINGER: Record<TogType, TogTegning> = {
  damp: {
    loko: damp(0x4a5d78, 0xe8483d),
    vogne: [person(0xe0663f, 0x7a716c), person(0x4fae5e, 0x7a716c)],
    roeg: { frem: 0.24, z: 38 },
  },
  brio: {
    loko: damp(0x2f6fd6, 0xe8483d),
    vogne: [aaben(0xffd23f), aaben(0x5cb848)],
    roeg: { frem: 0.24, z: 38 },
  },
  hurtig: { loko: hurtigLoko, vogne: [hurtigVogn()] },
  el: {
    loko: kasseLoko(0x2f6fd6, 0x8f99a3, [
      { frem: 0, laengde: 0.18, bredde: 0.04, z0: 31, z1: 40, farve: SORT },
      { frem: 0, laengde: 0.26, bredde: 0.26, z0: 40, z1: 42, farve: SORT },
    ]),
    vogne: [person(0x2f6fd6, 0x8f99a3), person(0x5aa0e8, 0x8f99a3)],
  },
  cirkus: {
    loko: damp(0xe8483d, 0xffd23f),
    vogne: [cirkus(0xe8483d, 0xe2a04a), cirkus(0x2f6fd6, 0x9b9b9b), cirkus(0x5cb848, 0xf08bb4), cirkus(0x8e5cc8, 0xf0c33c)],
    roeg: { frem: 0.24, z: 38 },
  },
  gods: {
    loko: kasseLoko(0xf08a24, 0x3a3330),
    vogne: [container(0x2f6fd6), container(0xe8483d), container(0x5cb848), container(0xffd23f)],
  },
  toemmer: { loko: kasseLoko(0x2e6b3a, 0x3a3330), vogne: [toemmer()] },
  tank: { loko: kasseLoko(0xffd23f, 0x3a3330), vogne: [tank(0x3a3330), tank(0xd9d2c4)] },
};

/** Tegningen af vognen nummer `nr` (0 er lokomotivet). */
export function vognTegning(type: TogType, nr: number): Kasse[] {
  const t = TEGNINGER[type] ?? TEGNINGER.brio;
  return nr === 0 ? t.loko : t.vogne[(nr - 1) % t.vogne.length];
}

// ---------- Fladerne ----------

function hjoerner(x: number, y: number, rx: number, ry: number, k: Kasse): [number, number][] {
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

function kasse(ud: Flade[], x: number, y: number, rx: number, ry: number, k: Kasse): void {
  const h = hjoerner(x, y, rx, ry, k);
  const bund = h.map(([a, b]) => iso(a, b, k.z0));
  const top = h.map(([a, b]) => iso(a, b, k.z1));
  const cx = x + rx * k.frem;
  const cy = y + ry * k.frem;
  // De sider, der vender mod os (ned ad skærmen), tegnes. Siden fra hjørne i til i + 1 har sin normal udad.
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [ax, ay] = h[i];
    const [bx, by] = h[j];
    const nx = by - ay;
    const ny = -(bx - ax);
    const ud1 = nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) > 0 ? 1 : -1;
    // Skærmens y for normalen: (nx + ny) * 16. Peger den nedad, ser vi siden.
    if ((nx + ny) * ud1 <= 0) continue;
    if (k.kun === 'sider' && i % 2 === 0) continue;
    if (k.kun === 'for' && i !== (k.frem >= 0 ? 0 : 2)) continue;
    const lys = (nx - ny) * ud1 > 0 ? 18 : 32;
    ud.push({ pkt: [bund[i], bund[j], top[j], top[i]], fyld: moerk(k.farve, lys), streg: true });
  }
  if (k.kun) return;
  if (!k.telt) {
    ud.push({ pkt: top, fyld: k.top ?? k.farve, streg: true });
    return;
  }
  // Et telt: fire trekanter op til spidsen, skiftevis i kassens farve og hvid (striber).
  const spids = iso(cx, cy, k.z1 + k.telt);
  const sider = [0, 1, 2, 3]
    .map((i) => {
      const j = (i + 1) % 4;
      const my = (top[i].y + top[j].y) / 2;
      return { i, j, my };
    })
    .sort((a, b) => a.my - b.my);
  for (const { i, j } of sider) {
    const farve = i % 2 === 0 ? k.farve : (k.top ?? 0xffffff);
    ud.push({ pkt: [top[i], top[j], spids], fyld: moerk(farve, 6), streg: true });
  }
}

/** Fladerne for en vogn med midten i (x, y) og næsen i retningen (rx, ry), alt i ternenes tal. Skyggen først. */
export function vognFlader(x: number, y: number, rx: number, ry: number, kasser: Kasse[]): Flade[] {
  const ud: Flade[] = [];
  const sk = hjoerner(x, y, rx, ry, { frem: 0, laengde: 0.76, bredde: 0.48, z0: 0, z1: 0, farve: 0 });
  ud.push({ pkt: sk.map(([a, b]) => iso(a, b)), fyld: 0x000000, alfa: 0.18 });
  // Kasserne bagfra: dem, der står længst tilbage på skærmen, først.
  const sorteret = [...kasser].sort((a, b) => a.z0 - b.z0 || (a.frem - b.frem) * (rx + ry));
  for (const k of sorteret) kasse(ud, x, y, rx, ry, k);
  return ud;
}
