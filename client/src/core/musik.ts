// Kopieret fra age-of-stjaer @ 850eb31
/**
 * Baggrundsmusikken: om den spiller, gemmes pr. profil ("stjaer:tog:<profil>:musik"). Standard er tændt.
 * Musikken følger også højttaleren i topbjælken: er al lyd slukket, er musikken det også.
 * Ingen Phaser og intet DOM her.
 */
import { load, save, storageKey, type KeyValueStore } from './profil';

/** Musikstykkerne i den rækkefølge, de spilles (filnavn i client/musik uden endelse). Alle er CC0, se docs/musik.md. */
export const SPILLELISTE = ['regnbuetog', 'boernemarch', 'byen'] as const;

/** Musikkens styrke i forhold til lydeffekterne (filerne er selv lagt på -27 LUFS). */
export const MUSIK_STYRKE = 0.6;

export const hentMusik = (store: KeyValueStore, spiller: string | null): boolean => load<unknown>(store, storageKey(spiller, 'musik'), true) !== false;

export const gemMusik = (store: KeyValueStore, spiller: string | null, taendt: boolean): boolean => save(store, storageKey(spiller, 'musik'), taendt);

/** Det næste stykke efter `nr` (spillelisten starter forfra). */
export const naesteStykke = (nr: number): number => (nr + 1) % SPILLELISTE.length;
