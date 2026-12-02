/**
 * Tegningerne af sporet: træskinner som Brio (planens afsnit 11, punkt 5), et lyst træstykke pr. tern med to
 * riller, og en rød stopklods ved en ende. Der er ti stykker: seks med to forbindelser (to lige og fire sving) og
 * fire ender. De tegnes én gang på billedarket (tegninger.ts) og lægges på kortet som jorden, så de koster intet at vise.
 *
 * Formen regnes i ternenes tal langs midterlinjen (de samme stykker, toget kører på, core/tog.ts) og vises
 * isometrisk, så sving og lige stykker passer til kortet.
 */
import { Spor, SIDER } from '../core/spor';
import { punkt } from '../core/tog';
import { tileToScreen } from './iso';

const INK = '#2b2420';
const TRAE = '#f2c98a';
const RILLE = '#b98a4e';
const STOP = '#e8483d';
const STOP_SIDE = '#b5352c';
/** Sporets halve bredde og rillernes afstand fra midten, i tern. */
const BREDDE = 0.27;
const RILLER = 0.12;

type P = { x: number; y: number };

/** Et punkt i forhold til ternets midte (i tern) i designets pixel, løftet `h` op. */
const iso = (x: number, y: number, h = 0): P => {
  const p = tileToScreen(x, y);
  return { x: p.x, y: p.y - h };
};

function sti(c: CanvasRenderingContext2D, pkt: P[], luk: boolean): void {
  c.beginPath();
  c.moveTo(pkt[0].x, pkt[0].y);
  for (const p of pkt.slice(1)) c.lineTo(p.x, p.y);
  if (luk) c.closePath();
}

function flade(c: CanvasRenderingContext2D, pkt: P[], fyld: string, bredde = 2): void {
  sti(c, pkt, true);
  c.fillStyle = fyld;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = bredde;
  c.lineJoin = 'round';
  c.stroke();
}

function streg(c: CanvasRenderingContext2D, pkt: P[], farve: string, bredde: number): void {
  sti(c, pkt, false);
  c.strokeStyle = farve;
  c.lineWidth = bredde;
  c.lineCap = 'round';
  c.stroke();
}

/** Alle stykker: forbindelserne som bits (1 nord, 2 øst, 4 syd, 8 vest), med én eller to forbindelser. */
export const SPOR_STYKKER: number[] = Array.from({ length: 16 }, (_, m) => m).filter((m) => {
  const n = SIDER.filter((s) => m & (1 << s)).length;
  return n === 1 || n === 2;
});

/** Tegn stykket med forbindelserne `maske` med ternets midte i (0, 0). */
export function tegnSpor(maske: number): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    // Et lille spor med ternet (1, 1) i midten, så stykket regnes som toget kører det.
    const s = new Spor(3);
    const sider = SIDER.filter((x) => maske & (1 << x));
    for (const x of sider) s.forbind(1, 1, x);
    const ind = sider[0];
    const ud = sider[1] ?? (((ind + 2) % 4) as typeof ind);
    const sving = sider.length === 2 && ud !== (ind + 2) % 4;
    const n = sving ? 10 : 1;
    const m = Array.from({ length: n + 1 }, (_, i) => punkt(s, { k: 1, r: 1, ind, ud, t: i / n }));
    const side = (d: number) => m.map((p) => iso(p.x - 1 - p.ry * d, p.y - 1 + p.rx * d));
    flade(c, [...side(BREDDE), ...side(-BREDDE).reverse()], TRAE);
    streg(c, side(RILLER), RILLE, 2.2);
    streg(c, side(-RILLER), RILLE, 2.2);
    if (sider.length === 1) {
      // Stopklodsen midt i ternet, på tværs af sporet: en lille rød kasse.
      const e = m[m.length - 1];
      const b = BREDDE * 1.1;
      const t = 0.09;
      const kasse = [
        [-e.ry * b - e.rx * t, e.rx * b - e.ry * t],
        [-e.ry * b + e.rx * t, e.rx * b + e.ry * t],
        [e.ry * b + e.rx * t, -e.rx * b + e.ry * t],
        [e.ry * b - e.rx * t, -e.rx * b - e.ry * t],
      ].map(([x, y]) => [x + e.x - 1, y + e.y - 1]);
      flade(c, kasse.map(([x, y]) => iso(x, y)), STOP_SIDE);
      flade(c, kasse.map(([x, y]) => iso(x, y, 7)), STOP);
    }
  };
}
