/**
 * Togkataloget: de tog, man kan vælge mellem, og hvor mange vogne de har. Ingen Phaser og intet DOM her.
 * Tegningerne ligger i render/togTegning.ts under samme navn.
 */

export type TogType = 'damp' | 'trae' | 'hurtig' | 'gods' | 'toemmer' | 'tank' | 'cirkus' | 'el';

export interface TogInfo {
  type: TogType;
  /** Fart i tern pr. sekund. */
  fart: number;
  /** Kører med passagerer og holder ved stationerne. Godstog kører forbi. */
  passagerer: boolean;
  /** Så mange vogne har toget, når det vælges første gang. */
  vogne: number;
}

/** Kataloget i den rækkefølge, det vises. Damplokomotivet først. */
export const KATALOG: readonly TogInfo[] = [
  { type: 'damp', fart: 1.2, passagerer: true, vogne: 3 },
  { type: 'trae', fart: 1.4, passagerer: true, vogne: 2 },
  { type: 'hurtig', fart: 2.2, passagerer: true, vogne: 3 },
  { type: 'el', fart: 1.7, passagerer: true, vogne: 2 },
  { type: 'cirkus', fart: 1.1, passagerer: false, vogne: 4 },
  { type: 'gods', fart: 1.0, passagerer: false, vogne: 4 },
  { type: 'toemmer', fart: 1.0, passagerer: false, vogne: 3 },
  { type: 'tank', fart: 1.0, passagerer: false, vogne: 4 },
];

/** Færrest og flest vogne efter lokomotivet. */
export const MIN_VOGNE = 0;
export const MAKS_VOGNE = 8;

export const STANDARD: TogType = 'trae';

export function togInfo(type: string): TogInfo {
  return KATALOG.find((t) => t.type === type) ?? KATALOG.find((t) => t.type === STANDARD)!;
}

export const klemVogne = (n: number): number => Math.min(MAKS_VOGNE, Math.max(MIN_VOGNE, Math.round(n)));
