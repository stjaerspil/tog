/**
 * Stempler: tegninger, som før blev tegnet med Phasers Graphics hvert eneste billede (togenes vogne, bilerne og røgen),
 * tegnes nu én gang på et lille lærred og lægges på grafikkortet som et billede, der genbruges.
 *
 * Hvorfor: Graphics deler alle fladerne op i trekanter igen hvert billede. Med mange lange tog og biler tog det det
 * meste af tiden pr. billede på en iPad, og så hakkede både spillet, lyden og musikken.
 *
 * - En vogn i en bestemt retning er ét stempel. Retningen rundes til RETNINGER trin, så der ikke laves et nyt for hver
 *   lille drejning gennem et sving.
 * - Pensel efterligner den del af Graphics, tegnekoden bruger, så den samme kode kan tegne begge steder.
 * - Lærredet frigives, når billedet er på grafikkortet (en iPad har et loft over, hvor meget lærred en side må have).
 * - Der er højst MAKS stempler. Bliver der flere, slettes dem, der længst ikke har været brugt.
 */
import Phaser from 'phaser';
import { frigivLaerred, SKALA } from './tegninger';

/** Antal retninger, en vogn eller bil kan vende (hver 7,5 grad). */
export const RETNINGER = 48;
/** Stemplets opløsning: punkter pr. punkt i designet (kortet er tegnet i SKALA, men vognene ses sjældent så tæt). */
export const OPLOESNING = 3;
/** Så mange stempler må der højst være på grafikkortet. */
export const MAKS = 500;

/** Det, tegnekoden bruger af Phasers Graphics. Både Graphics og Pensel kan det. */
export interface Tegneflade {
  fillStyle(farve: number, alfa?: number): unknown;
  lineStyle(bredde: number, farve: number, alfa?: number): unknown;
  beginPath(): unknown;
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  closePath(): unknown;
  fillPath(): unknown;
  strokePath(): unknown;
  fillCircle(x: number, y: number, r: number): unknown;
  strokeCircle(x: number, y: number, r: number): unknown;
  fillEllipse(x: number, y: number, b: number, h: number): unknown;
  strokeEllipse(x: number, y: number, b: number, h: number): unknown;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
  fillRoundedRect(x: number, y: number, b: number, h: number, r: number): unknown;
}

/** En retning (rx, ry) rundet til nærmeste af RETNINGER trin: trinnets nummer og den rundede retning. */
export function rundRetning(rx: number, ry: number): { trin: number; rx: number; ry: number } {
  const v = Math.atan2(ry, rx);
  const trin = (((Math.round((v / (2 * Math.PI)) * RETNINGER) % RETNINGER) + RETNINGER) % RETNINGER);
  const a = (trin / RETNINGER) * 2 * Math.PI;
  const l = Math.hypot(rx, ry) || 1;
  return { trin, rx: Math.cos(a) * l, ry: Math.sin(a) * l };
}

const farve = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

type Op = (c: CanvasRenderingContext2D) => void;

/** Tegner som Graphics, men husker det, så det kan males på et lærred bagefter. Holder styr på, hvor stort det er. */
export class Pensel implements Tegneflade {
  /** Alt tegnes flyttet (dx, dy), så en tegning, der regner på kortet, kan få sit eget (0, 0) et andet sted. */
  constructor(
    private readonly dx = 0,
    private readonly dy = 0,
  ) {}

  private readonly ops: Op[] = [];
  private sti: [number, number][] = [];
  private bredde = 1;
  x0 = Infinity;
  y0 = Infinity;
  x1 = -Infinity;
  y1 = -Infinity;

  private udvid(x: number, y: number, r: number): void {
    this.x0 = Math.min(this.x0, x - r);
    this.y0 = Math.min(this.y0, y - r);
    this.x1 = Math.max(this.x1, x + r);
    this.y1 = Math.max(this.y1, y + r);
  }

  get tom(): boolean {
    return this.x0 > this.x1;
  }

  fillStyle(c: number, a = 1): this {
    const s = farve(c, a);
    this.ops.push((g) => (g.fillStyle = s));
    return this;
  }

