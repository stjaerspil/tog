// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Spillets lydeffekter som opskrifter: toner og støj, som browseren laver selv (Web Audio), som i version 1.
 * Ingen lydfiler, så intet at hente og ingen licenser. Filen er ren data, så den kan testes uden browser.
 */

export interface Tone {
  /** Frekvens i Hz ved start, og `til` ved slut (glider). */
  f: number;
  til?: number;
  /** Sekunder. */
  varighed: number;
  form: 'sine' | 'triangle' | 'square' | 'sawtooth';
  styrke: number;
  /** Sekunder efter lydens start. */
  efter?: number;
}

export interface Stoej {
  stoej: true;
  varighed: number;
  styrke: number;
  /** Lavpasfilter i Hz: lav er dump (puf), høj er hvæsende (plask). */
  filter: number;
  efter?: number;
}

export interface Lyd {
  dele: (Tone | Stoej)[];
  /** Mindst så mange millisekunder mellem to af samme lyd, så en stor kamp ikke larmer. */
  pause?: number;
}

const tone = (f: number, varighed: number, form: Tone['form'], styrke: number, til = f, efter = 0): Tone => ({ f, til, varighed, form, styrke, efter });
const stoej = (varighed: number, styrke: number, filter: number, efter = 0): Stoej => ({ stoej: true, varighed, styrke, filter, efter });

export const LYDE = {
  // knapper
  tryk: { dele: [tone(660, 0.07, 'triangle', 0.15, 880)], pause: 30 },
  forkert: { dele: [tone(220, 0.16, 'triangle', 0.18, 200), tone(185, 0.26, 'triangle', 0.18, 170, 0.13)], pause: 80 },
  plop: { dele: [tone(520, 0.2, 'sine', 0.25, 140)], pause: 60 },

  // sporet
  /** Et stykke spor klikker på plads. */
  klik: { dele: [tone(900, 0.04, 'square', 0.04, 700), stoej(0.03, 0.06, 3000)], pause: 70 },
  /** Sporet bliver til en rundbane. */
  rundt: { dele: [523, 659, 784].map((f, i) => tone(f, 0.16, 'triangle', 0.14, f, i * 0.1)), pause: 300 },
  /** Et sporskifte skifter vej: et dybt klonk af træ og metal. */
  klonk: { dele: [tone(190, 0.09, 'square', 0.1, 120), stoej(0.07, 0.14, 900), tone(330, 0.06, 'triangle', 0.1, 260, 0.06)], pause: 120 },
  /** Viskelæderet fjerner et stykke. */
  visk: { dele: [stoej(0.12, 0.1, 1400)], pause: 90 },

  // toget
  /** Toget sættes på sporet. */
  saet: { dele: [tone(220, 0.12, 'triangle', 0.15, 140)], pause: 60 },
  /** Toget fløjter (to toner, som et damptog). */
  floejt: { dele: [tone(784, 0.55, 'sine', 0.12, 760), tone(988, 0.55, 'sine', 0.1, 950), stoej(0.5, 0.03, 5000)], pause: 400 },
  /** Toget løftes af sporet. */
  puf: { dele: [stoej(0.18, 0.12, 700)], pause: 90 },

  // vejene
  /** Et køretøj dytter (to korte dyt), når barnet trykker på det. */
  dyt: { dele: [0, 0.2].flatMap((t) => [tone(415, 0.13, 'square', 0.06, 410, t), tone(523, 0.13, 'square', 0.045, 518, t)]), pause: 450 },
  /** Klokken ved en overkørsel ringer, mens bommene er nede (et dæmpet ding). */
  klokke: { dele: [tone(1320, 0.22, 'sine', 0.05, 1300), tone(2640, 0.1, 'sine', 0.015, 2600)], pause: 600 },

  // dyr og både (sættes ud, eller barnet trykker på dem)
  /** Koen: et langt, dybt muh. */
  mu: { dele: [tone(150, 0.25, 'sawtooth', 0.07, 175), tone(175, 0.6, 'sawtooth', 0.07, 120, 0.22)], pause: 400 },
  /** Grisen: to korte øf. */
  oef: { dele: [0, 0.2].map((e) => tone(340, 0.12, 'square', 0.06, 210, e)), pause: 300 },
  /** Fåret: et rystende mæh. */
  maeh: { dele: [0, 0.09, 0.18, 0.27].map((e, i) => tone(i % 2 ? 470 : 430, 0.1, 'sawtooth', 0.05, i % 2 ? 440 : 450, e)), pause: 400 },
  /** Hesten: et vrinsk, der går ned. */
  vrinsk: { dele: [0, 0.07, 0.14, 0.21, 0.28].map((e, i) => tone(1100 - i * 110, 0.08, 'sawtooth', 0.04, 1000 - i * 110, e)), pause: 400 },
  /** Hønen: kykliky. */
  kykliky: { dele: [[600, 0], [700, 0.1], [760, 0.2], [900, 0.32]].map(([f, e]) => tone(f, e === 0.32 ? 0.35 : 0.09, 'square', 0.04, f * 1.05, e)), pause: 400 },
  /** Anden: rap rap. */
  rap: { dele: [0, 0.16].map((e) => tone(420, 0.1, 'square', 0.06, 300, e)), pause: 300 },
  /** Sejlbåden: en tuden i et horn. */
  tut: { dele: [tone(196, 0.5, 'triangle', 0.16, 190), tone(247, 0.5, 'triangle', 0.1, 240)], pause: 400 },
  /** Motorbåden: en brummende motor, der speeder op. */
  brum: { dele: [tone(70, 0.6, 'sawtooth', 0.08, 120), stoej(0.5, 0.05, 500)], pause: 400 },

  // landingsbanen og flyene
  /** Landingsbanen bygges. */
  bane: { dele: [392, 523, 659, 784].map((f, i) => tone(f, 0.12, 'triangle', 0.12, f, i * 0.08)), pause: 300 },
  /** Et fly suser forbi. */
  fly: { dele: [tone(220, 0.8, 'sawtooth', 0.04, 140), stoej(0.8, 0.07, 1800)], pause: 500 },
} satisfies Record<string, Lyd>;

export type LydNavn = keyof typeof LYDE;

export const erLyd = (navn: unknown): navn is LydNavn => typeof navn === 'string' && Object.hasOwn(LYDE, navn);

/** Hvor længe lyden varer, i sekunder (til tests). */
export const varighed = (l: Lyd): number => Math.max(...l.dele.map((d) => (d.efter ?? 0) + d.varighed));
