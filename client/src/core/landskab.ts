/**
 * Landskabet kan males (Martins ønske 4/12): skov, sø og bjerge kan lægges og fjernes med en pensel på 1 x 1, 2 x 2
 * eller 3 x 3 tern. Græs fjerner dem igen. Der males ikke, hvor der er spor, vej, by eller landingsbane, eller hvor et
 * dyr eller en båd står og ikke kan stå på det nye terræn.
 *
 * Det malede landskab gemmes pr. profil som en streng med ét tegn pr. tern. Ingen Phaser og intet DOM her.
 */
import { TERRAEN, type Kort, type Terraen } from './kort';

/** Det, penslen kan male. Græs fjerner skov, sø og bjerg. */
export const MALING = ['skov', 'vand', 'bjerg', 'graes'] as const;
export type Maling = (typeof MALING)[number];
export const erMaling = (x: unknown): x is Maling => typeof x === 'string' && (MALING as readonly string[]).includes(x);

/** Penslens størrelse: 1 x 1, 2 x 2 eller 3 x 3 tern. */
export const PENSLER = [1, 2, 3] as const;
export type Pensel = (typeof PENSLER)[number];
export const erPensel = (x: unknown): x is Pensel => x === 1 || x === 2 || x === 3;

/** Ternene under penslen med midten i punktet (x, y) i ternenes tal. */
export function penselTern(x: number, y: number, pensel: Pensel): [number, number][] {
  const k0 = Math.round(x - (pensel - 1) / 2);
  const r0 = Math.round(y - (pensel - 1) / 2);
  const ud: [number, number][] = [];
  for (let r = r0; r < r0 + pensel; r++) for (let k = k0; k < k0 + pensel; k++) ud.push([k, r]);
  return ud;
}

/**
 * Mal ternene med `maling`, hvor det er tilladt (`maa`). Giver de tern, der blev ændret. Græs maler kun over skov,
 * sø og bjerg (og vadested), ikke over guld og lava.
 */
export function mal(kort: Kort, tern: Iterable<readonly [number, number]>, maling: Maling, maa: (k: number, r: number, ny: Terraen) => boolean): [number, number][] {
  const ud: [number, number][] = [];
  for (const [k, r] of tern) {
    if (!kort.indenfor(k, r)) continue;
    const foer = kort.hent(k, r);
    if (foer === maling || foer === 'guld' || foer === 'lava') continue;
    if (!maa(k, r, maling)) continue;
    kort.saet(k, r, maling);
    ud.push([k, r]);
  }
  return ud;
}

/** Hele kortets terræn som en streng (ét tegn pr. tern: tallet for terrænet). */
export function gemLandskab(kort: Kort): string {
  let s = '';
  for (let r = 0; r < kort.stoerrelse; r++) for (let k = 0; k < kort.stoerrelse; k++) s += TERRAEN.indexOf(kort.hent(k, r));
  return s;
}

/**
 * Læg et gemt landskab på kortet. Giver de tern, der blev ændret. Passer det gemte ikke til kortet (anden størrelse
 * eller ukendte tegn), ændres intet.
 */
export function laesLandskab(kort: Kort, data: unknown): [number, number][] {
  const n = kort.stoerrelse;
  if (typeof data !== 'string' || data.length !== n * n || !/^[0-6]*$/.test(data)) return [];
  const ud: [number, number][] = [];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      const t = TERRAEN[Number(data[r * n + k])];
      if (kort.hent(k, r) === t) continue;
      kort.saet(k, r, t);
      ud.push([k, r]);
    }
  }
  return ud;
}

/** Læg et andet korts terræn på kortet (fx det oprindelige, når en ny profil starter). Giver de ændrede tern. */
export function kopierLandskab(kort: Kort, fra: Kort): [number, number][] {
  return laesLandskab(kort, gemLandskab(fra));
}

/**
 * Hvor højt et bjergtern er: 1 i kanten af en bjerggruppe, 2 et tern inde, 3 eller mere midt i en stor gruppe. Det er
 * afstanden (i tern, også på skrå) til det nærmeste tern, der ikke er bjerg, og højst `maks`. 0 er intet bjerg.
 */
export function bjergHoejde(kort: Kort, k: number, r: number, maks = 3): number {
  const bjerg = (a: number, b: number) => kort.indenfor(a, b) && kort.hent(a, b) === 'bjerg';
  if (!bjerg(k, r)) return 0;
  for (let d = 1; d < maks; d++) {
    for (let dr = -d; dr <= d; dr++) {
      for (let dk = -d; dk <= d; dk++) {
        if (Math.max(Math.abs(dk), Math.abs(dr)) !== d) continue;
        if (!bjerg(k + dk, r + dr)) return d;
      }
    }
  }
  return maks;
}

/** Hvor dybt et vandtern er: 1 ved kysten, 2 et tern ude (som bjergHoejde). 0 er intet vand. */
export function vandDybde(kort: Kort, k: number, r: number, maks = 2): number {
  const vaad = (a: number, b: number) => !kort.indenfor(a, b) || kort.hent(a, b) === 'vand' || kort.hent(a, b) === 'vadested';
  if (!kort.indenfor(k, r) || !vaad(k, r)) return 0;
  for (let d = 1; d < maks; d++) {
    for (let dr = -d; dr <= d; dr++) {
      for (let dk = -d; dk <= d; dk++) {
        if (Math.max(Math.abs(dk), Math.abs(dr)) !== d) continue;
        if (!vaad(k + dk, r + dr)) return d;
      }
    }
  }
  return maks;
}
