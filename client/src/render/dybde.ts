// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Dybden på kortet: det, der står længst fremme (størst kol + raek), tegnes øverst.
 * Uden Phaser, så det kan testes.
 */
import { DYBDE_TING } from './tegninger';

/**
 * Dybden for høj pynt (træer, bjerge) på et tern: foran alt på tern længere tilbage, bag alt på tern længere fremme.
 */
export function pyntDybde(kol: number, raek: number): number {
  return DYBDE_TING + kol + raek + 0.7;
}

/** Dybden for noget, der kører på kortet (en vogn), med midten i (kol, raek) i ternenes tal (ternet (k, r) har midten (k, r)). */
export function vognDybde(kol: number, raek: number): number {
  return DYBDE_TING + kol + raek + 0.5;
}
