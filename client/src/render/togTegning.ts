/**
 * Togenes tegninger: lokomotiver og vogne bygget af enkle former set skråt oppefra, så de drejer pænt i alle
 * retninger: kasser, runde rør (kedler, tanke, stammer, tage), lodrette rør (skorstene, halse), kugler (hoveder,
 * lygter), hjul og streger (stænger, snabler).
 *
 * Her regnes kun fladerne ud (polygoner og streger i designets pixel med en farve). TogLag (SporLag.ts) maler dem med
 * Phaser på kortet, og kataloget (ui/katalog.ts) maler dem på et lærred, så billederne i kataloget er de samme tog.
 */
import type { TogType } from '../core/togtyper';
import { tileToScreen } from './iso';

export type P = { x: number; y: number };

/** Fælles for alle dele: `orden` bestemmer, hvornår delen males (lav først). Ellers bruges højden, delen starter i. */
interface Fælles {
  farve: number;
  orden?: number;
}

/** En kasse: midten langs vognen (`frem`), bredden og længden i tern, og højden fra z0 til z1 i pixel. */
export interface Kasse extends Fælles {
  k?: 'kasse';
  frem: number;
  laengde: number;
  bredde: number;
  z0: number;
  z1: number;
  /** Til siden (i tern, positiv er venstre set i kørselsretningen). */
  side?: number;
  /** Farven på toppen (ellers samme som siderne). */
  top?: number;
  /** Toppen er et telt (en pyramide), der går `telt` pixel op. */
  telt?: number;
  /** Kun langsiderne (en stribe på siden) eller kun forenden (en rude), uden top. */
  kun?: 'sider' | 'for';
}

/** Et rundt rør på langs af vognen (en kedel, en tank, en stamme, et rundt tag). */
export interface Roer extends Fælles {
  k: 'roer';
  fra: number;
  til: number;
  /** Radius i pixel og midtens højde. */
  r: number;
  z: number;
  side?: number;
  /** Lodret skala (et fladt tag er under 1). */
  fladt?: number;
  /** Kun den øverste halvdel (et tag). */
  halv?: boolean;
  /** Farven på enderne. */
  ende?: number;
}

/** Et lodret rør (en skorsten, en hals). */
export interface Stander extends Fælles {
  k: 'stander';
  frem: number;
  side?: number;
  r: number;
  z0: number;
  z1: number;
  top?: number;
  /** Siden er på den side af toget, der vender mod os (se `naer`). */
  naer?: boolean;
}

/** En kugle (et hoved, en lygte, en dom). Radius i pixel. */
export interface Kugle extends Fælles {
  k: 'kugle';
  frem: number;
  side?: number;
  z: number;
  r: number;
  /** `side` gælder mod os (den side af toget, vi ser). */
  naer?: boolean;
  /** Ingen glans og ingen streg (små prikker som øjne og pletter). */
  prik?: boolean;
}

/** Hjulene på den side, vi ser: midten langs vognen for hvert hjul, radius og højde i pixel. */
export interface Hjul extends Fælles {
  k: 'hjul';
  frem: number[];
  r: number;
  z: number;
  /** Stangen mellem hjulene (damplokomotiv). */
  stang?: number;
}

/** En tyk streg gennem punkter [frem, side, z] (en snabel, en strømaftager). */
export interface Linje extends Fælles {
  k: 'linje';
  pkt: [number, number, number][];
  bredde: number;
  naer?: boolean;
}

export type Del = Kasse | Roer | Stander | Kugle | Hjul | Linje;

/** En flade, der skal males: hjørnerne og farven. `streg` er en kontur i INK. `linje` er en streg med den bredde. */
export interface Flade {
  pkt: P[];
  fyld: number;
  alfa?: number;
  streg?: boolean;
  linje?: number;
}

export const INK = 0x2b2420;
const SORT = 0x3a3330;
const ROED = 0xd23a2f;
const GUL = 0xffd23f;
const LYS = 0xfff3b0;
const RUDE = 0xbfeaff;
/** Fra pixel til tern på tværs af toget (et tern er ca. 34 pixel bredt set skråt). */
const PX = 1 / 34;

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


// ---------- Lys og synlighed ----------

