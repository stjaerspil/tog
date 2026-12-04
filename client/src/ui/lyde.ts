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
  // byer og stationer
  /** Toget holder ved en station: en klokke, der ringer to gange. */
  station: { dele: [tone(1320, 0.3, 'sine', 0.12, 1300), tone(1760, 0.2, 'sine', 0.05), tone(1320, 0.35, 'sine', 0.12, 1300, 0.3), tone(1760, 0.25, 'sine', 0.05, 1760, 0.3)], pause: 600 },
  /** Passagerer er kommet frem: en glad lille fanfare. */
  frem: { dele: [523, 659, 784, 1047].map((f, i) => tone(f, i === 3 ? 0.35 : 0.13, 'triangle', 0.16, f, i * 0.11)), pause: 500 },
  /** En passager stiger på toget. */
  paa: { dele: [tone(440, 0.09, 'triangle', 0.14, 700)], pause: 90 },

  /** Toget løftes af sporet. */
  puf: { dele: [stoej(0.18, 0.12, 700)], pause: 90 },

  // vejene
  /** Et køretøj dytter (to korte dyt), når barnet trykker på det. */
  dyt: { dele: [0, 0.2].flatMap((t) => [tone(415, 0.13, 'square', 0.06, 410, t), tone(523, 0.13, 'square', 0.045, 518, t)]), pause: 450 },
  /** Klokken ved en overkørsel ringer, mens bommene er nede (et dæmpet ding). */
  klokke: { dele: [tone(1320, 0.22, 'sine', 0.05, 1300), tone(2640, 0.1, 'sine', 0.015, 2600)], pause: 600 },

  // dyrene og bådene (core/liv.ts)
  /** Koen: et dybt muh, der glider ned. */
  muh: { dele: [tone(150, 0.75, 'sawtooth', 0.07, 118), tone(300, 0.7, 'triangle', 0.05, 236)], pause: 600 },
  /** Grisen: to korte grynt. */
  oef: { dele: [stoej(0.12, 0.12, 500), tone(120, 0.12, 'square', 0.05, 90), stoej(0.12, 0.12, 500, 0.18), tone(130, 0.12, 'square', 0.05, 95, 0.18)], pause: 500 },
  /** Fåret: et bævrende bæh. */
  baeh: { dele: [0, 1, 2, 3, 4].map((i) => tone(i % 2 ? 430 : 470, 0.1, 'sawtooth', 0.05, i % 2 ? 470 : 430, i * 0.1)), pause: 600 },
  /** Hesten: et vrinsk, der går op og ned. */
  vrinsk: { dele: [tone(700, 0.25, 'sawtooth', 0.05, 1200), tone(1100, 0.45, 'sawtooth', 0.04, 500, 0.22)], pause: 700 },
  /** Geden: et højt, bævrende mæh. */
  maeh: { dele: [0, 1, 2, 3].map((i) => tone(i % 2 ? 620 : 680, 0.09, 'sawtooth', 0.045, i % 2 ? 680 : 620, i * 0.09)), pause: 600 },
  /** Hønen: kluk kluk kluk. */
  kluk: { dele: [0, 1, 2].map((i) => tone(900, 0.06, 'square', 0.04, 600, i * 0.14)), pause: 500 },
  /** Kaninen: et lille piv. */
  piv: { dele: [tone(1400, 0.08, 'sine', 0.08, 1800)], pause: 400 },
  /** Hunden: vov vov. */
  vov: { dele: [stoej(0.1, 0.12, 900), tone(260, 0.1, 'sawtooth', 0.07, 170), stoej(0.1, 0.12, 900, 0.22), tone(270, 0.1, 'sawtooth', 0.07, 175, 0.22)], pause: 500 },
  /** Anden: rap rap. */
  rap: { dele: [tone(520, 0.1, 'square', 0.06, 440), stoej(0.1, 0.05, 2000), tone(520, 0.1, 'square', 0.06, 440, 0.16), stoej(0.1, 0.05, 2000, 0.16)], pause: 400 },
  /** T-rex: et stort, rumlende brøl. */
  broel: { dele: [stoej(0.9, 0.22, 450), tone(110, 0.9, 'sawtooth', 0.1, 60), tone(165, 0.6, 'square', 0.04, 90)], pause: 900 },
  /** De store, rolige dinosaurer: et dybt hornagtigt brøl. */
  dino: { dele: [tone(90, 0.8, 'sawtooth', 0.08, 70), tone(135, 0.8, 'triangle', 0.08, 110), stoej(0.6, 0.06, 300)], pause: 900 },
  /** Et dyr eller en båd sættes ud. */
  hop: { dele: [tone(330, 0.12, 'triangle', 0.14, 660)], pause: 60 },
  /** Båden: et tut i hornet. */
  tut: { dele: [tone(233, 0.6, 'sawtooth', 0.06, 230), tone(349, 0.6, 'triangle', 0.06, 345)], pause: 500 },
  /** Et propelfly brummer. */
  brum: { dele: [tone(95, 0.9, 'sawtooth', 0.07, 120), tone(190, 0.9, 'square', 0.025, 240), stoej(0.9, 0.06, 600)], pause: 700 },
  /** En båd sættes i vandet. */
  plask: { dele: [stoej(0.3, 0.14, 2400), tone(300, 0.15, 'sine', 0.06, 120)], pause: 100 },
  // lydbilledet (ui/lydbillede.ts): spilles med styrke og retning efter, hvor på skærmen lyden kommer fra
  /** Damplokomotivets tøf: et pust af damp og et dumpt slag. Stærk og svag skiftes, så det lyder tøf-tøf. */
  toef: { dele: [stoej(0.16, 0.2, 1100), tone(85, 0.07, 'sine', 0.22, 60)] },
  toef2: { dele: [stoej(0.12, 0.12, 900), tone(80, 0.05, 'sine', 0.12, 60)] },
  /** Hjulene over en skinnesamling: klik-klak. */
  skinne: { dele: [tone(1500, 0.02, 'square', 0.03, 1200), stoej(0.025, 0.05, 4000), tone(1300, 0.02, 'square', 0.025, 1000, 0.11), stoej(0.025, 0.04, 3500, 0.11)] },
  /** Toget stopper: damp siver ud. */
  damp: { dele: [stoej(0.9, 0.07, 3500)], pause: 600 },
  /** En lille fugl kvidrer tre gange. */
  fugl: { dele: [0, 0.12, 0.24].map((efter) => tone(3200, 0.07, 'sine', 0.05, 4200, efter)) },
  /** En solsort fløjter op og ned. */
  fugl2: { dele: [tone(1900, 0.18, 'sine', 0.05, 2700), tone(2600, 0.22, 'sine', 0.045, 1800, 0.2), tone(2200, 0.12, 'sine', 0.035, 2500, 0.48)] },
  /** Gøgen: kuk-kuk (goeg). */
  goeg: { dele: [tone(740, 0.28, 'sine', 0.06, 700), tone(590, 0.38, 'sine', 0.06, 560, 0.36)] },
} satisfies Record<string, Lyd>;

export type LydNavn = keyof typeof LYDE;

export const erLyd = (navn: unknown): navn is LydNavn => typeof navn === 'string' && Object.hasOwn(LYDE, navn);

/** Hvor længe lyden varer, i sekunder (til tests). */
export const varighed = (l: Lyd): number => Math.max(...l.dele.map((d) => (d.efter ?? 0) + d.varighed));
