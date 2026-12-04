/**
 * Togkataloget: et panel over værktøjerne, der ses, når tog-knappen er valgt.
 *
 * - Øverst et billede af hvert tog i kataloget (core/togtyper.ts). Et tryk vælger toget.
 * - Nederst minus, det valgte tog med sine vogne og antallet som tal, og plus. Minus og plus fjerner og tilføjer vogne.
 * - Et tryk på sporet sætter det valgte tog dér (ui/spil.ts).
 *
 * Billederne tegnes på et lærred med de samme flader som togene på kortet (render/togTegning.ts). Ingen tekst.
 * Valget gemmes pr. profil.
 */
import { load, save, storageKey, type KeyValueStore } from '../core/profil';
import { AFSTAND } from '../core/tog';
import { KATALOG, klemVogne, togInfo, type TogType } from '../core/togtyper';
import { INK, vognFlader, vognTegning, type Flade } from '../render/togTegning';
import { lydspiller } from './lydspiller';

export interface Valg {
  type: TogType;
  /** Vogne efter lokomotivet. */
  vogne: number;
}

/** Retningen, toget kører på billederne: mod højre og lidt nedad på skærmen, så man ser forenden og siden. */
const RX = 1 / Math.hypot(1, 0.45);
const RY = -0.45 / Math.hypot(1, 0.45);

/** Fladerne for et helt tog med `vogne` vogne, lokomotivet forrest. */
function togFlader(type: TogType, vogne: number): Flade[] {
  const ud: Flade[] = [];
  // Bageste vogn først, så lokomotivet ligger øverst.
  for (let i = vogne; i >= 0; i--) {
    const x = -i * AFSTAND * RX;
    const y = -i * AFSTAND * RY;
    ud.push(...vognFlader(x, y, RX, RY, vognTegning(type, i)));
  }
  return ud;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Mal toget på lærredet, så det fylder det (med lidt luft), og mal aldrig større end `maksSkala`. */
export function malTog(c: HTMLCanvasElement, type: TogType, vogne: number, maksSkala = 2.2): void {
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const b = c.clientWidth || c.width;
  const h = c.clientHeight || c.height;
  c.width = Math.round(b * dpr);
  c.height = Math.round(h * dpr);
  const flader = togFlader(type, vogne);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const f of flader)
    for (const p of f.pkt) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  const luft = 6;
  const s = Math.min(maksSkala, (b - 2 * luft) / (x1 - x0), (h - 2 * luft) / (y1 - y0));
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (b / 2 - ((x0 + x1) / 2) * s), dpr * (h / 2 - ((y0 + y1) / 2) * s));
  ctx.clearRect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const f of flader) {
    ctx.beginPath();
    f.pkt.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    if (f.linje) {
      ctx.lineWidth = f.linje;
      ctx.strokeStyle = hex(f.fyld);
      ctx.stroke();
      continue;
    }
    ctx.closePath();
    if ((f.alfa ?? 1) > 0) {
      ctx.globalAlpha = f.alfa ?? 1;
      ctx.fillStyle = hex(f.fyld);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (f.streg) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = hex(INK);
      ctx.stroke();
    }
  }
}

function knap(navn: string, klasse: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = klasse;
  b.dataset.knap = navn;
  // aria-label er til skærmlæsere og tests, ikke til børnene.
  b.setAttribute('aria-label', navn);
  return b;
}

export class Katalog {
  readonly rod: HTMLElement;
  valg: Valg;
  private readonly kort = new Map<TogType, HTMLButtonElement>();
  private readonly stort: HTMLCanvasElement;
  private readonly tal: HTMLElement;
  private readonly noegle: string;

  constructor(
    private readonly lager: KeyValueStore,
    spiller: string | null,
  ) {
    this.noegle = storageKey(spiller, 'togkatalog');
    const gemt = load<Partial<Valg> | null>(lager, this.noegle, null);
    const info = togInfo(String(gemt?.type ?? ''));
    this.valg = { type: info.type, vogne: typeof gemt?.vogne === 'number' ? klemVogne(gemt.vogne) : info.vogne };

    this.rod = document.createElement('div');
    this.rod.className = 'togkatalog';
    this.rod.hidden = true;
    // Tryk i panelet må ikke nå kortet.
    for (const h of ['pointerdown', 'pointerup', 'click'] as const) this.rod.addEventListener(h, (e) => e.stopPropagation());

    const typer = document.createElement('div');
    typer.className = 'togkatalog-typer';
    for (const t of KATALOG) {
      const b = knap(`tog-${t.type}`, 'togkatalog-tog');
      const c = document.createElement('canvas');
      b.append(c);
      b.addEventListener('click', () => this.vaelgType(t.type));
      this.kort.set(t.type, b);
      typer.append(b);
    }

    const antal = document.createElement('div');
    antal.className = 'togkatalog-antal';
    const minus = knap('faerre', 'knap lille');
    minus.append(this.ikon('minus'));
    minus.addEventListener('click', () => this.saetVogne(this.valg.vogne - 1));
    const plus = knap('flere', 'knap lille');
    plus.append(this.ikon('plus'));
    plus.addEventListener('click', () => this.saetVogne(this.valg.vogne + 1));
    const midt = document.createElement('div');
    midt.className = 'togkatalog-valgt';
    this.stort = document.createElement('canvas');
    this.tal = document.createElement('div');
    this.tal.className = 'togkatalog-tal';
    midt.append(this.stort, this.tal);
    antal.append(minus, midt, plus);

    this.rod.append(typer, antal);
  }

  private ikon(navn: string): HTMLImageElement {
    const i = document.createElement('img');
    i.src = `${import.meta.env.BASE_URL}ikoner/ico-${navn}.svg`;
    i.alt = '';
    i.draggable = false;
    return i;
  }

  /** Vis eller skjul panelet. Billederne tegnes, når panelet ses (før har det ingen størrelse). */
  vis(ja: boolean): void {
    if (this.rod.hidden === !ja) return;
    this.rod.hidden = !ja;
    if (ja) this.tegn(true);
  }

  get synlig(): boolean {
    return !this.rod.hidden;
  }

  vaelgType(type: TogType): void {
    const info = togInfo(type);
    if (this.valg.type !== info.type) this.valg = { type: info.type, vogne: this.valg.vogne };
    lydspiller.spil('tryk');
    this.gem();
    this.tegn(false);
  }

  saetVogne(n: number): void {
    const v = klemVogne(n);
    if (v === this.valg.vogne) return void lydspiller.spil('forkert');
    this.valg = { ...this.valg, vogne: v };
    lydspiller.spil('klik');
    this.gem();
    this.tegn(false);
  }

  private gem(): void {
    save(this.lager, this.noegle, this.valg);
  }

  private tegn(alle: boolean): void {
    for (const [type, b] of this.kort) {
      b.classList.toggle('on', type === this.valg.type);
      if (alle) malTog(b.querySelector('canvas')!, type, 2);
    }
    malTog(this.stort, this.valg.type, this.valg.vogne, 1.6);
    this.tal.textContent = String(this.valg.vogne);
  }

  fjern(): void {
    this.rod.remove();
  }
}