/** Retningen mod os (beskueren): ned ad skærmen og oppefra. */
const SE = { x: 0.612, y: 0.612, z: 0.5 };
/** Lyset kommer oppefra og lidt fra højre på skærmen. */
const LYSET = (() => {
  const v = { x: 0.6, y: -0.3, z: 0.9 };
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
})();
type V3 = { x: number; y: number; z: number };
const ses = (n: V3) => n.x * SE.x + n.y * SE.y + n.z * SE.z > 0.02;
/** Hvor meget mørkere en flade med normalen n er (0 er fuldt lys). */
const skygge = (n: V3) => Math.max(0, Math.min(38, 30 * (0.85 - (n.x * LYSET.x + n.y * LYSET.y + n.z * LYSET.z))));

// ---------- Byggeklodserne ----------

const chassis = (l = 0.66, farve = SORT): Kasse => ({ frem: 0, laengde: l, bredde: 0.36, z0: 5, z1: 10, farve });
/** To par små hjul under en vogn. */
const boggier = (farve = SORT): Hjul => ({ k: 'hjul', frem: [-0.2, 0.2], r: 4.5, z: 5, farve, orden: 60 });
/** Et rundt tag på langs. */
const tag = (z: number, farve: number, l = 0.64, b = 0.38): Roer => ({ k: 'roer', fra: -l / 2, til: l / 2, r: (b / 2) / PX, z, fladt: 0.35, halv: true, farve, orden: z });
/** Ruder som en stribe på siderne. */
const ruder = (z0: number, z1: number, l = 0.5, b = 0.37): Kasse => ({ frem: 0, laengde: l, bredde: b, z0, z1, farve: RUDE, kun: 'sider', orden: 30 });

/** En åben vogn (passagererne sidder i den). */
const aaben = (farve: number): Del[] => [chassis(), boggier(), { frem: 0, laengde: 0.62, bredde: 0.37, z0: 10, z1: 21, farve, top: moerk(farve, 25) }];
/** En personvogn med ruder og rundt tag. */
const person = (farve: number, tagfarve: number): Del[] => [
  chassis(),
  boggier(),
  { frem: 0, laengde: 0.62, bredde: 0.36, z0: 10, z1: 27, farve },
  ruder(17, 23),
  { frem: 0, laengde: 0.62, bredde: 0.37, z0: 12, z1: 13.5, farve: GUL, kun: 'sider', orden: 31 },
  tag(27, tagfarve),
];
/** En container på en flad vogn. */
const container = (farve: number): Del[] => [
  chassis(),
  boggier(),
  { frem: 0, laengde: 0.6, bredde: 0.36, z0: 10, z1: 26, farve, top: moerk(farve, 12) },
  ...[-0.2, -0.1, 0, 0.1, 0.2].map((f): Kasse => ({ frem: f, laengde: 0.012, bredde: 0.37, z0: 11, z1: 25, farve: moerk(farve, 14), kun: 'sider', orden: 30 })),
];
/** Tre træstammer på en flad vogn med stolper. */
const toemmer = (): Del[] => [
  chassis(),
  boggier(),
  { frem: 0, laengde: 0.64, bredde: 0.38, z0: 10, z1: 12, farve: 0x8a5a33 },
  { k: 'roer', fra: -0.3, til: 0.3, r: 4.5, z: 16.5, side: 0.09, farve: 0x9c6a3c, ende: 0xf0c890 },
  { k: 'roer', fra: -0.3, til: 0.3, r: 4.5, z: 16.5, side: -0.09, farve: 0x9c6a3c, ende: 0xf0c890 },
  { k: 'roer', fra: -0.3, til: 0.3, r: 4.5, z: 24.5, farve: 0xa8743f, ende: 0xf0c890, orden: 20 },
  { k: 'stander', frem: 0.31, side: 0.17, r: 1.5, z0: 10, z1: 26, farve: SORT, naer: true, orden: 40 },
  { k: 'stander', frem: -0.31, side: 0.17, r: 1.5, z0: 10, z1: 26, farve: SORT, naer: true, orden: 40 },
];
/** En tankvogn: en rund tank med en dom. */
const tank = (farve: number): Del[] => [
  chassis(),
  boggier(),
  { k: 'roer', fra: -0.3, til: 0.3, r: 9, z: 19, farve, ende: moerk(farve, 8) },
  { k: 'stander', frem: 0, r: 3.5, z0: 26, z1: 31, farve: moerk(farve, 10), orden: 40 },
];

