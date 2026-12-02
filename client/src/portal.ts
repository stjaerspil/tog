// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Broen til Stjær Spillet (portalen). Login ejes af portalen: en fælles cookie på .stjaerspillet.dk,
 * som portalens SDK bruger. Spillet har ikke sit eget login og skal altid kunne spilles uden,
 * også når portalen er nede eller langsom.
 */
export const PORTAL = 'https://stjaerspillet.dk';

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
    StjaerUI?: { start(top: HTMLElement): Promise<Mig> };
    StjaerLyd?: { tryk(): void; plop(): void; rigtigt(): void; forkert(): void; sluk(off: boolean): void; erSlukket(): boolean };
  }
}

/** Hent portalens SDK. Er portalen nede eller langsom, går vi videre uden. */
function loadSdk(timeoutMs: number): Promise<void> {
  return new Promise((done) => {
    if (window.Stjaer) return done();
    const s = document.createElement('script');
    s.src = PORTAL + '/sdk/stjaer.js';
    s.onload = s.onerror = () => done();
    window.setTimeout(done, timeoutMs);
    document.head.appendChild(s);
  });
}

/** Tegn den fælles topbjælke (hjem, lyd, spillerens figur eller log ind) og find ud af, hvem der spiller. */
export async function startTopBar(top: HTMLElement): Promise<Mig> {
  await loadSdk(3000);
  if (!window.StjaerUI) return NO_PLAYER;
  try {
    return await window.StjaerUI.start(top);
  } catch {
    return NO_PLAYER;
  }
}
