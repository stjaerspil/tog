/**
 * Landskabet tegnet igen (Martins ønske 4/12): bjerge, der ligner bjerge, en fyldigere skov og en sø med dybt vand,
 * siv og åkander.
 *
 * - Bjergene har tre højder: lave klippebakker i kanten af en bjerggruppe, højere fjelde et tern inde og store
 *   snetoppe i midten af en stor gruppe (core/landskab.ts, `bjergHoejde`). Lyset kommer øverst fra højre som i resten
 *   af spillet, så højre side er lys og venstre side i skygge.
 * - Søen er mørkere ude på det dybe vand, og ved bredden står der siv og flyder åkander.
 *
 * Tegningerne lægges på landskabets billedark (tegninger.ts) og bruges af KortScene.
 */
import { TILE_H, TILE_W } from './iso';

type Tegn = (c: CanvasRenderingContext2D) => void;
type P = [number, number];

const INK = '#2b2420';
const HW = TILE_W / 2;
const HH = TILE_H / 2;

function form(c: CanvasRenderingContext2D, pkt: P[], fyld: string, streg?: string, bredde = 2.2): void {
  c.beginPath();
  c.moveTo(pkt[0][0], pkt[0][1]);
  for (const [x, y] of pkt.slice(1)) c.lineTo(x, y);
  c.closePath();
  c.fillStyle = fyld;
  c.fill();
  if (streg) {
    c.strokeStyle = streg;
    c.lineWidth = bredde;
    c.lineJoin = 'round';
    c.stroke();
  }
}

function linje(c: CanvasRenderingContext2D, pkt: P[], farve: string, bredde: number): void {
  c.beginPath();
  c.moveTo(pkt[0][0], pkt[0][1]);
  for (const [x, y] of pkt.slice(1)) c.lineTo(x, y);
  c.strokeStyle = farve;
  c.lineWidth = bredde;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke();
}


/** Hvert bjergs mål: halv bredde, højde og hvor langt foden går frem mod os. */
export const FJELD = {
  1: { w: 31, h: 36, d: 12 },
  2: { w: 37, h: 60, d: 14 },
  3: { w: 42, h: 92, d: 16 },
} as const;
export type FjeldHoejde = keyof typeof FJELD;
/** Antal udgaver af hvert bjerg, så en bjerggruppe ikke ser ens ud. */
export const FJELD_UDGAVER = 3;

/** Farverne på klippen: lys side (mod lyset), skyggeside, mørke revner, og sne. */
const KLIPPE = { lys: '#c9c2b4', skygge: '#8f877b', bund: '#7d766b', revne: '#6c665c', sne: '#ffffff', sneSkygge: '#d9e6f0' };

/**
 * Et bjerg set skråt oppefra: en takket top med en kam ned mod os, der deler den lyse højre side fra skyggesiden til
 * venstre. Højden `h` bestemmer størrelsen og sneen, `v` udgaven (toppen lidt til siden, andre tagger).
 */
export function tegnFjeld(h: FjeldHoejde, v: number): Tegn {
  const { w, h: H, d } = FJELD[h];
  const dx = [-5, 5, 0][v % 3];
  // Skråningerne: punkter fra foden op til toppen (andel ud mod siden, andel op), lidt takket.
  const tagger = [
    [[0.78, 0.22], [0.62, 0.38], [0.5, 0.36], [0.3, 0.66], [0.18, 0.72]],
    [[0.8, 0.18], [0.6, 0.46], [0.46, 0.5], [0.34, 0.58], [0.14, 0.82]],
    [[0.74, 0.26], [0.56, 0.42], [0.42, 0.62], [0.3, 0.6], [0.16, 0.8]],
  ];
  const vt = tagger[v % 3];
  const ht = tagger[(v + 1) % 3];
  return (c) => {
    // Skyggen på jorden.
    c.fillStyle = 'rgba(0,0,0,0.2)';
    c.beginPath();
    c.ellipse(2, d * 0.35, w * 0.95, d * 0.85, 0, 0, Math.PI * 2);
    c.fill();

    const T: P = [dx, -H];
    const venstre: P[] = [[-w, 0], ...vt.map(([x, y]) => [dx - (w + dx) * x, -H * y] as P), T];
    const hoejre: P[] = [T, ...[...ht].reverse().map(([x, y]) => [dx + (w - dx) * x, -H * y] as P), [w, 0]];
    // Foden foran er rund, og kammen går fra toppen ned mod os i et let slæb.
    const fod: P[] = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [w - 2 * w * t, Math.sin(Math.PI * t) * d] as P;
    });
    const F: P = [dx * 0.3 - 2, d];
    const kam: P[] = [T, [dx + 3, -H * 0.62], [dx - 2, -H * 0.38], [dx * 0.6 + 2, -H * 0.16], F];
    const omrids: P[] = [...venstre, ...hoejre.slice(1), ...fod.slice(1, -1)];

    c.save();
    c.beginPath();
    c.moveTo(omrids[0][0], omrids[0][1]);
    for (const [x, y] of omrids.slice(1)) c.lineTo(x, y);
    c.closePath();
    c.clip();
    // Skyggesiden til venstre for kammen, den lyse side til højre.
    form(c, [[-w - 4, d + 4], [-w - 4, -H - 4], ...kam.map(([x, y]) => [x, y] as P), [F[0], d + 4]], KLIPPE.skygge);
    form(c, [[w + 4, d + 4], [w + 4, -H - 4], ...kam.map(([x, y]) => [x, y] as P), [F[0], d + 4]], KLIPPE.lys);
    // Lyse flader og revner i klippen.
    for (const [x0, y0, x1, y1] of [[0.45, 0.55, 0.25, 0.4], [0.7, 0.25, 0.5, 0.12]]) {
      form(c, [[dx + w * x0, -H * y0], [dx + w * x1, -H * y1], [dx + w * (x1 + 0.12), -H * (y1 - 0.06)]], '#ddd7cb');
      linje(c, [[-w * x0 + dx, -H * y0], [-w * x1 + dx, -H * y1]], KLIPPE.revne, 1.5);
    }
    // Sne på toppen (ikke på de lave bakker), med en takket kant.
    if (h >= 2) {
      const s = h === 3 ? 0.45 : 0.24;
      const y = -H * (1 - s);
      const kant: P[] = Array.from({ length: 9 }, (_, i) => [-w + (2 * w * i) / 8, y + (i % 2 === 0 ? 5 : -3) * (h === 3 ? 1.4 : 1)] as P);
      const kamX = dx + (h === 3 ? 0 : 2);
      form(c, [[-w, -H - 4], [kamX, -H - 4], [kamX, y + 6], ...kant.filter(([x]) => x < kamX).reverse()], KLIPPE.sneSkygge);
      form(c, [[kamX, -H - 4], [w, -H - 4], ...kant.filter(([x]) => x >= kamX).reverse(), [kamX, y + 6]], KLIPPE.sne);
    }
    // Foden mørkere, hvor bjerget møder jorden.
    form(c, [[-w - 4, d + 4], [-w - 4, -H * 0.1], [w + 4, -H * 0.1], [w + 4, d + 4]], 'rgba(60,52,44,0.16)');
    c.restore();
    // Kammen og omridset.
    linje(c, kam.slice(0, 4), 'rgba(43,36,32,0.5)', 1.5);
    form(c, omrids, 'rgba(0,0,0,0)', INK, 2.2);
  };
}

