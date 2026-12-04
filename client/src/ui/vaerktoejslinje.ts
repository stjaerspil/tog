/**
 * Værktøjslinjen nederst (Martins ønske 4/12: lettere at overskue): fem store knapper, og de værktøjer, der hører
 * sammen, ligger i en skuffe, der kommer op over knappen.
 *
 * - Byg: skuffen har spor, vej og station. Knappen viser det værktøj, der sidst blev valgt i skuffen.
 * - Landskab: skuffen har skov, sø, bjerg og græs (der fjerner dem), og penslen 1 x 1, 2 x 2 eller 3 x 3.
 * - Tog og liv: deres kataloger som før.
 * - Viskelæderet: for sig selv yderst til højre.
 *
 * Et tryk på en knap, der er valgt, vælger intet (så flytter én finger kortet), og skuffen lukker.
 * Kun billeder og tryk. Ingen tekst, hover, højreklik eller tastatur.
 */
import type { Maling, Pensel } from '../core/landskab';

export type Vaerktoej = 'spor' | 'vej' | 'station' | 'landskab' | 'tog' | 'liv' | 'visk';
export type BygVaerktoej = 'spor' | 'vej' | 'station';
type Gruppe = 'byg' | 'landskab' | 'tog' | 'liv' | 'visk';

const BYG: readonly BygVaerktoej[] = ['spor', 'vej', 'station'];
const IKON_BYG: Record<BygVaerktoej, string> = { spor: 'spor', vej: 'vej', station: 'station' };
const MALINGER: readonly Maling[] = ['skov', 'vand', 'bjerg', 'graes'];
const IKON_MALING: Record<Maling, string> = { skov: 'skov', vand: 'soe', bjerg: 'bjerg', graes: 'graes' };
const PENSLER: readonly Pensel[] = [1, 2, 3];

const gruppeAf = (v: Vaerktoej): Gruppe => ((BYG as readonly string[]).includes(v) ? 'byg' : (v as Gruppe));

export function ikonSti(ikon: string): string {
  // Relativt til mappen, spillet ligger i (/spil/tog/ på portalens domæne).
  return `${import.meta.env.BASE_URL}ikoner/ico-${ikon}.svg`;
}

export function knap(navn: string, ikon: string, tryk: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'knap';
  b.dataset.knap = navn;
  // aria-label er til skærmlæsere og tests, ikke til børnene.
  b.setAttribute('aria-label', navn);
  const i = document.createElement('img');
  i.src = ikonSti(ikon);
  i.alt = '';
  i.draggable = false;
  b.append(i);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    tryk();
  });
  return b;
}

export interface Valg {
  vaerktoej: Vaerktoej | null;
  /** Det, landskabets pensel maler. */
  maling: Maling;
  pensel: Pensel;
}

export class Vaerktoejslinje {
  readonly rod: HTMLElement;
  private readonly grupper = new Map<Gruppe, HTMLButtonElement>();
  private readonly bygSkuffe: HTMLElement;
  private readonly landSkuffe: HTMLElement;
  private readonly underknapper = new Map<string, HTMLButtonElement>();
  /** Det værktøj i byg-skuffen, byg-knappen vælger. */
  sidsteByg: BygVaerktoej = 'spor';

  constructor(
    private readonly valg: () => Valg,
    private readonly vaelg: (v: Vaerktoej | null) => void,
    private readonly vaelgMaling: (m: Maling) => void,
    private readonly vaelgPensel: (p: Pensel) => void,
  ) {
    this.rod = document.createElement('div');
    this.rod.className = 'vaerktoej';
    const raekke = document.createElement('div');
    raekke.className = 'vaerktoej-knapper';
    const gruppe = (g: Gruppe, ikon: string, tryk: () => void) => {
      const b = knap(g, ikon, tryk);
      if (g === 'byg' || g === 'landskab') b.classList.add('gruppe');
      if (g === 'visk') b.classList.add('visk');
      this.grupper.set(g, b);
      raekke.append(b);
    };
    const skift = (v: Vaerktoej) => this.vaelg(this.valg().vaerktoej === v ? null : v);
    gruppe('byg', 'spor', () => (gruppeAf(this.valg().vaerktoej ?? 'tog') === 'byg' ? this.vaelg(null) : this.vaelg(this.sidsteByg)));
    gruppe('landskab', 'skov', () => skift('landskab'));
    gruppe('tog', 'tog', () => skift('tog'));
    gruppe('liv', 'liv', () => skift('liv'));
    gruppe('visk', 'viskelaeder', () => skift('visk'));

    this.bygSkuffe = this.skuffe('byg');
    for (const v of BYG) this.underknap(this.bygSkuffe, v, IKON_BYG[v], () => this.vaelg(v));
    this.landSkuffe = this.skuffe('landskab');
    const malinger = document.createElement('div');
    malinger.className = 'skuffe-del';
    for (const m of MALINGER) this.underknap(malinger, m, IKON_MALING[m], () => this.vaelgMaling(m));
    const pensler = document.createElement('div');
    pensler.className = 'skuffe-del';
    for (const p of PENSLER) this.underknap(pensler, `pensel-${p}`, `pensel-${p}`, () => this.vaelgPensel(p));
    this.landSkuffe.append(malinger, pensler);
    this.rod.append(this.bygSkuffe, this.landSkuffe, raekke);
  }

  private skuffe(g: Gruppe): HTMLElement {
    const s = document.createElement('div');
    s.className = `skuffe skuffe-${g}`;
    s.dataset.skuffe = g;
    s.hidden = true;
    return s;
  }

  private underknap(i: HTMLElement, navn: string, ikon: string, tryk: () => void): void {
    const b = knap(navn, ikon, tryk);
    b.classList.add('lille');
    this.underknapper.set(navn, b);
    i.append(b);
  }

  /** Vis det, der er valgt: knapperne, skufferne og billedet på gruppeknapperne. */
  vis(): void {
    const { vaerktoej, maling, pensel } = this.valg();
    if (vaerktoej && gruppeAf(vaerktoej) === 'byg') this.sidsteByg = vaerktoej as BygVaerktoej;
    const g = vaerktoej ? gruppeAf(vaerktoej) : null;
    for (const [navn, b] of this.grupper) b.classList.toggle('on', navn === g);
    this.grupper.get('byg')!.querySelector('img')!.src = ikonSti(IKON_BYG[this.sidsteByg]);
    this.grupper.get('landskab')!.querySelector('img')!.src = ikonSti(IKON_MALING[maling]);
    this.bygSkuffe.hidden = g !== 'byg';
    this.landSkuffe.hidden = g !== 'landskab';
    for (const [navn, b] of this.underknapper) {
      const on = navn === vaerktoej || navn === maling || navn === `pensel-${pensel}`;
      b.classList.toggle('on', on);
    }
  }
}
