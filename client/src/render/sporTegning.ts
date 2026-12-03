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

const BRO = '#b07a45';
const BRO_KANT = '#7d5230';
const STEN = '#a7a093';
const STEN_LYS = '#c4beb2';
const HUL = '#2b2420';

type Side = 0 | 1 | 2 | 3;
const sider = (maske: number): Side[] => SIDER.filter((x) => maske & (1 << x)) as Side[];
const modsat = (s: Side): Side => ((s + 2) % 4) as Side;

/** Midterlinjen gennem ternet fra ind til ud (en ende: fra siden ind til midten), i ternenes tal med midten i (0, 0). */
function midte(ind: Side, ud: Side | null): { x: number; y: number; rx: number; ry: number }[] {
  // Et lille spor med ternet (1, 1) i midten, så stykket regnes, som toget kører det.
  const s = new Spor(3);
  s.forbind(1, 1, ind);
  if (ud !== null) s.forbind(1, 1, ud);
  const u = ud ?? modsat(ind);
  const n = ud !== null && ud !== modsat(ind) ? 10 : 1;
  return Array.from({ length: n + 1 }, (_, i) => punkt(s, { k: 1, r: 1, ind, ud: u, t: i / n })).map((p) => ({ ...p, x: p.x - 1, y: p.y - 1 }));
}

/** Punkterne `d` til siden af midterlinjen. */
const ved = (m: ReturnType<typeof midte>, d: number) => m.map((p) => iso(p.x - p.ry * d, p.y + p.rx * d));

/** Ét stykke spor: træet og rillerne for hver vej (så to veje i samme tern deler træ, og rillerne ligger øverst). */
function skinner(c: CanvasRenderingContext2D, veje: ReturnType<typeof midte>[]): void {
  for (const m of veje) flade(c, [...ved(m, BREDDE), ...ved(m, -BREDDE).reverse()], TRAE);
  for (const m of veje) {
    streg(c, ved(m, RILLER), RILLE, 2.2);
    streg(c, ved(m, -RILLER), RILLE, 2.2);
  }
}

/** Alle almindelige stykker: forbindelserne som bits (1 nord, 2 øst, 4 syd, 8 vest), en, to eller fire forbindelser. */
export const SPOR_STYKKER: number[] = Array.from({ length: 16 }, (_, m) => m).filter((m) => [1, 2, 4].includes(sider(m).length));

/** Broerne: et stykke med en eller to forbindelser over vand. */
export const BRO_STYKKER: number[] = SPOR_STYKKER.filter((m) => sider(m).length <= 2);

/** Sporskifterne: hver af de fire former med tre forbindelser og hver af de to sider, stammen kan ligge i. */
export const SKIFTE_STYKKER: { maske: number; stamme: Side }[] = Array.from({ length: 16 }, (_, m) => m)
  .filter((m) => sider(m).length === 3)
  .flatMap((m) => {
    const gren = modsat(SIDER.find((x) => !(m & (1 << x))) as Side);
    return sider(m)
      .filter((x) => x % 2 !== gren % 2)
      .map((stamme) => ({ maske: m, stamme }));
  });

/** Tegn stykket med forbindelserne `maske` (en, to eller fire) med ternets midte i (0, 0). */
export function tegnSpor(maske: number): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    const ss = sider(maske);
    if (ss.length === 4) {
      // En krydsning: to lige stykker over hinanden.
      skinner(c, [midte(0, 2), midte(1, 3)]);
      return;
    }
    const m = midte(ss[0], ss[1] ?? null);
    skinner(c, [m]);
    if (ss.length === 1) {
      // Stopklodsen midt i ternet, på tværs af sporet: en lille rød kasse.
      const e = m[m.length - 1];
      const b = BREDDE * 1.1;
      const t = 0.09;
      const kasse = [
        [-e.ry * b - e.rx * t, e.rx * b - e.ry * t],
        [-e.ry * b + e.rx * t, e.rx * b + e.ry * t],
        [e.ry * b + e.rx * t, -e.rx * b + e.ry * t],
        [e.ry * b - e.rx * t, -e.rx * b - e.ry * t],
      ].map(([x, y]) => [x + e.x, y + e.y]);
      flade(c, kasse.map(([x, y]) => iso(x, y)), STOP_SIDE);
      flade(c, kasse.map(([x, y]) => iso(x, y, 7)), STOP);
    }
  };
}