/** Jorden under et bjerg: græsklædt klippe i kanten, grå sten længere inde. */
export function tegnKlippeJord(h: FjeldHoejde, v: 0 | 1): Tegn {
  const farve = [['#a8b58c', '#a1ad86'], ['#b3ad9f', '#aaa496'], ['#bdb7ab', '#b5afa3']][h - 1][v];
  return (c) => {
    form(c, [[0, -HH - 1], [HW + 2, 0], [0, HH + 1], [-HW - 2, 0]], farve);
    linje(c, [[-HW, 0], [0, -HH], [HW, 0]], 'rgba(255,255,255,0.13)', 1.2);
  };
}

/** Dybt vand midt i en sø: en mørkere blå. */
export function tegnDybtVand(v: 0 | 1): Tegn {
  const farve = ['#3a9fd6', '#3594cb'][v];
  return (c) => {
    form(c, [[0, -HH - 1], [HW + 2, 0], [0, HH + 1], [-HW - 2, 0]], farve);
    linje(c, [[-HW, 0], [0, -HH], [HW, 0]], 'rgba(255,255,255,0.1)', 1.2);
  };
}

/** En tot siv ved bredden: grønne strå med brune dunhammere. */
export const tegnSiv: Tegn = (c) => {
  const straa: [number, number, number][] = [[-8, -20, -3], [-3, -27, -1], [2, -23, 2], [7, -18, 4], [-5, -15, -5], [5, -26, 1]];
  c.fillStyle = 'rgba(0,0,0,0.15)';
  c.beginPath();
  c.ellipse(0, 1, 11, 4, 0, 0, Math.PI * 2);
  c.fill();
  for (const [x, h, b] of straa) {
    linje(c, [[x * 0.6, 1], [x + b, h]], INK, 3.6);
    linje(c, [[x * 0.6, 1], [x + b, h]], '#4f9a3a', 2);
  }
  for (const [x, h, b] of straa.filter((_, i) => i % 2 === 1)) {
    c.save();
    c.translate(x + b * 0.85, h + 6);
    c.beginPath();
    c.ellipse(0, 0, 2.2, 4.6, b * 0.06, 0, Math.PI * 2);
    c.fillStyle = '#7a4a24';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.stroke();
    c.restore();
  }
};

/** Åkander: runde grønne blade med et hak og en lyserød blomst. */
export const tegnAakande: Tegn = (c) => {
  const blad = (x: number, y: number, r: number, hak: number) => {
    c.beginPath();
    c.moveTo(x, y);
    c.ellipse(x, y, r, r * 0.55, 0, hak + 0.35, hak + Math.PI * 2 - 0.35);
    c.closePath();
    c.fillStyle = '#5cb848';
    c.fill();
    c.strokeStyle = '#2f7f2a';
    c.lineWidth = 1.3;
    c.stroke();
  };
  blad(-7, 1, 6.5, 0.4);
  blad(6, -2, 5, 2.4);
  blad(3, 5, 4.2, 4);
  c.fillStyle = '#ffffff';
  for (const [x, y] of [[-1.8, 0], [1.8, 0], [0, -1.5], [0, 1.3]]) {
    c.beginPath();
    c.ellipse(-7 + x, -1 + y, 2.2, 1.5, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#ff8fb8';
  c.beginPath();
  c.arc(-7, -1.5, 1.8, 0, Math.PI * 2);
  c.fill();
};
