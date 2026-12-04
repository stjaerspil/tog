/**
 * Byerne på kortet (fase 2). En by fylder 2 x 2 tern med huse, og der kan ikke ligge spor i den. Hver by har sin
 * farve (taget, flaget og stationen), så børnene, der ikke kan læse, kan se, hvor en passager skal hen: en passager
 * med en rød ballon skal til den røde by. Ingen Phaser og intet DOM her.
 */
import type { Tern } from './spor';

export type ByFarve = 'roed' | 'blaa' | 'gul';

export interface By {
  /** Byens nummer (0, 1, 2, ...). Gemte stationer peger på det. */
  id: number;
  farve: ByFarve;
  /** Det øverste tern (mindste kol og raek). Byen fylder k..k+1 og r..r+1. */
  k: number;
  r: number;
}

/** Byens størrelse i tern (i begge retninger). */
export const BY_STR = 2;
/** Hvor langt fra byen (i tern, også på skrå) en station må ligge. */
export const STATION_AFSTAND = 2;

/** Byerne på kortet i fase 2: tre byer i kanten af den store eng (den blå ved søen), så der er spor at bygge mellem dem. */
export const TOGKORT_BYER: readonly By[] = [
  { id: 0, farve: 'roed', k: 16, r: 13 },
  { id: 1, farve: 'blaa', k: 32, r: 18 },
  { id: 2, farve: 'gul', k: 19, r: 31 },
];

/** Byens midte i ternenes tal (ternet (k, r) har midten i (k, r)). */
export const byMidte = (b: By): { x: number; y: number } => ({ x: b.k + (BY_STR - 1) / 2, y: b.r + (BY_STR - 1) / 2 });

/** Byens tern. */
export function byTern(b: By): Tern[] {
  const ud: Tern[] = [];
  for (let dr = 0; dr < BY_STR; dr++) for (let dk = 0; dk < BY_STR; dk++) ud.push([b.k + dk, b.r + dr]);
  return ud;
}

/** Hvor mange tern ternet er fra byen (0 inde i byen, 1 lige ved siden af, også på skrå). */
export function afstandTilBy(b: By, k: number, r: number): number {
  const dk = k < b.k ? b.k - k : k > b.k + BY_STR - 1 ? k - (b.k + BY_STR - 1) : 0;
  const dr = r < b.r ? b.r - r : r > b.r + BY_STR - 1 ? r - (b.r + BY_STR - 1) : 0;
  return Math.max(dk, dr);
}

/** Den by, ternet ligger i, eller undefined. */
export const byPaa = (byer: readonly By[], k: number, r: number): By | undefined => byer.find((b) => afstandTilBy(b, k, r) === 0);

/**
 * Den by, en station på ternet hører til: den nærmeste by højst STATION_AFSTAND væk (ikke inde i en by). Ved lige
 * afstand den by, hvis midte er nærmest.
 */
export function byVed(byer: readonly By[], k: number, r: number): By | undefined {
  let bedst: By | undefined;
  let bedstA = Infinity;
  for (const b of byer) {
    const a = afstandTilBy(b, k, r);
    if (a === 0) return undefined;
    if (a > STATION_AFSTAND) continue;
    const m = byMidte(b);
    const v = a * 100 + Math.hypot(m.x - k, m.y - r);
    if (v < bedstA) {
      bedstA = v;
      bedst = b;
    }
  }
  return bedst;
}