/** Et sporskifte: det lige stykke fra stammen og svinget fra stammen ud ad grenen. */
export function tegnSkifte(maske: number, stamme: Side): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    const gren = modsat(SIDER.find((x) => !(maske & (1 << x))) as Side);
    skinner(c, [midte(stamme, modsat(stamme)), midte(stamme, gren)]);
  };
}

/** En bro: et bredt brodæk af planker med en skygge på vandet, og sporet ovenpå. */
export function tegnBro(maske: number): (c: CanvasRenderingContext2D) => void {
  const spor = tegnSpor(maske);
  return (c) => {
    const ss = sider(maske);
    const m = midte(ss[0], ss[1] ?? null);
    // Et brodæk, der går helt ud til ternets kant, også ved en ende.
    const dæk = ss.length === 1 ? midte(ss[0], modsat(ss[0])) : m;
    const D = 0.4;
    const ned = (pkt: P[], dy: number) => pkt.map((p) => ({ x: p.x, y: p.y + dy }));
    const omrids = [...ved(dæk, D), ...ved(dæk, -D).reverse()];
    sti(c, ned(omrids, 6), true);
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.fill();
    // Dækkets side og top.
    flade(c, ned(omrids, 3), BRO_KANT);
    flade(c, omrids, BRO);
    // Planker på tværs.
    const n = dæk.length - 1;
    const stk = n === 1 ? 5 : 4;
    for (let i = 0; i <= stk; i++) {
      const t = i / stk;
      const j = Math.min(n - 1, Math.floor(t * n));
      const f = t * n - j;
      const a = dæk[j];
      const b = dæk[j + 1];
      const p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, rx: a.rx + (b.rx - a.rx) * f, ry: a.ry + (b.ry - a.ry) * f };
      streg(c, [iso(p.x - p.ry * D, p.y + p.rx * D), iso(p.x + p.ry * D, p.y - p.rx * D)], BRO_KANT, 1.4);
    }
    spor(c);
  };
}

/**
 * En tunnelåbning ved ternets side `side`: en stenbue, der står op ad kanten mellem bjerget og ternet udenfor, med et
 * mørkt hul, toget kører ind i.
 */
export function tegnTunnel(side: Side): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    const SX = [0, 0.5, 0, -0.5][side];
    const SY = [-0.5, 0, 0.5, 0][side];
    // Langs kanten.
    const ex = side % 2 === 0 ? 1 : 0;
    const ey = side % 2 === 0 ? 0 : 1;
    const bue = (w: number, h0: number, h1: number): P[] => {
      const ud: P[] = [iso(SX - ex * w, SY - ey * w, 0)];
      for (let i = 0; i <= 12; i++) {
        const u = -1 + (2 * i) / 12;
        ud.push(iso(SX + ex * w * u, SY + ey * w * u, h0 + (h1 - h0) * Math.sqrt(Math.max(0, 1 - u * u))));
      }
      ud.push(iso(SX + ex * w, SY + ey * w, 0));
      return ud;
    };
    flade(c, bue(0.46, 22, 36), STEN, 2.4);
    streg(c, bue(0.38, 20, 31).slice(1, -1), STEN_LYS, 2);
    flade(c, bue(0.3, 13, 24), HUL, 2);
  };
}

/** Siderne nord og vest vender væk fra kameraet: en tunnelåbning dér ses bagfra, bag bjerget. */
export const bagside = (side: Side): boolean => side === 0 || side === 3;
