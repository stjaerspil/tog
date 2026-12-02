// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Ternkortet: et kvadrat af tern, hvor hvert tern har én slags terræn.
 * Ingen Phaser og intet DOM her. Visningen tegner det samme kort isometrisk.
 */
export const TERRAEN = ['graes', 'skov', 'vand', 'vadested', 'bjerg', 'guld', 'lava'] as const;
export type Terraen = (typeof TERRAEN)[number];

/** Standardstørrelsen på et kort: 48 x 48 tern (planens afsnit 11, punkt 7). */
export const STANDARD_STOERRELSE = 48;

export class Kort {
  readonly stoerrelse: number;
  private readonly tern: Uint8Array;

  constructor(stoerrelse: number, fyld: Terraen = 'graes') {
    if (!Number.isInteger(stoerrelse) || stoerrelse < 1 || stoerrelse > 256) {
      throw new Error(`Ugyldig kortstørrelse: ${stoerrelse}`);
    }
    this.stoerrelse = stoerrelse;
    this.tern = new Uint8Array(stoerrelse * stoerrelse).fill(TERRAEN.indexOf(fyld));
  }

  indenfor(kol: number, raek: number): boolean {
    return Number.isInteger(kol) && Number.isInteger(raek) && kol >= 0 && raek >= 0 && kol < this.stoerrelse && raek < this.stoerrelse;
  }

  hent(kol: number, raek: number): Terraen {
    if (!this.indenfor(kol, raek)) throw new Error(`Ternet (${kol}, ${raek}) er uden for kortet`);
    return TERRAEN[this.tern[raek * this.stoerrelse + kol]];
  }

  saet(kol: number, raek: number, t: Terraen): void {
    if (!this.indenfor(kol, raek)) throw new Error(`Ternet (${kol}, ${raek}) er uden for kortet`);
    this.tern[raek * this.stoerrelse + kol] = TERRAEN.indexOf(t);
  }

  /** Hvor mange tern der er af hver slags. */
  optael(): Record<Terraen, number> {
    const ud = Object.fromEntries(TERRAEN.map((t) => [t, 0])) as Record<Terraen, number>;
    for (const v of this.tern) ud[TERRAEN[v]]++;
    return ud;
  }
}

/** Et lille, forudsigeligt tilfældighedstal (mulberry32). Samme frø giver altid samme kort. */
export function tilfaeldig(froe: number): () => number {
  let a = froe >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bløde bakker af tal mellem 0 og 1 (værdistøj), så skov og bjerge ligger i klumper og ikke som peber. */
function stoej(n: number, celle: number, rnd: () => number): (kol: number, raek: number) => number {
  const g = Math.ceil(n / celle) + 2;
  const v = Array.from({ length: g * g }, () => rnd());
  const blød = (t: number) => t * t * (3 - 2 * t);
  return (kol, raek) => {
    const x = kol / celle;
    const y = raek / celle;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = blød(x - x0);
    const fy = blød(y - y0);
    const p = (i: number, j: number) => v[(y0 + j) * g + (x0 + i)];
    const top = p(0, 0) + (p(1, 0) - p(0, 0)) * fx;
    const bund = p(0, 1) + (p(1, 1) - p(0, 1)) * fx;
    return top + (bund - top) * fy;
  };
}

/**
 * Kortet i fase 1: en stor eng i skoven, mest græs, så der er plads til at tegne spor. Skov langs kanten,
 * et par klumper skov, en lille sø (til broer) og en bjergryg (til tunneler). De rigtige baner kommer i fase 6.
 */
export function lavTogkort(stoerrelse = STANDARD_STOERRELSE, froe = 7): Kort {
  const n = stoerrelse;
  const kort = new Kort(n);
  const rnd = tilfaeldig(froe);
  const skov = stoej(n, 6, rnd);
  const fin = stoej(n, 3, rnd);
  const midt = (n - 1) / 2;

  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      const afstand = Math.hypot(k - midt, r - midt) / n;
      const kant = Math.min(k, r, n - 1 - k, n - 1 - r);
      let s = skov(k, r) * 0.75 + fin(k, r) * 0.25;
      if (kant < 2) s = 1; // skov hele vejen langs kanten
      else if (kant < 4) s += 0.15;
      if (afstand < 0.3) s -= 0.4; // en stor eng i midten
      if (s > 0.72) kort.saet(k, r, 'skov');
    }
  }

  // En lille sø og et par bjerge ude i hjørnet.
  const sx = Math.round(n * 0.75);
  const sy = Math.round(n * 0.3);
  for (let r = sy - 3; r <= sy + 3; r++) {
    for (let k = sx - 4; k <= sx + 4; k++) {
      if (kort.indenfor(k, r) && Math.hypot((k - sx) / 4, (r - sy) / 2.6) < 1) kort.saet(k, r, 'vand');
    }
  }
  const bx = Math.round(n * 0.2);
  const by = Math.round(n * 0.78);
  for (const [dk, dr] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) kort.saet(bx + dk, by + dr, 'bjerg');
  // En bjergryg ude på engen, som sporet kan gå i tunnel igennem (fase 5).
  const rx = Math.round(n * 0.23);
  const ry = Math.round(n * 0.54);
  for (let r = ry - 4; r <= ry + 4; r++) {
    for (let k = rx - 3; k <= rx + 3; k++) {
      if (kort.indenfor(k, r) && Math.hypot((k - rx) / 2.6, (r - ry) / 4.2) < 1) kort.saet(k, r, 'bjerg');
    }
  }
  return kort;
}
