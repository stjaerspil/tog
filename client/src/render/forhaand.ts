/**
 * Et lille billede af hele kortet, set skråt ovenfra som i spillet: terrænet, sporene, vejene, byerne og dyrene.
 * Bruges i mappen med mine kort og som forhåndsbillede, når et kort sendes til Borgmesteren (PNG, langt under 200 KB).
 * Tegnes ud fra kortets gemte dele (core/kortmappe.ts), så et kort kan tegnes, uden at det spilles på.
 */
import { Kort, lavTogkort } from '../core/kort';
import { kopierLandskab, laesLandskab } from '../core/landskab';
import type { KortDele } from '../core/kortmappe';
import type { By } from '../core/byer';
import { BY_STR } from '../core/byer';
import { FARVE } from './tegninger';

const BREDDE = 480;
const BY_FARVE: Record<By['farve'], string> = { roed: '#e8483d', blaa: '#2f6fd6', gul: '#ffd23f' };

/** Ternene i en gemt del (spor og vej er { tern: [[k, r, sider], ...] }). */
function tern(dele: KortDele, navn: string): [number, number][] {
  const v = dele[navn] as { tern?: unknown } | undefined;
  if (!v || !Array.isArray(v.tern)) return [];
  return v.tern.filter((t): t is [number, number] => Array.isArray(t) && Number.isFinite(t[0]) && Number.isFinite(t[1]));
}

/** Dyr og både som [art, x, y]. */
function dyr(dele: KortDele): [number, number][] {
  const v = dele.liv as { liv?: unknown } | undefined;
  if (!v || !Array.isArray(v.liv)) return [];
  return v.liv.filter((d): d is [string, number, number] => Array.isArray(d) && Number.isFinite(d[1]) && Number.isFinite(d[2])).map((d) => [d[1], d[2]]);
}

/** Tegn kortet. Giver en data-URL (PNG). */
export function tegnForhaand(spilKort: Kort, dele: KortDele, byer: readonly By[]): string {
  const n = spilKort.stoerrelse;
  // Terrænet er kortets eget: det oprindelige kort med det malede landskab (core/landskab.ts) oven på.
  const kort = new Kort(n);
  kopierLandskab(kort, lavTogkort(n));
  laesLandskab(kort, dele.landskab);
  const w = BREDDE / n;
  const h = w / 2;
  const c = document.createElement('canvas');
  c.width = BREDDE;
  c.height = Math.ceil(n * h) + 2;
  const g = c.getContext('2d');
  if (!g) return '';
  const midt = (k: number, r: number) => ({ x: BREDDE / 2 + (k - r) * (w / 2), y: 1 + (k + r + 1) * (h / 2) });
  const ruder = (k: number, r: number, s: number, farve: string) => {
    const { x, y } = midt(k, r);
    g.beginPath();
    g.moveTo(x, y - (h / 2) * s);
    g.lineTo(x + (w / 2) * s, y);
    g.lineTo(x, y + (h / 2) * s);
    g.lineTo(x - (w / 2) * s, y);
    g.closePath();
    g.fillStyle = farve;
    g.fill();
  };
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) ruder(k, r, 1.04, FARVE[kort.hent(k, r)][(k + r) % 2]);
  for (const [k, r] of tern(dele, 'vej')) ruder(k, r, 1.1, '#8d8a86');
  for (const [k, r] of tern(dele, 'spor')) ruder(k, r, 1.2, '#5a3218');
  for (const b of byer) for (let dr = 0; dr < BY_STR; dr++) for (let dk = 0; dk < BY_STR; dk++) ruder(b.k + dk, b.r + dr, 0.95, BY_FARVE[b.farve]);
  for (const [x, y] of dyr(dele)) {
    const p = midt(x, y);
    g.beginPath();
    g.arc(p.x, p.y, Math.max(2, w / 3), 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
  }
  return c.toDataURL('image/png');
}