// ---------- Cirkustoget: bure med dyr, der stikker hovedet op af taget ----------

/** Et cirkusbur: en farvet vogn med guldstribe, tremmer og et tag med hul til dyret. */
const bur = (farve: number): Del[] => [
  chassis(0.66, ROED),
  boggier(ROED),
  { frem: 0, laengde: 0.62, bredde: 0.37, z0: 10, z1: 26, farve, top: moerk(farve, 20) },
  { frem: 0, laengde: 0.63, bredde: 0.38, z0: 11, z1: 14, farve: GUL, kun: 'sider', orden: 30 },
  { frem: 0, laengde: 0.5, bredde: 0.38, z0: 15, z1: 24, farve: 0x3a2a24, kun: 'sider', orden: 30 },
  ...[-0.2, -0.1, 0, 0.1, 0.2].map((f): Linje => ({ k: 'linje', pkt: [[f, 0.19, 15], [f, 0.19, 24]], bredde: 2, farve: GUL, naer: true, orden: 31 })),
  { frem: 0, laengde: 0.66, bredde: 0.41, z0: 26, z1: 29, farve: GUL, top: farve, orden: 26 },
];

/** En elefant: et gråt hoved med store ører, der løfter snablen op over taget. */
const elefant = (farve: number): Del[] => {
  const graa = 0x9aa3ad;
  return [
    ...bur(farve),
    { k: 'kugle', frem: 0.02, side: 0.17, z: 37, r: 7, farve: moerk(graa, 8), orden: 90 },
    { k: 'kugle', frem: 0.02, side: -0.17, z: 37, r: 7, farve: moerk(graa, 8), orden: 90 },
    { k: 'kugle', frem: 0.05, z: 36, r: 9, farve: graa, orden: 91 },
    { k: 'kugle', frem: 0.1, side: 0.07, z: 39, r: 1.6, farve: INK, naer: true, prik: true, orden: 92 },
    {
      k: 'linje',
      pkt: [[0.12, 0, 32], [0.19, 0, 28], [0.25, 0, 31], [0.27, 0, 38], [0.25, 0, 43]],
      bredde: 4.5,
      farve: graa,
      orden: 93,
    },
    { k: 'linje', pkt: [[0.11, 0.06, 30], [0.17, 0.08, 30]], bredde: 2.2, farve: 0xfffaf0, naer: true, orden: 94 },
  ];
};

/** En giraf: en lang plettet hals op gennem taget og et hoved med små horn. */
const giraf = (farve: number): Del[] => {
  const gul = 0xf2c14e;
  const brun = 0xa0602c;
  return [
    ...bur(farve),
    { k: 'stander', frem: 0.02, r: 3.2, z0: 28, z1: 52, farve: gul, orden: 80 },
    ...[33, 40, 47].map((z, i): Kugle => ({ k: 'kugle', frem: 0.02 + (i % 2 ? 0.02 : -0.01), side: 0.08, z, r: 1.7, farve: brun, naer: true, prik: true, orden: 81 })),
    { k: 'linje', pkt: [[0.02, 0.03, 56], [0.01, 0.04, 62]], bredde: 1.6, farve: brun, orden: 82 },
    { k: 'linje', pkt: [[0.02, -0.03, 56], [0.01, -0.04, 62]], bredde: 1.6, farve: brun, orden: 82 },
    { k: 'kugle', frem: 0.01, side: 0.04, z: 62, r: 1.6, farve: brun, orden: 83 },
    { k: 'kugle', frem: 0.01, side: -0.04, z: 62, r: 1.6, farve: brun, orden: 83 },
    { k: 'kugle', frem: 0.04, z: 55, r: 5.5, farve: gul, orden: 84 },
    { k: 'kugle', frem: 0.11, z: 53, r: 4, farve: 0xf6d98a, orden: 85 },
    { k: 'kugle', frem: 0.06, side: 0.06, z: 57, r: 1.4, farve: INK, naer: true, prik: true, orden: 86 },
  ];
};

