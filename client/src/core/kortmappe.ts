/**
 * Mine kort og kort til Borgmesteren.
 *
 * Kortet, barnet bygger, ligger hele tiden i localStorage pr. profil i flere nøgler (spor, vej, stationer, færger,
 * dyr, landingsbaner og hvad der kommer til). Et "kort" her er et øjebliksbillede af alle de nøgler, så nye dele af
 * kortet (fx malet landskab) kommer med af sig selv. Kun det, der ikke er en del af kortet, springes over.
 *
 * - Gem: øjebliksbilledet lægges i profilens mappe ("Mine kort") med et lille billede. Kun med login.
 * - Hent: et gemt kort bliver det kort, der spilles på (det nuværende gemmes først, så intet går tabt).
 * - Send til Borgmesteren: kortet sendes til portalens indholdslager (type "kort") og venter på Martin i admin.
 *
 * Portalen har ingen privat gemt tilstand endnu, så mappen ligger på enheden. Al adgang går gennem denne fil.
 * Ingen Phaser og intet DOM her.
 */
import { load, PRAEFIKS, save, storageKey, type KeyValueStore } from './profil';

/** Indholdstypen i portalen. */
export const KORT_TYPE = 'kort';
/** Højst så mange kort i mappen (localStorage deles af alle spil på domænet og er lille). */
export const MAKS_KORT = 12;
/** Nøgler hos spilleren, der ikke er en del af kortet. */
const IKKE_KORT = new Set(['musik', 'togkatalog', 'mine-kort', 'pensel']);
const GEMT_KORT = /^kort-[a-z0-9]{1,24}$/;
const NAVN = /^[a-z0-9-]{1,32}$/;

/** Kortets dele: navnet på nøglen og det, der står i den. */
export type KortDele = Record<string, unknown>;

/** Et kort i mappen. Selve kortet ligger i sin egen nøgle (kort-<id>). */
export interface GemtKort {
  id: string;
  /** Hvornår det blev gemt (ms). */
  tid: number;
  /** Lille billede af kortet (data-URL). */
  billede: string;
  /** Et fingeraftryk af kortet, så samme kort ikke gemmes to gange. */
  aftryk: string;
  /** Portalens id, hvis kortet er sendt til Borgmesteren. */
  sendt?: string;
}

/** Det, der sendes til portalen. */
export interface IndsendtKort {
  version: 1;
  dele: KortDele;
}

/** Alle nøgler i lageret (localStorage har length og key). */
export function alleNoegler(store: KeyValueStore): string[] {
  const s = store as KeyValueStore & { length?: number; key?: (i: number) => string | null };
  if (typeof s.length !== 'number' || typeof s.key !== 'function') return [];
  const ud: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k !== null) ud.push(k);
  }
  return ud;
}

/** Præfikset for spillerens nøgler, fx "stjaer:tog:<id>:". */
const spillerPraefiks = (spiller: string | null): string => storageKey(spiller, 'x').slice(0, -1);

/** Navnene på de nøgler hos spilleren, der hører til kortet. */
function kortNavne(store: KeyValueStore, spiller: string | null): string[] {
  const p = spillerPraefiks(spiller);
  return alleNoegler(store)
    .filter((k) => k.startsWith(p))
    .map((k) => k.slice(p.length))
    .filter((n) => NAVN.test(n) && !IKKE_KORT.has(n) && !GEMT_KORT.test(n))
    .sort();
}

/** Kortet, der spilles på lige nu. */
export function nuvaerendeKort(store: KeyValueStore, spiller: string | null): KortDele {
  const ud: KortDele = {};
  for (const n of kortNavne(store, spiller)) {
    const v = load<unknown>(store, storageKey(spiller, n), null);
    if (v !== null) ud[n] = v;
  }
  return ud;
}

/** Gør et kort til det, der spilles på. Det gamle kort fjernes først (dele, det nye kort ikke har, forsvinder). */
export function saetKort(store: KeyValueStore, spiller: string | null, dele: KortDele): boolean {
  for (const n of kortNavne(store, spiller)) store.removeItem(storageKey(spiller, n));
  let ok = true;
  for (const [n, v] of Object.entries(dele)) {
    if (!NAVN.test(n) || IKKE_KORT.has(n) || GEMT_KORT.test(n)) continue;
    ok = save(store, storageKey(spiller, n), v) && ok;
  }
  return ok;
}

