// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Broen til Stjær Spillet (portalen). Spillet ligger på portalens domæne under /spil/tog/ (se docs/spil-regler.md i
 * stjaerspil/mini-games), så portalen hentes med sti fra roden. Login ejes af portalen, og dens SDK bruger cookien.
 * Spillet har ikke sit eget login og skal altid kunne spilles uden, også når portalen er nede eller langsom.
 */
/** Portalens hjælper `Stjaer`. Den finder selv spillets navn ud fra stien. */
const SDK = '/sdk/stjaer.js';
/**
 * Den fælles top i alle spil (regel 8 i spil-reglerne): tilbage-pil og burgermenu. Filerne ligger på portalens domæne
 * i /spil/shared/, altså ../shared/ set fra /spil/tog/ (regnet fra spillets base, så det også virker uden skråstreg). Køres spillet i roden (lokalt og i tests), er ../shared/ spillets
 * egen kopi i public/shared/.
 */
const TOP = `${import.meta.env.BASE_URL}../shared/stjaer-top`;

/** Et punkt i burgermenuen. Med `taendt` er det tænd/sluk, uden er det en handling, som lukker menuen. */
export interface MenuPunkt {
  id: string;
  ikon: string;
  tekst: string;
  taendt?: boolean;
  tryk?: (p: PunktHaandtag) => void;
}
/** Et punkt, som det står i menuen. */
export interface PunktHaandtag {
  taendt?: boolean;
  opdater(nyt: { ikon?: string; tekst?: string; taendt?: boolean }): PunktHaandtag;
  fjern(): void;
}

export interface Player {
  id: string;
  avatar: string;
  avatarEmoji: string;
  avatarName: string;
  name: string | null;
  isAdult: boolean;
}

export interface Mig {
  loggedIn: boolean;
  player: Player | null;
  roles?: string[];
}

export const NO_PLAYER: Mig = { loggedIn: false, player: null, roles: [] };

declare global {
  interface Window {
    Stjaer?: {
      portal: string;
      mig(): Promise<Mig>;
      logInd(): void;
      skiftSpiller(): void;
      hent(type?: string): Promise<{ items: unknown[] }>;
      hentEn(id: string): Promise<{ data?: unknown }>;
      gem(type: string, title: string, data: unknown, preview?: string): Promise<unknown>;
    };
    StjaerTop?: {
      start(top: HTMLElement | null, valg?: { punkter?: MenuPunkt[] }): Promise<Mig>;
      punkt(def: MenuPunkt): PunktHaandtag;
      luk(): void;
    };
    StjaerLyd?: { tryk(): void; plop(): void; rigtigt(): void; forkert(): void; sluk(off: boolean): void; erSlukket(): boolean };
  }
}

// Kopieret fra age-of-stjaer @ eec19ec (den fælles top tegnes, også når den kommer efter ventetiden).
/**
 * Hent et script. Findes det ikke, eller er det langsomt, går vi videre uden. Kommer et langsomt script alligevel
 * frem efter ventetiden, kaldes `senere` (fx så den fælles top stadig tegnes på en langsom iPad).
 */
function hentScript(src: string, findes: () => boolean, timeoutMs: number, senere?: () => void): Promise<void> {
  return new Promise((done) => {
    if (findes()) return done();
    let forSent = false;
    const s = document.createElement('script');
    s.src = src;
    s.onload = s.onerror = () => {
      if (forSent && findes()) senere?.();
      done();
    };
    window.setTimeout(() => {
      forSent = true;
      done();
    }, timeoutMs);
    document.head.appendChild(s);
  });
}

/** Hent den fælles top (udseende og kode). */
function hentTop(timeoutMs: number, senere: () => void): Promise<void> {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `${TOP}.css`;
  document.head.appendChild(l);
  return hentScript(`${TOP}.js`, () => !!window.StjaerTop, timeoutMs, senere);
}

/** Toppen tegnes kun én gang, også hvis den først kommer frem efter ventetiden. */
let topStartet: Promise<Mig> | null = null;
function tegnTop(punkter: MenuPunkt[]): Promise<Mig> {
  if (!topStartet) {
    try {
      topStartet = window.StjaerTop!.start(null, { punkter }).catch(() => NO_PLAYER);
    } catch {
      topStartet = Promise.resolve(NO_PLAYER);
    }
  }
  return topStartet;
}

/**
 * Tegn den fælles top oven på spillet (tilbage til kortet, og menuen med spiller, log ind, lyd og spillets egne punkter),
 * og find ud af, hvem der spiller. Uden portalen eller toppen spilles der som gæst. Er toppen for langsom (fx første
 * gang på en iPad), går spillet videre uden, men toppen tegnes, så snart den kommer, og `senere` får svaret på, hvem
 * der spiller. Ellers kunne tilbage-pilen til kortet mangle, til siden blev hentet igen.
 */
export async function startTop(punkter: MenuPunkt[] = [], senere?: (mig: Mig) => void): Promise<Mig> {
  let ventetidOver = false;
  const kommerSenere = () => {
    if (ventetidOver && !topStartet) void tegnTop(punkter).then((m) => senere?.(m));
  };
  await Promise.all([hentScript(SDK, () => !!window.Stjaer, 3000), hentTop(3000, kommerSenere)]);
  if (!window.StjaerTop) {
    ventetidOver = true;
    return NO_PLAYER;
  }
  return tegnTop(punkter);
}

/** Læg et af spillets egne punkter i burgermenuen (efter startTop). Uden toppen: null. */
export function menuPunkt(def: MenuPunkt): PunktHaandtag | null {
  try {
    return window.StjaerTop?.punkt(def) ?? null;
  } catch {
    return null;
  }
}

// ---------- Kort til Borgmesteren: portalens indholdslager (som de fælles baner i age-of-stjaer, fase 10) ----------

/** En fejl fra portalen med HTTP-status (0: ingen forbindelse eller ingen SDK). */
export class PortalFejl extends Error {
  constructor(readonly status: number) {
    super(`Portalen svarede ${status}`);
  }
}

function sdk(): NonNullable<Window['Stjaer']> {
  if (!window.Stjaer) throw new PortalFejl(0);
  return window.Stjaer;
}

async function kald<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    const status = (e as { status?: unknown })?.status;
    throw new PortalFejl(typeof status === 'number' ? status : 0);
  }
}

/** Indhold af en type i portalen (godkendt fra alle og spillerens eget; admin ser alt), som portalen sender det. */
export function hentIndhold(type: string): Promise<unknown[]> {
  return kald(async () => (await sdk().hent(type)).items ?? []);
}

/** Ét element med data. */
export function hentEtIndhold(id: string): Promise<unknown> {
  return kald(async () => (await sdk().hentEn(id)).data);
}

/** Send noget nyt til portalen. Det venter på godkendelse hos admin. Giver portalens svar. */
export function sendIndhold(type: string, titel: string, data: unknown, billede: string): Promise<unknown> {
  return kald(() => sdk().gem(type, titel, data, billede));
}

/** Til portalens login (eller valg af spiller, hvis man er logget ind uden en), og tilbage til spillet bagefter. */
export function logInd(mig: Mig): void {
  const s = window.Stjaer;
  if (!s) return;
  if (mig.loggedIn) s.skiftSpiller();
  else s.logInd();
}
