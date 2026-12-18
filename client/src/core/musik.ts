// Kopieret fra age-of-stjaer @ 850eb31
/**
 * Baggrundsmusikken: om den spiller, gemmes pr. profil ("stjaer:tog:<profil>:musik"). Standard er tændt.
 * Musikken følger også højttaleren i topbjælken: er al lyd slukket, er musikken det også.
 * Ingen Phaser og intet DOM her.
 */
import { load, save, storageKey, type KeyValueStore } from './profil';

/**
 * Musikstykkerne (filnavn i client/musik uden endelse). Licenser i docs/lyd.md.
 * Martin 18/12-2026: mere variation og lange stykker, så der er syv, og de spilles i blandet rækkefølge (`blandListe`), som i Bondegården.
 * Kun det stykke, der spiller, hentes (ét <audio>-element ad gangen), så flere stykker gør ikke starten langsommere.
 */
export const SPILLELISTE = ['boernemarch', 'regnbuetog', 'byen', 'damptoget', 'urvaerket', 'lokomotivet', 'cirkustoget'] as const;

/** Musikkens styrke i forhold til lydeffekterne (filerne er selv lagt på -27 LUFS). */
export const MUSIK_STYRKE = 0.6;

export const hentMusik = (store: KeyValueStore, spiller: string | null): boolean => load<unknown>(store, storageKey(spiller, 'musik'), true) !== false;

export const gemMusik = (store: KeyValueStore, spiller: string | null, taendt: boolean): boolean => save(store, storageKey(spiller, 'musik'), taendt);

// Kopieret fra gaard @ 18f2c09
/**
 * En blandet rækkefølge af `liste` (Fisher-Yates). `forrige` (det stykke, der lige har spillet) kommer ikke først,
 * så det samme stykke aldrig spiller to gange i træk, når en runde er slut og en ny blandes.
 * `tilfaeldig` giver tal i [0, 1) (Math.random i spillet, fast i testene).
 */
export const blandListe = <T>(liste: readonly T[], forrige: T | null, tilfaeldig: () => number): T[] => {
  const ud = [...liste];
  for (let i = ud.length - 1; i > 0; i--) {
    const j = Math.floor(tilfaeldig() * (i + 1));
    [ud[i], ud[j]] = [ud[j], ud[i]];
  }
  if (ud.length > 1 && ud[0] === forrige) [ud[0], ud[ud.length - 1]] = [ud[ud.length - 1], ud[0]];
  return ud;
};