/** En løve med manke. */
const loeve = (farve: number): Del[] => [
  ...bur(farve),
  { k: 'kugle', frem: 0.04, z: 36, r: 9.5, farve: 0xb5652a, orden: 90 },
  { k: 'kugle', frem: 0.08, z: 35, r: 6.5, farve: 0xf0b44c, orden: 91 },
  { k: 'kugle', frem: 0.14, z: 33, r: 3, farve: 0xf6d98a, orden: 92 },
  { k: 'kugle', frem: 0.11, side: 0.05, z: 37.5, r: 1.4, farve: INK, naer: true, prik: true, orden: 93 },
];

// ---------- Lokomotiverne ----------

/** Et damplokomotiv: rød ramme, tre store røde hjul med stang, rund kedel med skorsten og dom, lygter og førerhus. */
const damp = (kedel: number, hus: number, ramme = ROED): Del[] => [
  { frem: 0.02, laengde: 0.7, bredde: 0.34, z0: 5, z1: 10, farve: ramme },
  { frem: 0.35, laengde: 0.04, bredde: 0.38, z0: 5, z1: 11, farve: ramme },
  { k: 'hjul', frem: [-0.15, 0.1], r: 6.5, z: 6.5, farve: ramme, stang: 0xd9d2c4, orden: 60 },
  { k: 'hjul', frem: [0.29], r: 3.6, z: 3.6, farve: ramme, orden: 59 },
  { k: 'roer', fra: -0.1, til: 0.33, r: 9, z: 19, farve: kedel, ende: moerk(kedel, 10) },
  // Bånd rundt om kedlen.
  { k: 'roer', fra: 0.05, til: 0.075, r: 9.4, z: 19, farve: GUL, orden: 11 },
  { k: 'roer', fra: 0.2, til: 0.225, r: 9.4, z: 19, farve: GUL, orden: 11 },
  { k: 'stander', frem: 0.27, r: 3.5, z0: 26, z1: 38, farve: kedel, top: SORT, orden: 40 },
  { k: 'stander', frem: 0.27, r: 5, z0: 36, z1: 40, farve: moerk(kedel, 8), top: SORT, orden: 41 },
  { k: 'kugle', frem: 0.1, z: 29, r: 4.5, farve: GUL, orden: 42 },
  { k: 'kugle', frem: 0.355, side: 0.11, z: 12, r: 2.6, farve: LYS, orden: 70 },
  { k: 'kugle', frem: 0.355, side: -0.11, z: 12, r: 2.6, farve: LYS, orden: 70 },
  { frem: -0.22, laengde: 0.25, bredde: 0.38, z0: 10, z1: 33, farve: hus },
  { frem: -0.22, laengde: 0.16, bredde: 0.39, z0: 22, z1: 29, farve: RUDE, kun: 'sider', orden: 30 },
  tag(33, SORT, 0.3, 0.44),
];

/** Et dieselllokomotiv: lang motorhjelm foran og et førerhus med ruder. */
const diesel = (farve: number, tagfarve: number): Del[] => [
  chassis(0.7),
  { k: 'hjul', frem: [-0.25, -0.12, 0.12, 0.25], r: 3.8, z: 4.5, farve: SORT, orden: 60 },
  { frem: 0.08, laengde: 0.48, bredde: 0.3, z0: 10, z1: 23, farve },
  { k: 'roer', fra: -0.16, til: 0.32, r: 0.15 / PX, z: 23, fladt: 0.3, halv: true, farve, orden: 23 },
  { frem: 0.08, laengde: 0.49, bredde: 0.31, z0: 13, z1: 15, farve: GUL, kun: 'sider', orden: 30 },
  { frem: -0.22, laengde: 0.22, bredde: 0.36, z0: 10, z1: 31, farve },
  { frem: -0.22, laengde: 0.14, bredde: 0.37, z0: 22, z1: 28, farve: RUDE, kun: 'sider', orden: 30 },
  { frem: -0.109, laengde: 0.004, bredde: 0.26, z0: 22, z1: 28, farve: RUDE, kun: 'for', orden: 31 },
  tag(31, tagfarve, 0.26, 0.4),
  { k: 'kugle', frem: 0.33, side: 0.1, z: 14, r: 2.4, farve: LYS, orden: 70 },
  { k: 'kugle', frem: 0.33, side: -0.1, z: 14, r: 2.4, farve: LYS, orden: 70 },
];

