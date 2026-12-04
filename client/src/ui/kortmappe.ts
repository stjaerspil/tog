/**
 * Gem kortet, mine kort og send til Borgmesteren: tre punkter i den fælles burgermenu (ikke i værktøjslinjen).
 *
 * - Gem kortet: kortet lægges i mappen med mine kort (core/kortmappe.ts). Kræver login.
 * - Mine kort: en mappe med billeder af de gemte kort. Et tryk på et kort spiller på det (det nuværende gemmes først),
 *   plusset giver et tomt kort, og skraldespanden (to tryk) smider et kort ud. Et sendt kort har et mærke:
 *   timeglas (Borgmesteren kigger), flueben (godkendt) eller kryds (afvist). Admin ser også de indsendte kort fra
 *   alle børn og kan spille dem.
 * - Send til Borgmesteren: kortet sendes til portalen (type "kort") og venter på Martin i portalens admin.
 *   Ingen præmie endnu. Barnet ser en lille hilsen fra Borgmesteren (billeder, ingen tekst).
 *
 * Uden login sendes barnet til portalens login, og det, det trykkede på, sker af sig selv bagefter. Gæstens kort
 * bliver så barnets kort. Kun knapper og tryk, ingen tekst i spillet (teksten i menuen er portalens fælles menu).
 */
import type { Kort } from '../core/kort';
import type { By } from '../core/byer';
import {
  flytGaestensKort,
  gemKort,
  harIndhold,
  hentKort,
  huskEfterLogin,
  KORT_TYPE,
  kortTitel,
  laesIndsendt,
  markerSendt,
  mineKort,
  nuvaerendeKort,
  saetKort,
  sletKort,
  tagEfterLogin,
  tilPortal,
  type EfterLogin,
  type GemSvar,
  type KortDele,
} from '../core/kortmappe';
import type { KeyValueStore } from '../core/profil';
import { tegnForhaand } from '../render/forhaand';
import { hentEtIndhold, hentIndhold, logInd, menuPunkt, NO_PLAYER, PortalFejl, sendIndhold, type Mig } from '../portal';

/** Et indsendt kort, som portalen viser det i listen. */
interface PortalKort {
  id: string;
  status: string;
  mine: boolean;
  previewUrl: string | null;
  creator: { avatarEmoji?: string } | null;
}

const erPortalKort = (x: unknown): x is PortalKort => {
  const p = x as PortalKort;
  return !!p && typeof p.id === 'string' && /^[0-9a-f-]{1,64}$/i.test(p.id) && typeof p.status === 'string';
};

/** Mærket på et sendt kort. */
const STATUS_IKON: Record<string, string> = { pending: '⏳', approved: '✅', rejected: '❌', hidden: '❌' };

/** Hilsnerne: billeder, ingen tekst. */
const HILSEN = {
  gemt: ['💾', '✔️'],
  sendt: ['🗺️', '➡️', '🎩'],
  alleredeSendt: ['🎩', '👀'],
  tomt: ['🗺️', '❓'],
  fuld: ['🗂️', '❌'],
  vent: ['⏳'],
  fejl: ['❌'],
} as const;
type Hilsen = keyof typeof HILSEN;

function knap(navn: string, ikon: string, tryk: () => void, klasse = 'mappe-knap'): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = klasse;
  b.dataset.knap = navn;
  b.setAttribute('aria-label', navn);
  const i = document.createElement('span');
  i.className = 'mappe-ikon';
  i.textContent = ikon;
  b.append(i);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    tryk();
  });
  return b;
}

export class KortMappe {
  private mig: Mig = NO_PLAYER;
  private rod: HTMLElement | null = null;
  private hilsenTimer = 0;
  /** Status på de sendte kort fra portalen (portalens id -> status). */
  private status = new Map<string, string>();
  /** Til browsertestene: det sidste, der skete. */
  sidste = '';

  constructor(
    private readonly lager: KeyValueStore,
    private readonly kortet: () => { kort: Kort; byer: readonly By[] },
    /** Start spillet forfra med kortet i lageret (siden genindlæses, så alle dele af kortet læses igen). */
    private readonly genstart: () => void = () => location.reload(),
  ) {}

  private get spiller(): string | null {
    return this.mig.player?.id ?? null;
  }

  private billede(dele: KortDele): string {
    try {
      const { kort, byer } = this.kortet();
      return tegnForhaand(kort, dele, byer);
    } catch {
      return '';
    }
  }

  /** Læg punkterne i burgermenuen (efter startTop). */
  start(mig: Mig): void {
    this.mig = mig;
    menuPunkt({ id: 'gem-kort', ikon: '💾', tekst: 'Gem kortet', tryk: () => this.medLogin('gem', () => this.gem()) });
    menuPunkt({ id: 'mine-kort', ikon: '🗂️', tekst: 'Mine kort', tryk: () => this.medLogin('mappe', () => void this.aabn()) });
    menuPunkt({ id: 'send-kort', ikon: '🎩', tekst: 'Send til Borgmesteren', tryk: () => this.medLogin('send', () => void this.send()) });
  }

