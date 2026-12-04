/**
 * Tegningerne af vejene: grå asfalt med sort kant og hvide striber i midten, som legetøjsveje. Stykkerne går mellem
 * ternets otte sider som sporet (sporTegning.ts): ender med en rund vendeplads, lige stykker, sving, T-kryds og
 * firvejskryds. Hvor en vej krydser et spor, ligger skinnerne oven på asfalten (en jernbaneoverkørsel).
 * De tegnes én gang på et billedark for sig ("ark-vej", tegninger.ts) og lægges på kortet som jorden.
 */
import { gyldig, modsat, SIDER, skifteVeje, type Side } from '../core/spor';
import { iso, midte, RILLE, sti, streg, TRAE, ved } from './sporTegning';

const INK = '#2b2420';
const ASFALT = '#7a7f87';
const STRIBE = '#ffffff';
/** Vejens halve bredde i tern. */
export const VEJ_BREDDE = 0.36;

const sider = (maske: number): Side[] => SIDER.filter((x) => maske & (1 << x));
const MASKER = Array.from({ length: 256 }, (_, m) => m);

/** Kan vejene have et tern med forbindelserne `m`? Som sporet, men et kryds med tre veje har ingen stamme. */
function vejGyldig(m: number): boolean {
  const ss = sider(m);
  if (ss.length === 3) return ss.some((st) => skifteVeje(m, st));
  return ss.length > 0 && gyldig(m);
}

/** Alle vejstykker: forbindelserne som bits (bit s for siden s). */
export const VEJ_STYKKER: number[] = MASKER.filter(vejGyldig);

/** Overkørslerne: en lige vej med et lige spor på tværs. Forbindelserne er vejens. */
export const OVERKOERSEL_STYKKER: number[] = ([0, 1, 2, 3] as Side[]).map((s) => (1 << s) | (1 << modsat(s)));

/** Asfalten langs en vej gennem ternet (midterlinjen m). */
const omrids = (m: ReturnType<typeof midte>) => [...ved(m, VEJ_BREDDE), ...ved(m, -VEJ_BREDDE).reverse()];

/** En rund plads midt i ternet (vendepladsen ved en ende eller midten af et kryds), i designets pixel. */
function plads(c: CanvasRenderingContext2D, radius: number): void {
  const pkt = Array.from({ length: 32 }, (_, i) => {
    const v = (i / 32) * Math.PI * 2;
    return iso(Math.cos(v) * radius, Math.sin(v) * radius);
  });
  sti(c, pkt, true);
}

/** Tegn vejstykket med forbindelserne `maske` med ternets midte i (0, 0). */
export function tegnVej(maske: number): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    const ss = sider(maske);
    // To forbindelser er ét stykke vej (lige eller et sving). Ellers går en arm fra hver side ind til midten.
    const veje = ss.length === 2 ? [midte(ss[0], ss[1])] : ss.map((s) => midte(s, null));
    const rund = ss.length === 1 ? 0.44 : ss.length > 2 ? VEJ_BREDDE : 0;
    // Først kanterne (kun langs vejen, så stykkerne går i ét med naboen), så asfalten oven på, så kun den ydre halvdel
    // af kanten ses. Så bliver et kryds én flade uden streger indeni.
    for (const m of veje) {
      streg(c, ved(m, VEJ_BREDDE), INK, 4);
      streg(c, ved(m, -VEJ_BREDDE), INK, 4);
    }
    if (rund) {
      plads(c, rund);
      c.strokeStyle = INK;
      c.lineWidth = 4;
      c.stroke();
    }
    c.fillStyle = ASFALT;
    for (const m of veje) {
      sti(c, omrids(m), true);
      c.fill();
    }
    if (rund) {
      plads(c, rund);
      c.fill();
    }
    if (ss.length === 2) {
      // Hvide striber i midten: to pr. tern, så de går i takt med naboens.
      const pkt = ved(veje[0], 0);
      let l = 0;
      for (let i = 1; i < pkt.length; i++) l += Math.hypot(pkt[i].x - pkt[i - 1].x, pkt[i].y - pkt[i - 1].y);
      const d = l / 4;
      c.save();
      c.setLineDash([d, d]);
      c.lineDashOffset = d / 2;
      streg(c, pkt, STRIBE, 2.2);
      c.restore();
    }
  };
}

/** En jernbaneoverkørsel: en lige vej, og skinnerne på tværs oven på asfalten. */
export function tegnOverkoersel(maske: number): (c: CanvasRenderingContext2D) => void {
  const vej = tegnVej(maske);
  return (c) => {
    vej(c);
    const s = sider(maske)[0];
    const tvaers = ((s + 2) % 8) as Side;
    const m = midte(tvaers, modsat(tvaers));
    // Kun hen over asfalten: skinnerne ved siden af vejen er sporets eget stykke.
    const B = 0.27;
    c.save();
    sti(c, omrids(midte(s, modsat(s))), true);
    c.clip();
    sti(c, [...ved(m, B), ...ved(m, -B).reverse()], true);
    c.fillStyle = TRAE;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    streg(c, ved(m, 0.12), RILLE, 2.2);
    streg(c, ved(m, -0.12), RILLE, 2.2);
    c.restore();
  };
}