/** Et ellokomotiv: en lang kasse med ruder i begge ender og en strømaftager på taget. */
const elLoko = (farve: number): Del[] => [
  chassis(0.7),
  { k: 'hjul', frem: [-0.25, -0.12, 0.12, 0.25], r: 3.8, z: 4.5, farve: SORT, orden: 60 },
  { frem: 0, laengde: 0.66, bredde: 0.37, z0: 10, z1: 29, farve },
  { frem: 0, laengde: 0.67, bredde: 0.38, z0: 13, z1: 15, farve: 0xffffff, kun: 'sider', orden: 30 },
  { frem: 0, laengde: 0.4, bredde: 0.38, z0: 19, z1: 25, farve: RUDE, kun: 'sider', orden: 30 },
  { frem: 0.33, laengde: 0.01, bredde: 0.3, z0: 18, z1: 26, farve: RUDE, kun: 'for', orden: 31 },
  { frem: -0.33, laengde: 0.01, bredde: 0.3, z0: 18, z1: 26, farve: RUDE, kun: 'for', orden: 31 },
  tag(29, 0x8f99a3, 0.66, 0.38),
  { k: 'linje', pkt: [[-0.1, 0, 33], [0.04, 0, 43], [-0.08, 0, 50]], bredde: 1.8, farve: SORT, orden: 95 },
  { k: 'linje', pkt: [[-0.16, 0, 50], [0, 0, 50]], bredde: 2.2, farve: SORT, orden: 96 },
  { k: 'kugle', frem: 0.335, side: 0.11, z: 14, r: 2.2, farve: LYS, orden: 70 },
  { k: 'kugle', frem: 0.335, side: -0.11, z: 14, r: 2.2, farve: LYS, orden: 70 },
];

/** Hurtigtogets lokomotiv: hvidt med rød næse, et blåt vinduesbånd og en strømlinet front. */
const hurtigLoko: Del[] = [
  chassis(0.72),
  { k: 'hjul', frem: [-0.25, -0.12, 0.12, 0.25], r: 3.8, z: 4.5, farve: SORT, orden: 60 },
  { frem: -0.05, laengde: 0.58, bredde: 0.37, z0: 10, z1: 28, farve: 0xf4f1ea },
  tag(28, 0xdcd6ca, 0.58, 0.37),
  { k: 'roer', fra: 0.24, til: 0.36, r: 0.185 / PX, z: 10, fladt: 0.95, halv: true, farve: ROED, ende: moerk(ROED, 10), orden: 12 },
  { frem: -0.05, laengde: 0.59, bredde: 0.38, z0: 12, z1: 15, farve: ROED, kun: 'sider', orden: 30 },
  { frem: -0.05, laengde: 0.44, bredde: 0.38, z0: 18, z1: 24, farve: 0x3a6fa8, kun: 'sider', orden: 30 },
  { frem: 0.24, laengde: 0.006, bredde: 0.3, z0: 18, z1: 26, farve: 0x3a6fa8, kun: 'for', orden: 31 },
  { k: 'kugle', frem: 0.37, side: 0.1, z: 11, r: 2.4, farve: LYS, orden: 70 },
  { k: 'kugle', frem: 0.37, side: -0.1, z: 11, r: 2.4, farve: LYS, orden: 70 },
];
const hurtigVogn = (): Del[] => [
  chassis(),
  boggier(),
  { frem: 0, laengde: 0.64, bredde: 0.37, z0: 10, z1: 28, farve: 0xf4f1ea },
  tag(28, 0xdcd6ca),
  { frem: 0, laengde: 0.65, bredde: 0.38, z0: 12, z1: 15, farve: ROED, kun: 'sider', orden: 30 },
  { frem: 0, laengde: 0.52, bredde: 0.38, z0: 18, z1: 24, farve: 0x3a6fa8, kun: 'sider', orden: 30 },
];

export interface TogTegning {
  loko: Del[];
  /** Vognene efter hinanden (gentages, hvis toget er længere). */
  vogne: Del[][];
  /** Lokomotivet ryger: skorstenens top langs lokomotivet og højden. */
  roeg?: { frem: number; z: number };
}

const DAMP_ROEG = { frem: 0.27, z: 40 };

