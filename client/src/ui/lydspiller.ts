// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Spiller lydeffekterne (opskrifterne i lyde.ts) og talen (små lydfiler i client/tale) gennem Web Audio.
 *
 * - Lyden slås til og fra med højttaleren i den fælles topbjælke (StjaerLyd.erSlukket()).
 * - iPad giver først lyd efter et tryk: lyden vækkes ved hvert tryk, til den kører.
 * - Talen: ligger der en fil i client/tale med en tings navn (fx `trex.mp3`), siges den. Mangler filen, er der stille.
 *   Hvilke ord der kan indtales, står i docs/tale.md.
 */
import { LYDE, type Lyd, type LydNavn, type Stoej, type Tone } from './lyde';

/**
 * Talens filer, fundet når spillet bygges: navn (uden endelse) -> adresse.
 * `?no-inline`: små filer må ikke blive til data:-adresser, for CSP'ens connect-src tillader ikke fetch af data:.
 */
const TALEFILER: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../tale/*.{mp3,m4a,ogg,wav}', { eager: true, query: '?no-inline', import: 'default' })).map(([sti, url]) => [
    sti.split('/').at(-1)!.replace(/\.[a-z0-9]+$/, ''),
    url,
  ]),
);

const STYRKE = 0.8;

class Lydspiller {
  private ctx: AudioContext | null = null;
  private ud: GainNode | null = null;
  private sidst = new Map<string, number>();
  private tale = new Map<string, Promise<AudioBuffer | null>>();
  private taler: AudioBufferSourceNode | null = null;
  /** Det ord, der sidst blev bedt om. Et ord, hvis fil først er hentet senere, siges ikke. */
  private oensket = 0;
  /** Til browsertestene: de sidste lyde og ord, der blev spillet. */
  readonly log: string[] = [];

  constructor() {
    if (typeof window === 'undefined') return;
    const vaek = () => this.vaek();
    window.addEventListener('pointerdown', vaek, true);
    window.addEventListener('touchend', vaek, true);
  }

  /** Lav eller væk lyden. Skal ske i et tryk på iPad. */
  vaek(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.ud = this.ctx.createGain();
        this.ud.gain.value = STYRKE;
        this.ud.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    // iOS kan også stå i 'interrupted' (appskift, låst skærm): væk lyden ved alt andet end 'running'.
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  get slukket(): boolean {
    return window.StjaerLyd?.erSlukket() ?? false;
  }

  private noter(hvad: string): void {
    this.log.push(hvad);
    if (this.log.length > 300) this.log.shift();
  }

  /** Spil en lydeffekt. Samme lyd lige efter hinanden springes over (lydens `pause`). */
  spil(navn: LydNavn): void {
    const l: Lyd = LYDE[navn];
    const nu = performance.now();
    if (nu - (this.sidst.get(navn) ?? -1e9) < (l.pause ?? 0)) return;
    this.sidst.set(navn, nu);
    this.noter(navn);
    const c = this.ctx;
    if (this.slukket || !c || !this.ud || c.state !== 'running') return;
    for (const d of l.dele) {
      if ('stoej' in d) this.stoej(c, d);
      else this.tone(c, d);
    }
  }

  private tone(c: AudioContext, d: Tone): void {
    const t = c.currentTime + (d.efter ?? 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = d.form;
    o.frequency.setValueAtTime(d.f, t);
    if (d.til !== undefined && d.til !== d.f) o.frequency.exponentialRampToValueAtTime(Math.max(20, d.til), t + d.varighed);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(d.styrke, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d.varighed);
    o.connect(g).connect(this.ud!);
    o.start(t);
    o.stop(t + d.varighed + 0.02);
  }

  private stoej(c: AudioContext, d: Stoej): void {
    const t = c.currentTime + (d.efter ?? 0);
    const n = Math.max(1, Math.floor(c.sampleRate * d.varighed));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = d.filter;
    const g = c.createGain();
    g.gain.value = d.styrke;
    src.connect(f).connect(g).connect(this.ud!);
    src.start(t);
  }

  /** Er der indtalt et ord med det navn? */
  harTale(navn: string): boolean {
    return Object.hasOwn(TALEFILER, navn);
  }

  /**
   * Sig et ord (en tings navn). Det forrige ord stoppes, så de ikke taler i munden på hinanden.
   * Giver false, hvis ordet ikke kan siges nu (ingen fil, lyden er slukket eller ikke vækket).
   */
  sig(navn: string): boolean {
    this.noter(`tale:${navn}`);
    const url = TALEFILER[navn];
    const c = this.ctx;
    const nr = ++this.oensket;
    if (!url || this.slukket || !c || !this.ud || c.state !== 'running') return false;
    let p = this.tale.get(navn);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => c.decodeAudioData(b))
        .catch(() => null);
      this.tale.set(navn, p);
    }
    void p.then((buf) => {
      if (!buf || nr !== this.oensket || this.slukket || c.state !== 'running') return;
      try {
        this.taler?.stop();
      } catch {
        // var allerede stoppet
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(this.ud!);
      src.start();
      this.taler = src;
    });
    return true;
  }
}

export const lydspiller = new Lydspiller();

/** Navnene på de indtalte ord (til tests). */
export const taleNavne = (): string[] => Object.keys(TALEFILER);
