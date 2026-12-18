// Kopieret fra age-of-stjaer @ 850eb31 (uden dæmpning under tale: Tog har ingen tale endnu)
/**
 * Baggrundsmusikken (client/musik, CC0, se docs/musik.md) og dens punkt i den fælles burgermenu.
 *
 * - Musikken går gennem lydspillerens Web Audio, så styrken kan sættes (også på iPad, hvor <audio>.volume ikke virker).
 *   Filen streames af et <audio>-element, så et langt stykke ikke skal pakkes ud i hukommelsen.
 * - Den starter først ved et tryk (iPad) og spiller stykkerne i blandet rækkefølge (core/musik.ts `blandListe`).
 * - Punktet 🎵 i menuen slår kun musikken fra. Lyden i menuen slår al lyd fra, også musikken (hændelsen stjaer:lyd).
 * - Valget huskes pr. profil (core/musik.ts). Når siden er skjult (appskift), holder musikken pause.
 */
import { blandListe, gemMusik, hentMusik, MUSIK_STYRKE, SPILLELISTE } from '../core/musik';
import type { KeyValueStore } from '../core/profil';
import { menuPunkt, type PunktHaandtag } from '../portal';
import { lydspiller } from './lydspiller';

const FILER: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../musik/*.mp3', { eager: true, query: '?no-inline', import: 'default' })).map(([sti, url]) => [
    sti.split('/').at(-1)!.replace(/\.mp3$/, ''),
    url,
  ]),
);

class Musik {
  private lager: KeyValueStore | null = null;
  private spiller: () => string | null = () => null;
  private lyd: HTMLAudioElement | null = null;
  private styrke: GainNode | null = null;
  private nr = 0;
  private liste: readonly string[] = blandListe(SPILLELISTE, null, Math.random);
  private punkt: PunktHaandtag | null = null;

  /** Kobl musikken til profilens lager og lyt efter tryk (iPad giver først lyd efter et tryk). */
  start(lager: KeyValueStore, spiller: () => string | null): void {
    this.lager = lager;
    this.spiller = spiller;
    const vaek = () => this.opdater();
    window.addEventListener('pointerdown', vaek, true);
    window.addEventListener('touchend', vaek, true);
    document.addEventListener('visibilitychange', vaek);
    // Lyden i den fælles menu slår også musikken fra og til.
    window.addEventListener('stjaer:lyd', vaek);
    this.visKnap();
  }

  /** Skal musikken spille lige nu? */
  get taendt(): boolean {
    return !!this.lager && hentMusik(this.lager, this.spiller());
  }

  get spillerNu(): boolean {
    return !!this.lyd && !this.lyd.paused;
  }

  /** Start eller stop musikken efter knappen, højttaleren og om siden kan ses. */
  opdater(): void {
    this.visKnap();
    const skal = this.taendt && !lydspiller.slukket && document.visibilityState !== 'hidden';
    if (!skal) {
      this.lyd?.pause();
      return;
    }
    const c = lydspiller.vaek();
    if (!c) return;
    if (!this.lyd) {
      const a = new Audio();
      a.preload = 'auto';
      a.addEventListener('playing', () => this.visKnap());
      a.addEventListener('pause', () => this.visKnap());
      a.addEventListener('ended', () => {
        this.nr++;
        if (this.nr >= this.liste.length) {
          // Runden er slut: bland igen, uden at det stykke, der lige spillede, kommer først.
          this.liste = blandListe(SPILLELISTE, this.liste[this.liste.length - 1] ?? null, Math.random);
          this.nr = 0;
        }
        this.saetStykke();
        void a.play().catch(() => undefined);
      });
      try {
        const src = c.createMediaElementSource(a);
        this.styrke = c.createGain();
        this.styrke.gain.value = MUSIK_STYRKE;
        src.connect(this.styrke).connect(lydspiller.udgang!);
      } catch {
        a.volume = MUSIK_STYRKE * 0.8;
      }
      this.lyd = a;
      this.saetStykke();
    }
    if (this.lyd.paused) void this.lyd.play().catch(() => undefined);
  }

  private saetStykke(): void {
    const url = FILER[this.liste[this.nr]];
    if (this.lyd && url) this.lyd.src = url;
  }

  /** Punktet 🎵 i den fælles burgermenu, under lyden. */
  lavPunkt(): void {
    if (this.punkt) return;
    this.punkt = menuPunkt({
      id: 'musik',
      ikon: '🎵',
      tekst: 'Musik',
      taendt: this.taendt,
      tryk: () => {
        if (this.lager) gemMusik(this.lager, this.spiller(), !this.taendt);
        lydspiller.spil('tryk');
        this.opdater();
      },
    });
    this.visKnap();
  }

  private visKnap(): void {
    const til = this.taendt && !lydspiller.slukket;
    // Punktet viser barnets valg, også mens al lyd er slukket.
    this.punkt?.opdater({ taendt: this.taendt });
    document.body.dataset.musik = til ? (this.spillerNu ? 'spiller' : 'til') : 'fra';
  }
}

export const musik = new Musik();