export const TEGNINGER: Record<TogType, TogTegning> = {
  damp: {
    loko: damp(0x2f3a4a, 0x2f3a4a),
    vogne: [person(0xc0392b, 0x5a5250), person(0x2e7d4f, 0x5a5250)],
    roeg: DAMP_ROEG,
  },
  // Et legetøjstog af lyst træ med et grønt lokomotiv.
  trae: {
    loko: damp(0x2e7d4f, 0xffd23f),
    vogne: [aaben(0xd9a35f), aaben(0xc08a4c)],
    roeg: DAMP_ROEG,
  },
  hurtig: { loko: hurtigLoko, vogne: [hurtigVogn()] },
  el: { loko: elLoko(0x2f6fd6), vogne: [person(0x2f6fd6, 0x8f99a3), person(0x5aa0e8, 0x8f99a3)] },
  cirkus: {
    loko: damp(0xe8483d, 0x2f6fd6, 0xffd23f),
    vogne: [elefant(0x2f6fd6), giraf(0x5cb848), elefant(0x8e5cc8), loeve(0xe8483d), giraf(0xf08a24)],
    roeg: DAMP_ROEG,
  },
  gods: { loko: diesel(0xf08a24, SORT), vogne: [container(0x2f6fd6), container(0xe8483d), container(0x5cb848), container(0xffd23f)] },
  toemmer: { loko: diesel(0x2e7d4f, SORT), vogne: [toemmer()] },
  tank: { loko: diesel(0xffd23f, SORT), vogne: [tank(0x3a3330), tank(0xd9d2c4)] },
};

/** Tegningen af vognen nummer `nr` (0 er lokomotivet). */
export function vognTegning(type: TogType, nr: number): Del[] {
  const t = TEGNINGER[type] ?? TEGNINGER.trae;
  return nr === 0 ? t.loko : t.vogne[(nr - 1) % t.vogne.length];
}

// ---------- Fladerne ----------

/** Vognens retning: midten (x, y), fremad (rx, ry) og til venstre (lx, ly), alt i ternenes tal. */
interface Ret {
  x: number;
  y: number;
  rx: number;
  ry: number;
  lx: number;
  ly: number;
  /** Fortegnet for den side, der vender mod os (+1 er venstre). */
  naer: number;
}

const sted = (o: Ret, frem: number, side: number, z: number): P => iso(o.x + o.rx * frem + o.lx * side, o.y + o.ry * frem + o.ly * side, z);

function kasse(ud: Flade[], o: Ret, k: Kasse): void {
  const s0 = k.side ?? 0;
  const l = k.laengde / 2;
  const b = k.bredde / 2;
  // rundt om kassen: for-venstre, for-højre, bag-højre, bag-venstre
  const hj: [number, number][] = [
    [k.frem + l, s0 + b],
    [k.frem + l, s0 - b],
    [k.frem - l, s0 - b],
    [k.frem - l, s0 + b],
  ];
  const bund = hj.map(([f, s]) => sted(o, f, s, k.z0));
  const top = hj.map(([f, s]) => sted(o, f, s, k.z1));
  // Normalerne udad for siderne: for, højre, bag, venstre.
  const normal = [
    { x: o.rx, y: o.ry, z: 0 },
    { x: -o.lx, y: -o.ly, z: 0 },
    { x: -o.rx, y: -o.ry, z: 0 },
    { x: o.lx, y: o.ly, z: 0 },
  ];
  for (let i = 0; i < 4; i++) {
    const n = normal[i];
    if (!ses(n)) continue;
    if (k.kun === 'sider' && i % 2 === 0) continue;
    if (k.kun === 'for' && i !== (k.frem >= 0 ? 0 : 2)) continue;
    const j = (i + 1) % 4;
    ud.push({ pkt: [bund[i], bund[j], top[j], top[i]], fyld: moerk(k.farve, skygge(n)), streg: true });
  }
  if (k.kun) return;
  if (!k.telt) {
    ud.push({ pkt: top, fyld: k.top ?? k.farve, streg: true });
    return;
  }
  const spids = sted(o, k.frem, s0, k.z1 + k.telt);
  const sider = [0, 1, 2, 3].map((i) => ({ i, j: (i + 1) % 4, my: (top[i].y + top[(i + 1) % 4].y) / 2 })).sort((a, c) => a.my - c.my);
  for (const { i, j } of sider) ud.push({ pkt: [top[i], top[j], spids], fyld: moerk(i % 2 === 0 ? k.farve : (k.top ?? 0xffffff), 6), streg: true });
}

