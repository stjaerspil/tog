// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Fremskridt, stjerner og album ligger i localStorage pr. profil (portalen har ikke privat gemt tilstand endnu).
 * Al adgang går gennem denne fil, så den kan skiftes til et portal-endpoint senere.
 * Ingen Phaser og intet DOM her: core/ skal kunne testes uden browser.
 */
export const GAME = 'tog';
/**
 * Alle spil ligger på samme domæne og deler localStorage, så alle nøgler begynder med "stjaer:<spil>:"
 * (docs/spil-regler.md i stjaerspil/mini-games).
 */
export const PRAEFIKS = `stjaer:${GAME}`;
export const GUEST = 'gaest';

/** Den del af localStorage, vi bruger. Gør det nemt at teste med et kort i hukommelsen. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const NAME = /^[a-z0-9-]{1,32}$/;

/** Nøglen for én ting om én spiller, fx "stjaer:tog:<profil-id>:fremskridt". Uden login bruges "gaest". */
export function storageKey(playerId: string | null | undefined, name: string): string {
  if (!NAME.test(name)) throw new Error(`Ugyldigt navn på gemt data: "${name}"`);
  const id = playerId && /^[0-9a-f-]{1,64}$/i.test(playerId) ? playerId.toLowerCase() : GUEST;
  return `${PRAEFIKS}:${id}:${name}`;
}

/** Læs JSON. Mangler værdien, eller er den ødelagt, fås standardværdien, så spillet aldrig går i stå. */
export function load<T>(store: KeyValueStore, key: string, fallback: T): T {
  try {
    const raw = store.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** Gem JSON. Er lageret fuldt eller slået fra (privat browsing), sker der bare ingenting. */
export function save(store: KeyValueStore, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Et lager i hukommelsen: til tests, og når localStorage ikke findes. */
export function memoryStore(): KeyValueStore & { readonly length: number; key(i: number): string | null } {
  const map = new Map<string, string>();
  return {
    // length og key som i localStorage, så alle nøgler kan findes (core/kortmappe.ts).
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

/** Browserens localStorage, eller et lager i hukommelsen, hvis den er spærret. */
export function browserStore(): KeyValueStore {
  try {
    const s = globalThis.localStorage;
    const probe = `${PRAEFIKS}:probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return memoryStore();
  }
}