  lineStyle(b: number, c: number, a = 1): this {
    const s = farve(c, a);
    this.bredde = b;
    this.ops.push((g) => {
      g.lineWidth = b;
      g.strokeStyle = s;
    });
    return this;
  }

  beginPath(): this {
    this.sti = [];
    this.ops.push((g) => g.beginPath());
    return this;
  }

  moveTo(x: number, y: number): this {
    x += this.dx;
    y += this.dy;
    this.sti.push([x, y]);
    this.ops.push((g) => g.moveTo(x, y));
    return this;
  }

  lineTo(x: number, y: number): this {
    x += this.dx;
    y += this.dy;
    this.sti.push([x, y]);
    this.ops.push((g) => g.lineTo(x, y));
    return this;
  }

  closePath(): this {
    this.ops.push((g) => g.closePath());
    return this;
  }

  fillPath(): this {
    for (const [x, y] of this.sti) this.udvid(x, y, 0.5);
    this.ops.push((g) => g.fill());
    return this;
  }

  strokePath(): this {
    const r = this.bredde / 2 + 0.5;
    for (const [x, y] of this.sti) this.udvid(x, y, r);
    this.ops.push((g) => g.stroke());
    return this;
  }

  fillCircle(x: number, y: number, r: number): this {
    return this.fillEllipse(x, y, r * 2, r * 2);
  }

  strokeCircle(x: number, y: number, r: number): this {
    return this.strokeEllipse(x, y, r * 2, r * 2);
  }

  fillEllipse(x: number, y: number, b: number, h: number): this {
    x += this.dx;
    y += this.dy;
    this.udvid(x, y, Math.max(b, h) / 2 + 0.5);
    this.ops.push((g) => {
      g.beginPath();
      g.ellipse(x, y, b / 2, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    });
    return this;
  }

  strokeEllipse(x: number, y: number, b: number, h: number): this {
    x += this.dx;
    y += this.dy;
    this.udvid(x, y, Math.max(b, h) / 2 + this.bredde / 2 + 0.5);
    this.ops.push((g) => {
      g.beginPath();
      g.ellipse(x, y, b / 2, h / 2, 0, 0, Math.PI * 2);
      g.stroke();
    });
    return this;
  }

  lineBetween(x1: number, y1: number, x2: number, y2: number): this {
    x1 += this.dx;
    y1 += this.dy;
    x2 += this.dx;
    y2 += this.dy;
    const r = this.bredde / 2 + 0.5;
    this.udvid(x1, y1, r);
    this.udvid(x2, y2, r);
    this.ops.push((g) => {
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    });
    return this;
  }

  fillRoundedRect(x: number, y: number, b: number, h: number, r: number): this {
    x += this.dx;
    y += this.dy;
    this.udvid(x, y, 0.5);
    this.udvid(x + b, y + h, 0.5);
    const rr = Math.min(r, b / 2, h / 2);
    this.ops.push((g) => {
      g.beginPath();
      g.moveTo(x + rr, y);
      g.arcTo(x + b, y, x + b, y + h, rr);
      g.arcTo(x + b, y + h, x, y + h, rr);
      g.arcTo(x, y + h, x, y, rr);
      g.arcTo(x, y, x + b, y, rr);
      g.closePath();
      g.fill();
    });
    return this;
  }

  /** Mal det hele på lærredet (som allerede er flyttet og skaleret). */
  mal(g: CanvasRenderingContext2D): void {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const op of this.ops) op(g);
  }
}

/** Et færdigt stempel: billedets navn og hvor tegningens (0, 0) ligger i billedet (0-1). */
export interface Stempel {
  noegle: string;
  tekstur: Phaser.Textures.Texture;
  ox: number;
  oy: number;
}

