/**
 * Spiller lydbilledet (core/lydbillede.ts): tog, der tøffer og klik-klakker, fugle, vind og vand.
 *
 * - De korte lyde er opskrifter i lyde.ts og spilles gennem lydspilleren med styrke og retning.
 * - Vind og vand lyder hele tiden: støj gennem et filter, som langsomt bølger. Deres styrke følger det, der er på skærmen.
 * - Højttaleren i menuen slår det hele fra. Når siden er skjult (appskift), er der stille.
 * - Ingen lydfiler, så intet at hente og ingen licenser.
 */
import { Lydbillede, type Lydkilde, type Udsyn } from '../core/lydbillede';
import type { Kort } from '../core/kort';
import type { Kamera } from '../render/kamera';
import { screenToTile } from '../render/iso';
import { lydspiller } from './lydspiller';

/** Største styrke for vind og vand (de skal kun lige kunne høres under togene og musikken). */
const VIND_MAX = 0.05;
const VAND_MAX = 0.07;
/** Så ofte (sekunder) der kigges efter græs og vand på skærmen. */
const KIG = 0.5;
/** Så mange punkter på skærmen (på hver led), der kigges på. */
const PUNKTER = 7;

interface Sus {
  styrke: GainNode;
}

/** Støj i to sekunder, der kan gentages. */
function stoejBuffer(c: AudioContext): AudioBuffer {
  const n = c.sampleRate * 2;
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Hvor stor en del af skærmen der er græs/skov og vand. */
export function udsyn(kamera: Kamera, kort: Kort): Udsyn {
  let groen = 0;
  let vand = 0;
  for (let i = 0; i < PUNKTER; i++) {
    for (let j = 0; j < PUNKTER; j++) {
      const w = kamera.tilVerden(((i + 0.5) / PUNKTER) * kamera.bredde, ((j + 0.5) / PUNKTER) * kamera.hoejde);
      const { col, row } = screenToTile(w.x, w.y);
      if (!kort.indenfor(col, row)) continue;
      const t = kort.hent(col, row);
      if (t === 'graes' || t === 'skov') groen++;
      else if (t === 'vand' || t === 'vadested') vand++;
    }
  }
  const n = PUNKTER * PUNKTER;
  return { zoom: kamera.zoom, groen: groen / n, vand: vand / n };
}

export class Lydlandskab {
  private readonly billede = new Lydbillede();
  private vind: Sus | null = null;
  private vand: Sus | null = null;
  private sidstKig = KIG;
  private sidstUdsyn: Udsyn = { zoom: 1, groen: 0, vand: 0 };
  /** Til browsertestene: styrken af vind og vand, som den sidst blev sat. */
  readonly nu = { vind: 0, vand: 0 };

  constructor(
    private readonly kamera: () => Kamera,
    private readonly kort: Kort,
    private readonly kilder: () => Lydkilde[],
  ) {}

  /** Tiden går `dt` sekunder (0, mens spillet holder pause). */
  tik(dt: number): void {
    this.sidstKig += dt;
    if (this.sidstKig >= KIG) {
      this.sidstKig = 0;
      this.sidstUdsyn = udsyn(this.kamera(), this.kort);
    }
    const u = { ...this.sidstUdsyn, zoom: this.kamera().zoom };
    const trin = this.billede.tik(dt, this.kilder(), u);
    for (const h of trin.haendelser) lydspiller.spil(h.lyd, { styrke: h.styrke, pan: h.pan, daemp: h.daemp, fri: true });
    const stille = lydspiller.slukket || document.visibilityState === 'hidden' || dt <= 0;
    this.nu.vind = stille ? 0 : trin.vind;
    this.nu.vand = stille ? 0 : trin.vand;
    this.sus();
  }

  /** Sæt vind og vand i gang (første gang lyden kører) og skru dem op og ned. */
  private sus(): void {
    const ud = lydspiller.udgang;
    const c = ud?.context as AudioContext | undefined;
    if (!ud || !c || c.state !== 'running') return;
    if (!this.vind) {
      const buf = stoejBuffer(c);
      this.vind = this.lavSus(c, ud, buf, 'lowpass', 420, 0.8, 0.11, 160);
      this.vand = this.lavSus(c, ud, buf, 'bandpass', 1700, 1.2, 0.9, 500);
    }
    const t = c.currentTime;
    this.vind.styrke.gain.setTargetAtTime(this.nu.vind * VIND_MAX, t, 0.5);
    this.vand!.styrke.gain.setTargetAtTime(this.nu.vand * VAND_MAX, t, 0.5);
  }

  /** Støj gennem et filter, hvis frekvens bølger langsomt op og ned (`bølge` gange i sekundet, `udsving` Hz). */
  private lavSus(c: AudioContext, ud: AudioNode, buf: AudioBuffer, type: BiquadFilterType, hz: number, q: number, boelge: number, udsving: number): Sus {
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // Vind og vand starter forskellige steder i støjen, så de ikke lyder ens.
    const start = Math.random() * buf.duration;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    const lfo = c.createOscillator();
    lfo.frequency.value = boelge;
    const dybde = c.createGain();
    dybde.gain.value = udsving;
    lfo.connect(dybde).connect(f.frequency);
    const styrke = c.createGain();
    styrke.gain.value = 0;
    src.connect(f).connect(styrke).connect(ud);
    src.start(0, start);
    lfo.start();
    return { styrke };
  }
}