  /** Kræver login: uden en spiller går barnet til login, og handlingen sker bagefter (foerSpil). */
  private medLogin(handling: EfterLogin, goer: () => void): void {
    if (this.mig.player) return goer();
    if (!window.Stjaer) return this.hils('fejl');
    huskEfterLogin(this.lager, handling);
    this.sidste = `login-${handling}`;
    logInd(this.mig);
  }

  /**
   * Kaldes, lige før spillet startes for en spiller. Kommer barnet tilbage fra login efter et tryk på gem, mappe eller
   * send, bliver gæstens kort barnets kort. Giver det, der skal ske, når spillet kører (eller null).
   */
  foerSpil(mig: Mig): (() => void) | null {
    this.mig = mig;
    const spiller = mig.player?.id;
    if (!spiller) return null;
    const handling = tagEfterLogin(this.lager);
    if (!handling) return null;
    flytGaestensKort(this.lager, spiller, (d) => this.billede(d));
    return () => {
      if (handling === 'gem') this.gem();
      else if (handling === 'send') void this.send();
      else void this.aabn();
    };
  }

  /** Gem kortet i mappen. */
  gem(): GemSvar {
    const dele = nuvaerendeKort(this.lager, this.spiller);
    const svar = gemKort(this.lager, this.spiller, dele, harIndhold(dele) ? this.billede(dele) : '');
    if (svar.ok) this.hils('gemt');
    else this.hils(svar.grund === 'tomt' ? 'tomt' : svar.grund === 'fuld' ? 'fuld' : 'fejl');
    return svar;
  }

  /** Send kortet til Borgmesteren. Det gemmes også i mappen, så barnet kan se, at det er sendt. */
  async send(): Promise<void> {
    const dele = nuvaerendeKort(this.lager, this.spiller);
    if (!harIndhold(dele)) return this.hils('tomt');
    const billede = this.billede(dele);
    const gemt = gemKort(this.lager, this.spiller, dele, billede);
    if (gemt.ok && gemt.kort.sendt) return this.hils('alleredeSendt');
    this.sidste = 'sender';
    try {
      const svar = (await sendIndhold(KORT_TYPE, kortTitel(dele, this.mig.player?.name ?? this.mig.player?.avatarName), tilPortal(dele), billede)) as {
        id?: unknown;
      };
      if (gemt.ok && typeof svar?.id === 'string') {
        markerSendt(this.lager, this.spiller, gemt.kort.id, svar.id);
        this.status.set(svar.id, 'pending');
      }
      this.hils('sendt');
    } catch (e) {
      // 401: login er udløbet. Til login, og send bagefter.
      if (e instanceof PortalFejl && e.status === 401) {
        huskEfterLogin(this.lager, 'send');
        logInd({ ...this.mig, loggedIn: false });
        return;
      }
      this.hils(e instanceof PortalFejl && e.status === 429 ? 'vent' : 'fejl');
    }
    if (this.rod) this.tegnMappe();
  }

  /** Vis en hilsen midt på skærmen et øjeblik, med en lyd. */
  private hils(h: Hilsen): void {
    this.sidste = h;
    document.querySelector('.kort-hilsen')?.remove();
    window.clearTimeout(this.hilsenTimer);
    const d = document.createElement('div');
    d.className = `kort-hilsen hilsen-${h}`;
    d.dataset.hilsen = h;
    for (const ikon of HILSEN[h]) {
      const s = document.createElement('span');
      s.textContent = ikon;
      d.append(s);
    }
    document.body.append(d);
    this.hilsenTimer = window.setTimeout(() => d.remove(), 2600);
    const lyd = window.StjaerLyd;
    if (h === 'gemt' || h === 'sendt') lyd?.rigtigt();
    else if (h !== 'alleredeSendt') lyd?.forkert();
  }

  // ---------- Mappen ----------

  /** Åbn mappen med mine kort (og de indsendte kort for admin). */
  async aabn(): Promise<void> {
    this.luk();
    this.rod = document.createElement('div');
    this.rod.className = 'mappe';
    this.rod.addEventListener('click', (e) => e.target === this.rod && this.luk());
    document.body.append(this.rod);
    this.tegnMappe();
    this.sidste = 'mappe';
    const rod = this.rod;
    const foer = this.statusAftryk();
    await this.hentStatus();
    if (this.rod !== rod) return;
    // Tegnes kun igen, hvis noget er ændret (så et tryk på skraldespanden ikke går tabt).
    if (this.statusAftryk() !== foer) this.tegnMappe();
    rod.dataset.klar = '1';
  }

  private statusAftryk(): string {
    return JSON.stringify([[...this.status], this.indsendte.map((p) => [p.id, p.status])]);
  }

  luk(): void {
    this.rod?.remove();
    this.rod = null;
  }

  private indsendte: PortalKort[] = [];