/** Stemplerne for ét lag (fx togene). Hvert lag har sit eget forstavelse på billedernes navne. */
export class Stempler {
  /** Kendte stempler, de sidst brugte til sidst. */
  private readonly kendte = new Map<string, Stempel>();
  /** Til tests og målinger: hvor mange stempler, der er tegnet i alt. */
  tegnet = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly forstavelse: string,
    private readonly maks = MAKS,
  ) {}

  get antal(): number {
    return this.kendte.size;
  }

  /**
   * Stemplet med navnet `navn`. Første gang tegnes det med `tegn`, omkring (0, 0) i designets pixel. Tegner `tegn` et
   * andet sted på kortet, flytter (dx, dy) tegningen hen til (0, 0).
   */
  hent(navn: string, tegn: (p: Pensel) => void, dx = 0, dy = 0): Stempel {
    const kendt = this.kendte.get(navn);
    if (kendt) {
      // Sidst brugt: flyttes bagerst.
      this.kendte.delete(navn);
      this.kendte.set(navn, kendt);
      return kendt;
    }
    const p = new Pensel(dx, dy);
    tegn(p);
    if (p.tom) p.fillCircle(0, 0, 0.5);
    const S = OPLOESNING;
    const kant = 1;
    const b = Math.max(1, Math.ceil((p.x1 - p.x0) * S) + kant * 2);
    const h = Math.max(1, Math.ceil((p.y1 - p.y0) * S) + kant * 2);
    const c = document.createElement('canvas');
    c.width = b;
    c.height = h;
    const g = c.getContext('2d')!;
    const ix = -p.x0 * S + kant;
    const iy = -p.y0 * S + kant;
    g.setTransform(S, 0, 0, S, ix, iy);
    p.mal(g);
    const noegle = `${this.forstavelse}:${navn}`;
    if (this.scene.textures.exists(noegle)) this.scene.textures.remove(noegle);
    const tekstur = this.scene.textures.create(noegle, c as unknown as HTMLImageElement, b, h)!;
    tekstur.add('__BASE', 0, 0, 0, b, h);
    if (this.scene.game.renderer.type === Phaser.WEBGL) frigivLaerred(c);
    const st: Stempel = { noegle, tekstur, ox: ix / b, oy: iy / h };
    this.kendte.set(navn, st);
    this.tegnet++;
    this.ryd();
    return st;
  }

  /** For mange stempler: slet dem, der længst ikke har været brugt. Billeder, der viser dem, får dem igen næste gang. */
  private ryd(): void {
    while (this.kendte.size > this.maks) {
      const [navn, st] = this.kendte.entries().next().value as [string, Stempel];
      this.kendte.delete(navn);
      if (this.scene.textures.exists(st.noegle)) this.scene.textures.remove(st.noegle);
    }
  }

  fjern(): void {
    for (const st of this.kendte.values()) if (this.scene.textures.exists(st.noegle)) this.scene.textures.remove(st.noegle);
    this.kendte.clear();
  }
}

/**
 * En samling billeder, der genbruges hvert billede: `vis` sætter det næste billede til et stempel et sted på kortet,
 * og `slut` skjuler resten. Stedet er i designets pixel.
 */
export class Billedpulje {
  private readonly billeder: Phaser.GameObjects.Image[] = [];
  private n = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  vis(st: Stempel, x: number, y: number, dybde: number, alfa = 1, skala = 1): Phaser.GameObjects.Image {
    let b = this.billeder[this.n];
    if (!b) {
      b = this.scene.add.image(0, 0, st.noegle);
      this.billeder.push(b);
    }
    this.n++;
    // Samme navn kan være tegnet igen (efter oprydning), så der sammenlignes på selve billedet.
    if (b.texture !== st.tekstur) b.setTexture(st.noegle);
    return b
      .setOrigin(st.ox, st.oy)
      .setPosition(x * SKALA, y * SKALA)
      .setScale((SKALA / OPLOESNING) * skala)
      .setDepth(dybde)
      .setAlpha(alfa)
      .setVisible(true);
  }

  /** Begynd forfra (hvert billede). */
  start(): void {
    this.n = 0;
  }

  /** Skjul de billeder, der ikke blev brugt i dette billede. */
  slut(): void {
    for (let i = this.n; i < this.billeder.length; i++) this.billeder[i].setVisible(false);
  }

  /** Hvor mange billeder, der vises (til tests). */
  get synlige(): number {
    return this.n;
  }

  fjern(): void {
    for (const b of this.billeder) b.destroy();
    this.billeder.length = 0;
    this.n = 0;
  }
}