/** Har kortet noget på sig (spor, veje, dyr, ...)? Tomme lister tæller ikke. */
export function harIndhold(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v && typeof v === 'object') return Object.values(v).some(harIndhold);
  return false;
}

/** Et kort som tekst, der altid er den samme for det samme kort (nøglerne sorteret). */
function somTekst(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(somTekst).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${somTekst(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Et kort fingeraftryk (FNV-1a) af kortet. */
export function aftryk(dele: KortDele): string {
  const t = somTekst(dele);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${t.length.toString(36)}`;
}

const mappeNoegle = (spiller: string | null) => storageKey(spiller, 'mine-kort');
const kortNoegle = (spiller: string | null, id: string) => storageKey(spiller, `kort-${id}`);

function erGemtKort(x: unknown): x is GemtKort {
  const g = x as GemtKort;
  return (
    !!g &&
    typeof g.id === 'string' &&
    /^[a-z0-9]{1,24}$/.test(g.id) &&
    typeof g.tid === 'number' &&
    typeof g.billede === 'string' &&
    typeof g.aftryk === 'string' &&
    (g.sendt === undefined || typeof g.sendt === 'string')
  );
}

/** Kortene i mappen, nyeste først. */
export function mineKort(store: KeyValueStore, spiller: string | null): GemtKort[] {
  const l = load<unknown>(store, mappeNoegle(spiller), []);
  return (Array.isArray(l) ? l.filter(erGemtKort) : []).sort((a, b) => b.tid - a.tid);
}

export type GemSvar = { ok: true; kort: GemtKort; nyt: boolean } | { ok: false; grund: 'tomt' | 'fuld' | 'lager' };

/**
 * Læg kortet i mappen. Ligger præcis det samme kort der i forvejen, gives det i stedet (intet nyt kort).
 * Et tomt kort gemmes ikke. Er mappen fuld, gemmes der ikke (barnet må smide et kort ud først).
 */
export function gemKort(
  store: KeyValueStore,
  spiller: string | null,
  dele: KortDele,
  billede: string,
  nu = Date.now(),
): GemSvar {
  if (!harIndhold(dele)) return { ok: false, grund: 'tomt' };
  const liste = mineKort(store, spiller);
  const a = aftryk(dele);
  const findes = liste.find((k) => k.aftryk === a);
  if (findes) return { ok: true, kort: findes, nyt: false };
  if (liste.length >= MAKS_KORT) return { ok: false, grund: 'fuld' };
  let id = nu.toString(36);
  while (liste.some((k) => k.id === id)) id += 'x';
  const kort: GemtKort = { id, tid: nu, billede, aftryk: a };
  if (!save(store, kortNoegle(spiller, id), { version: 1, dele })) return { ok: false, grund: 'lager' };
  if (!save(store, mappeNoegle(spiller), [kort, ...liste])) {
    store.removeItem(kortNoegle(spiller, id));
    return { ok: false, grund: 'lager' };
  }
  return { ok: true, kort, nyt: true };
}

/** Et gemt kort (eller null, hvis det mangler eller er ødelagt). */
export function hentKort(store: KeyValueStore, spiller: string | null, id: string): KortDele | null {
  if (!mineKort(store, spiller).some((k) => k.id === id)) return null;
  return laesIndsendt(load<unknown>(store, kortNoegle(spiller, id), null));
}

/** Smid et kort ud af mappen. */
export function sletKort(store: KeyValueStore, spiller: string | null, id: string): void {
  save(
    store,
    mappeNoegle(spiller),
    mineKort(store, spiller).filter((k) => k.id !== id),
  );
  store.removeItem(kortNoegle(spiller, id));
}

/** Husk, at kortet er sendt til Borgmesteren (portalens id). */
export function markerSendt(store: KeyValueStore, spiller: string | null, id: string, portalId: string): void {
  save(
    store,
    mappeNoegle(spiller),
    mineKort(store, spiller).map((k) => (k.id === id ? { ...k, sendt: portalId } : k)),
  );
}

/** Kortet, som det sendes til portalen. */
export const tilPortal = (dele: KortDele): IndsendtKort => ({ version: 1, dele });

/** Læs et kort fra portalen (eller mappen). Ødelagt eller ukendt: null. Hver del tjekkes igen, når spillet læser den. */
export function laesIndsendt(data: unknown): KortDele | null {
  const d = data as Partial<IndsendtKort> | null;
  if (!d || d.version !== 1 || !d.dele || typeof d.dele !== 'object' || Array.isArray(d.dele)) return null;
  const ud: KortDele = {};
  for (const [n, v] of Object.entries(d.dele)) if (NAVN.test(n) && !IKKE_KORT.has(n) && !GEMT_KORT.test(n)) ud[n] = v;
  return ud;
}

/** Hvor mange ting der er på kortet (til titlen i portalen). */
function antal(dele: KortDele, navn: string, felt: string): number {
  const v = dele[navn] as Record<string, unknown> | undefined;
  const l = v && typeof v === 'object' ? v[felt] : undefined;
  return Array.isArray(l) ? l.length : 0;
}

/**
 * Titlen i portalen (Martin læser den i admin). Barnet skriver ingen tekst: titlen er figuren og hvad der er på kortet,
 * fx "Enhjørnings kort: 84 spor, 20 vej, 5 dyr". Højst 60 tegn.
 */
export function kortTitel(dele: KortDele, figur: string | null | undefined): string {
  const dele_: string[] = [];
  const spor = antal(dele, 'spor', 'tern');
  const vej = antal(dele, 'vej', 'tern');
  const dyr = antal(dele, 'liv', 'liv');
  if (spor) dele_.push(`${spor} spor`);
  if (vej) dele_.push(`${vej} vej`);
  if (dyr) dele_.push(`${dyr} dyr`);
  const navn = (figur ?? '').trim().slice(0, 20);
  const hvem = navn ? `${navn}s kort` : 'Et kort';
  return (dele_.length ? `${hvem}: ${dele_.join(', ')}` : hvem).slice(0, 60);
}

// ---------- Gem eller send efter login ----------

/** Det, barnet trykkede på, før det blev sendt til login. Gælder i et kvarter. */
export type EfterLogin = 'gem' | 'send' | 'mappe';
const EFTER_LOGIN = `${PRAEFIKS}:efter-login`;
const KVARTER = 15 * 60 * 1000;

export function huskEfterLogin(store: KeyValueStore, handling: EfterLogin, nu = Date.now()): void {
  save(store, EFTER_LOGIN, { handling, tid: nu });
}

/** Hent (og glem) det, der skulle ske efter login. */
export function tagEfterLogin(store: KeyValueStore, nu = Date.now()): EfterLogin | null {
  const v = load<{ handling?: unknown; tid?: unknown } | null>(store, EFTER_LOGIN, null);
  store.removeItem(EFTER_LOGIN);
  if (!v || (v.handling !== 'gem' && v.handling !== 'send' && v.handling !== 'mappe') || typeof v.tid !== 'number') return null;
  return nu - v.tid >= 0 && nu - v.tid < KVARTER ? v.handling : null;
}

/**
 * Efter login: gæstens kort bliver spillerens kort og lægges i mappen. Har spilleren et andet kort i gang, lægges det
 * i mappen først, så intet går tabt. Giver gæstens kort (eller null, hvis det var tomt).
 */
export function flytGaestensKort(
  store: KeyValueStore,
  spiller: string,
  billede: (dele: KortDele) => string,
  nu = Date.now(),
): KortDele | null {
  const gaest = nuvaerendeKort(store, null);
  if (!harIndhold(gaest)) return null;
  const eget = nuvaerendeKort(store, spiller);
  // Kan spillerens eget kort ikke gemmes (mappen er fuld), overskrives det ikke.
  if (harIndhold(eget) && aftryk(eget) !== aftryk(gaest) && !gemKort(store, spiller, eget, billede(eget), nu - 1).ok) return null;
  saetKort(store, spiller, gaest);
  return gaest;
}