const N_RUNDT = 14;

/** Det konvekse hylster om punkterne (omridset af et rør set udefra), rundt i rækkefølge. */
function hylster(pkt: P[]): P[] {
  const p = [...pkt].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const kryds = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const nedre: P[] = [];
  for (const q of p) {
    while (nedre.length >= 2 && kryds(nedre[nedre.length - 2], nedre[nedre.length - 1], q) <= 0) nedre.pop();
    nedre.push(q);
  }
  const oevre: P[] = [];
  for (const q of [...p].reverse()) {
    while (oevre.length >= 2 && kryds(oevre[oevre.length - 2], oevre[oevre.length - 1], q) <= 0) oevre.pop();
    oevre.push(q);
  }
  return [...nedre.slice(0, -1), ...oevre.slice(0, -1)];
}

function roer(ud: Flade[], o: Ret, d: Roer): void {
  const s0 = d.side ?? 0;
  const fl = d.fladt ?? 1;
  const a0 = d.halv ? 0 : -Math.PI;
  const a1 = Math.PI;
  const n = d.halv ? N_RUNDT / 2 : N_RUNDT;
  const vinkler = Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n);
  const ring = (f: number) => vinkler.map((a) => sted(o, f, s0 + Math.cos(a) * d.r * PX, d.z + Math.sin(a) * d.r * fl));
  const A = ring(d.fra);
  const B = ring(d.til);
  const omrids = hylster([...A, ...B]);
  ud.push({ pkt: omrids, fyld: moerk(d.farve, 12) });
  for (let i = 0; i < n; i++) {
    const a = (vinkler[i] + vinkler[i + 1]) / 2;
    // Normalen: til siden cos(a), op sin(a) (et fladt rør peger mere op).
    const c = Math.cos(a) * fl;
    const sz = Math.sin(a);
    const l = Math.hypot(c, sz);
    const nrm = { x: (o.lx * c) / l, y: (o.ly * c) / l, z: sz / l };
    if (!ses(nrm)) continue;
    ud.push({ pkt: [A[i], A[i + 1], B[i + 1], B[i]], fyld: moerk(d.farve, skygge(nrm)) });
  }
  ud.push({ pkt: omrids, fyld: 0, alfa: 0, streg: true });
  // Enden, der vender mod os.
  const forNormal = { x: o.rx, y: o.ry, z: 0 };
  const ende = ses(forNormal) ? B : ses({ x: -o.rx, y: -o.ry, z: 0 }) ? A : null;
  if (ende) ud.push({ pkt: ende, fyld: d.ende ?? moerk(d.farve, 10), streg: true });
}

function stander(ud: Flade[], o: Ret, d: Stander): void {
  const s0 = (d.side ?? 0) * (d.naer ? o.naer : 1);
  const vinkler = Array.from({ length: N_RUNDT + 1 }, (_, i) => (i / N_RUNDT) * Math.PI * 2);
  const ring = (z: number) => vinkler.map((a) => sted(o, d.frem + Math.cos(a) * d.r * PX, s0 + Math.sin(a) * d.r * PX, z));
  const A = ring(d.z0);
  const B = ring(d.z1);
  const omrids = hylster([...A, ...B]);
  ud.push({ pkt: omrids, fyld: moerk(d.farve, 12) });
  for (let i = 0; i < N_RUNDT; i++) {
    const a = (vinkler[i] + vinkler[i + 1]) / 2;
    const nrm = { x: o.rx * Math.cos(a) + o.lx * Math.sin(a), y: o.ry * Math.cos(a) + o.ly * Math.sin(a), z: 0 };
    if (!ses(nrm)) continue;
    ud.push({ pkt: [A[i], A[i + 1], B[i + 1], B[i]], fyld: moerk(d.farve, skygge(nrm)) });
  }
  ud.push({ pkt: omrids, fyld: 0, alfa: 0, streg: true });
  ud.push({ pkt: B.slice(0, N_RUNDT), fyld: d.top ?? moerk(d.farve, 4), streg: true });
}

/** En cirkel i skærmens plan. */
function cirkel(c: P, r: number, n = 16): P[] {
  return Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos((i / n) * Math.PI * 2), y: c.y + r * Math.sin((i / n) * Math.PI * 2) }));
}