  /** Hent status på de sendte kort (og for admin: alle indsendte kort). Uden portalen vises mappen bare uden. */
  private async hentStatus(): Promise<void> {
    try {
      const l = (await hentIndhold(KORT_TYPE)).filter(erPortalKort);
      this.status = new Map(l.filter((k) => k.mine).map((k) => [k.id, k.status]));
      this.indsendte = this.mig.roles?.includes('admin') ? l.filter((k) => !k.mine) : [];
    } catch {
      this.indsendte = [];
    }
  }

  private tegnMappe(): void {
    const rod = this.rod;
    if (!rod) return;
    rod.replaceChildren();
    const panel = document.createElement('div');
    panel.className = 'mappe-panel';
    panel.append(knap('luk-mappe', '✖️', () => this.luk(), 'mappe-knap mappe-luk'));

    const gitter = document.createElement('div');
    gitter.className = 'mappe-gitter';
    gitter.dataset.mappe = 'mine';
    gitter.append(knap('nyt-kort', '➕', () => this.skift({}), 'mappe-kort mappe-nyt'));
    for (const k of mineKort(this.lager, this.spiller)) {
      const kort = document.createElement('div');
      kort.className = 'mappe-kort';
      kort.dataset.kort = k.id;
      const vis = knap('hent-kort', '', () => {
        const dele = hentKort(this.lager, this.spiller, k.id);
        if (dele) this.skift(dele);
        else this.hils('fejl');
      }, 'mappe-billede');
      if (k.billede.startsWith('data:image/png;base64,')) {
        const img = document.createElement('img');
        img.src = k.billede;
        img.alt = '';
        img.draggable = false;
        vis.append(img);
      }
      kort.append(vis);
      if (k.sendt) {
        const m = document.createElement('span');
        m.className = 'mappe-maerke';
        m.dataset.status = this.status.get(k.sendt) ?? 'pending';
        m.textContent = STATUS_IKON[m.dataset.status] ?? '⏳';
        kort.append(m);
      }
      const slet = knap('slet-kort', '🗑️', () => {
        if (slet.dataset.klar !== '1') {
          slet.dataset.klar = '1';
          slet.querySelector('.mappe-ikon')!.textContent = '✔️';
          window.setTimeout(() => {
            if (!slet.isConnected) return;
            delete slet.dataset.klar;
            slet.querySelector('.mappe-ikon')!.textContent = '🗑️';
          }, 5000);
          return;
        }
        sletKort(this.lager, this.spiller, k.id);
        this.tegnMappe();
      }, 'mappe-knap mappe-slet');
      kort.append(slet);
      gitter.append(kort);
    }
    panel.append(gitter);

    if (this.indsendte.length > 0) {
      const top = document.createElement('div');
      top.className = 'mappe-overskrift';
      top.textContent = '🎩';
      const andre = document.createElement('div');
      andre.className = 'mappe-gitter';
      andre.dataset.mappe = 'indsendte';
      for (const p of this.indsendte) {
        const kort = document.createElement('div');
        kort.className = 'mappe-kort';
        kort.dataset.portal = p.id;
        const vis = knap('hent-indsendt', '', () => void this.hentIndsendt(p.id), 'mappe-billede');
        // Billedet kommer fra portalen på samme domæne (en sti, aldrig en fremmed adresse).
        if (p.previewUrl && /^\/api\/v1\/indhold\/[0-9a-f-]+\/billede$/i.test(new URL(p.previewUrl, location.origin).pathname)) {
          const img = document.createElement('img');
          img.src = new URL(p.previewUrl, location.origin).pathname;
          img.alt = '';
          img.draggable = false;
          vis.append(img);
        }
        kort.append(vis);
        const hvem = document.createElement('span');
        hvem.className = 'mappe-hvem';
        hvem.textContent = p.creator?.avatarEmoji ?? '🙂';
        const m = document.createElement('span');
        m.className = 'mappe-maerke';
        m.dataset.status = p.status;
        m.textContent = STATUS_IKON[p.status] ?? '⏳';
        kort.append(hvem, m);
        andre.append(kort);
      }
      panel.append(top, andre);
    }
    rod.append(panel);
  }

  /** Spil på et andet kort. Det nuværende gemmes i mappen først, så intet går tabt. */
  skift(dele: KortDele): boolean {
    const nu = nuvaerendeKort(this.lager, this.spiller);
    if (harIndhold(nu)) {
      const svar = gemKort(this.lager, this.spiller, nu, this.billede(nu));
      if (!svar.ok) {
        this.hils(svar.grund === 'fuld' ? 'fuld' : 'fejl');
        return false;
      }
    }
    if (!saetKort(this.lager, this.spiller, dele)) {
      this.hils('fejl');
      return false;
    }
    this.sidste = 'skiftet';
    this.luk();
    this.genstart();
    return true;
  }

  /** Admin: spil på et indsendt kort. */
  private async hentIndsendt(id: string): Promise<void> {
    try {
      const dele = laesIndsendt(await hentEtIndhold(id));
      if (!dele) return this.hils('fejl');
      this.skift(dele);
    } catch {
      this.hils('fejl');
    }
  }
}
