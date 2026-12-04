/**
 * Hvilken ramme i et dyrs billedark der skal vises. Arkene tegnes på forhånd af tools/tegn-dyr.mjs: dyret som
 * 3D-figur set fra 16 retninger, hver med hovedet til højre, lige frem og til venstre, og skyggen for sig.
 * Målene (dyrMaal.json) skrives af værktøjet. Ingen Phaser her, så det kan testes.
 */
import maal from './dyrMaal.json';

export const RETNINGER = 16;
/** Hovedets tre stillinger: til højre, lige frem og til venstre for kroppen. */
export type Hoved = 0 | 1 | 2;

export interface Arkmaal {
  /** Punkter i arket pr. punkt i spillets verden. */
  skala: number;
  /** En rammes bredde og højde. */
  w: number;
  h: number;
  /** Dyrets fod i rammen. */
  ax: number;
  ay: number;
  /** Rammer pr. række i arket. */
  kol: number;
}
export interface Dyrmaal extends Arkmaal {
  skygge: Arkmaal;
}

export const DYRMAAL: Readonly<Record<string, Dyrmaal>> = maal;

/** Den af de 16 retninger, der er nærmest (rx, ry) på kortet. 0 er mod +x, og de går rundt mod +y. */
export function retning(rx: number, ry: number): number {
  const r = Math.round((Math.atan2(ry, rx) / (Math.PI * 2)) * RETNINGER);
  return ((r % RETNINGER) + RETNINGER) % RETNINGER;
}

/** Her skifter hovedet til siden, og her skifter det tilbage (grader). Forskellen gør, at det ikke står og blafrer. */
const UD = 30;
const HJEM = 18;

/**
 * Hovedets stilling, når kroppen vender (rx, ry) og hovedet (hx, hy). `foer` er stillingen i sidste billede.
 */
export function hoved(rx: number, ry: number, hx: number, hy: number, foer: Hoved = 1): Hoved {
  const d = Math.atan2(rx * hy - ry * hx, rx * hx + ry * hy) * (180 / Math.PI);
  const graense = foer === 1 ? UD : HJEM;
  if (d > graense) return 2;
  if (d < -graense) return 0;
  return foer === 1 || Math.abs(d) < HJEM ? 1 : foer;
}

/** Rammens nummer i dyrets ark. */
export const ramme = (ret: number, h: Hoved): number => h * RETNINGER + ret;

/** Hvor ramme nummer `nr` ligger i arket. */
export function udsnit(m: Arkmaal, nr: number): { x: number; y: number; w: number; h: number } {
  return { x: (nr % m.kol) * m.w, y: Math.floor(nr / m.kol) * m.h, w: m.w, h: m.h };
}