function kugle(ud: Flade[], o: Ret, d: Kugle): void {
  const c = sted(o, d.frem, (d.side ?? 0) * (d.naer ? o.naer : 1), d.z);
  if (d.prik) {
    ud.push({ pkt: cirkel(c, d.r, 10), fyld: d.farve });
    return;
  }
  ud.push({ pkt: cirkel(c, d.r), fyld: d.farve, streg: true });
  // Skygge forneden og glans foroven.
  ud.push({ pkt: cirkel({ x: c.x + d.r * 0.15, y: c.y + d.r * 0.2 }, d.r * 0.75), fyld: moerk(d.farve, 10), alfa: 0.5 });
  ud.push({ pkt: cirkel({ x: c.x - d.r * 0.35, y: c.y - d.r * 0.35 }, d.r * 0.28, 10), fyld: 0xffffff, alfa: 0.55 });
}

function hjul(ud: Flade[], o: Ret, d: Hjul): void {
  // Hjulene sidder lige uden for vognen på den side, der vender mod os.
  const side = 0.19 * o.naer;
  const vinkler = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);
  const nav: P[] = [];
  for (const f of d.frem) {
    const ring = (r: number) => vinkler.map((a) => sted(o, f + Math.cos(a) * r * PX, side, d.z + Math.sin(a) * r));
    ud.push({ pkt: ring(d.r), fyld: d.farve, streg: true });
    ud.push({ pkt: ring(d.r * 0.62), fyld: moerk(d.farve, 14) });
    ud.push({ pkt: ring(d.r * 0.25), fyld: 0xd9d2c4, streg: true });
    nav.push(sted(o, f, side, d.z));
  }
  if (d.stang !== undefined && nav.length > 1) {
    ud.push({ pkt: nav, fyld: INK, linje: 4 });
    ud.push({ pkt: nav, fyld: d.stang, linje: 2 });
  }
}

function linje(ud: Flade[], o: Ret, d: Linje): void {
  const pkt = d.pkt.map(([f, s, z]) => sted(o, f, s * (d.naer ? o.naer : 1), z));
  ud.push({ pkt, fyld: INK, linje: d.bredde + 2.4 });
  ud.push({ pkt, fyld: d.farve, linje: d.bredde });
}

const ordenAf = (d: Del) => d.orden ?? ('z0' in d ? d.z0 : 'z' in d ? d.z : 0);

/** Fladerne for en vogn med midten i (x, y) og næsen i retningen (rx, ry), alt i ternenes tal. Skyggen først. */
export function vognFlader(x: number, y: number, rx: number, ry: number, dele: Del[]): Flade[] {
  const lx = -ry;
  const ly = rx;
  const o: Ret = { x, y, rx, ry, lx, ly, naer: lx * SE.x + ly * SE.y >= 0 ? 1 : -1 };
  const ud: Flade[] = [];
  const l = 0.38;
  const b = 0.24;
  ud.push({
    pkt: [
      [l, b],
      [l, -b],
      [-l, -b],
      [-l, b],
    ].map(([f, s]) => sted(o, f, s, 0)),
    fyld: 0x000000,
    alfa: 0.18,
  });
  // Delene i deres orden. Samme orden: dem, der står længst tilbage på skærmen, først.
  const fremAf = (d: Del) => ('frem' in d && typeof d.frem === 'number' ? d.frem : 'fra' in d ? (d.fra + d.til) / 2 : 0);
  const sorteret = [...dele].sort((a, c) => ordenAf(a) - ordenAf(c) || (fremAf(a) - fremAf(c)) * (rx + ry));
  for (const d of sorteret) {
    if (d.k === 'roer') roer(ud, o, d);
    else if (d.k === 'stander') stander(ud, o, d);
    else if (d.k === 'kugle') kugle(ud, o, d);
    else if (d.k === 'hjul') hjul(ud, o, d);
    else if (d.k === 'linje') linje(ud, o, d);
    else kasse(ud, o, d);
  }
  return ud;
}

/** Hvor røgen kommer ud af skorstenen (designets pixel), eller null, hvis toget ikke ryger. */
export function roegSted(type: TogType, x: number, y: number, rx: number, ry: number): P | null {
  const r = TEGNINGER[type]?.roeg;
  return r ? iso(x + rx * r.frem, y + ry * r.frem, r.z) : null;
}
