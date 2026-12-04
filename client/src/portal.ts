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
    Stjaer?: { portal: string; mig(): Promise<Mig>; logInd(): void; skiftSpiller(): void };
    StjaerTop?: {
      start(top: HTMLElement | null, valg?: { punkter?: MenuPunkt[] }): Promise<Mig>;
      punkt(def: MenuPunkt): PunktHaandtag;
      luk(): void;
    };
    StjaerLyd?: { tryk(): void; plop(): void; rigtigt(): void; forkert(): void; sluk(off: boolean): void; erSlukket(): boolean };
  }
}

/** Hent et script. Findes det ikke, eller er det langsomt, går vi videre uden. */
function hentScript(src: string, findes: () => boolean, timeoutMs: number): Promise<void> {
  return new Promise((done) => {
    if (findes()) return done();
    const s = document.createElement('script');
    s.src = src;
    s.onload = s.onerror = () => done();
    window.setTimeout(done, timeoutMs);
    document.head.appendChild(s);
  });
}

/** Hent den fælles top (udseende og kode). */
function hentTop(timeoutMs: number): Promise<void> {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `${TOP}.css`;
  document.head.appendChild(l);
  return hentScript(`${TOP}.js`, () => !!window.StjaerTop, timeoutMs);
}

/**
 * Tegn den fælles top oven på spillet (tilbage til kortet, og menuen med spiller, log ind, lyd og spillets egne punkter),
 * og find ud af, hvem der spiller. Uden portalen eller toppen spilles der som gæst.
 */
export async function startTop(punkter: MenuPunkt[] = []): Promise<Mig> {
  await Promise.all([hentScript(SDK, () => !!window.Stjaer, 3000), hentTop(3000)]);
  if (!window.StjaerTop) return NO_PLAYER;
  try {
    return await window.StjaerTop.start(null, { punkter });
  } catch {
    return NO_PLAYER;
  }
}

/** Læg et af spillets egne punkter i burgermenuen (efter startTop). Uden toppen: null. */
export function menuPunkt(def: MenuPunkt): PunktHaandtag | null {
  try {
    return window.StjaerTop?.punkt(def) ?? null;
  } catch {
    return null;
  }
}
