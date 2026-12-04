/**
 * Veje (Martins ønske 4/12): veje tegnes som spor, med en streg og hammeren, men en ny streg fra en vej giver et
 * vejkryds eller en sidevej i stedet for et sporskifte. Biler, traktorer og busser kører selv på vejene (trafik.ts).
 *
 * Vejnettet er en `Spor` for sig, så reglerne for at tegne (sporLinje.ts) er de samme: lige stykker, skrå stykker,
 * sving, ender med en vendeplads, T-kryds (tre forbindelser) og firvejskryds (fire). Stammen og stillingen, som en
 * `Spor` gemmer på et tern med tre forbindelser, bruges ikke af vejene: en bil vælger selv vej i et kryds.
 *
 * Hvor en vej krydser et spor, er der en jernbaneoverkørsel med bomme. En overkørsel er et tern med både spor og vej,
 * hvor begge går lige igennem og på tværs af hinanden. Andre steder må spor og vej ikke mødes. Ingen Phaser og intet
 * DOM her.
 */
import type { Kort } from './kort';
import { afstand, DK, DR, modsat, SIDER, skraa, type Side, type Spor, type Tern } from './spor';
import { sporLinje, type SporLinje } from './sporLinje';
import { byPaa, TOGKORT_BYER, type By } from './byer';

/**
 * Kan der ligge vej på ternet? På græs, over vand (en bro) og gennem bjerge (en tunnel), men ikke gennem skov eller
 * byernes huse (Martins ønske 4/12: veje må gå gennem bjerge og over vand).
 */
export const vejKanLigge =
  (kort: Kort, byer: readonly By[] = TOGKORT_BYER) =>
  (k: number, r: number): boolean => {
    if (!kort.indenfor(k, r) || byPaa(byer, k, r)) return false;
    const t = kort.hent(k, r);
    return t === 'graes' || t === 'vand' || t === 'vadested' || t === 'bjerg';
  };

/** Kan et vejkryds eller en skrå vej ligge på ternet? Kun på græs (ikke på en bro eller i en tunnel). */
export const vejPaaGraes =
  (kort: Kort, byer: readonly By[] = TOGKORT_BYER) =>
  (k: number, r: number): boolean =>
    kort.indenfor(k, r) && kort.hent(k, r) === 'graes' && !byPaa(byer, k, r);

/**
 * Er vejen på ternet i orden for terrænet? På en bro og i en tunnel skal vejen gå lige igennem (ikke skråt, ikke et
 * sving og ingen ende), så en bro altid når land i begge ender, og en tunnel har en åbning i hver side.
 */
export const vejLovlig =
  (kort: Kort) =>
  (vej: Spor, k: number, r: number): boolean => {
    if (!vej.harSpor(k, r) || !kort.indenfor(k, r) || kort.hent(k, r) === 'graes') return true;
    const s = ligeStykke(vej, k, r);
    return s !== null && !skraa(s);
  };

/** Fjern vej, der ikke er i orden for terrænet (fx en halv bro, efter viskelæderet har taget den ene ende). */
export function rydVej(vej: Spor, kort: Kort): boolean {
  const lovlig = vejLovlig(kort);
  let aendret = false;
  for (let igen = true; igen; ) {
    igen = false;
    for (let r = 0; r < vej.n; r++) {
      for (let k = 0; k < vej.n; k++) {
        if (lovlig(vej, k, r)) continue;
        vej.fjern(k, r);
        igen = aendret = true;
      }
    }
  }
  return aendret;
}

/** Retningen, hvis ternet har netop ét lige stykke (to sider over for hinanden). Ellers null. */
function ligeStykke(s: Spor, k: number, r: number): Side | null {
  const ss = s.sider(k, r);
  return ss.length === 2 && ss[1] === modsat(ss[0]) ? ss[0] : null;
}

/** Er ternet en jernbaneoverkørsel (både spor og vej, lige og på tværs af hinanden)? */
export function erOverkoersel(spor: Spor, vej: Spor, k: number, r: number): boolean {
  if (!spor.harSpor(k, r) || !vej.harSpor(k, r)) return false;
  const a = ligeStykke(spor, k, r);
  const b = ligeStykke(vej, k, r);
  return a !== null && b !== null && afstand(a, b) === 2;
}

/**
 * Passer to net sammen (spor og vej, i hvilken som helst rækkefølge)? Hvor begge er på samme tern, skal det være
 * en overkørsel, og en skrå vej og et skråt spor må ikke krydse hinanden i et hjørne, hvor intet tern er.
 */
export function passer(a: Spor, b: Spor): boolean {
  for (let r = 0; r < a.n; r++) {
    for (let k = 0; k < a.n; k++) {
      if (!a.harSpor(k, r)) continue;
      if (b.harSpor(k, r) && !erOverkoersel(a, b, k, r)) return false;
      for (const s of a.sider(k, r)) if (skraa(s) && b.hjoerneOptaget(k, r, s)) return false;
    }
  }
  return true;
}

/** Overkørslerne: ternene, hvor en vej krydser et spor. */
export function overkoersler(spor: Spor, vej: Spor): Tern[] {
  const ud: Tern[] = [];
  for (let r = 0; r < vej.n; r++) for (let k = 0; k < vej.n; k++) if (erOverkoersel(spor, vej, k, r)) ud.push([k, r]);
  return ud;
}

/**
 * En streg (sporLinje.ts) i det ene net (`foer`), som skal passe sammen med det andet net (`andet`): et spor, der
 * skal passe til vejene, eller en vej, der skal passe til sporene. Stregen må gå lige på tværs hen over det andet net
 * (en overkørsel), men ikke ende dér, dreje dér eller lave et kryds eller skifte dér. Stregen stopper ved det første
 * sted, hvor den ikke passer, som ved enhver anden forhindring.
 */
export function linjeMed(
  foer: Spor,
  andet: Spor,
  a: Tern,
  b: { x: number; y: number },
  kanLigge: (k: number, r: number) => boolean,
  kanSkifte: (k: number, r: number) => boolean = () => true,
  kanSkraa: (k: number, r: number) => boolean = () => true,
  kraev: (s: Spor, k: number, r: number) => boolean = () => true,
): SporLinje {
  const spaerret = new Set<number>();
  const fri = (k: number, r: number) => !spaerret.has(k * 1000 + r);
  // Et skifte eller kryds kan aldrig ligge på det andet nets tern.
  const skifte = (k: number, r: number) => kanSkifte(k, r) && !andet.harSpor(k, r);
  for (let n = 0; n < 64; n++) {
    const l = sporLinje(foer, a, b, (k, r) => kanLigge(k, r) && fri(k, r), skifte, kanSkraa);
    const bygget = l.tern.slice(0, l.ok);
    if (l.ok < 2 || (passer(l.spor, andet) && bygget.every(([k, r]) => kraev(l.spor, k, r)))) return l;
    // Det første tern på stregen, der ikke passer: stregen stopper før det.
    const i = bygget.findIndex(([k, r], j) => {
      if (!kraev(l.spor, k, r)) return true;
      if (andet.harSpor(k, r) && !erOverkoersel(l.spor, andet, k, r)) return true;
      const forrige = bygget[j - 1];
      if (!forrige) return false;
      const s = SIDER.find((x) => forrige[0] + DK[x] === k && forrige[1] + DR[x] === r)!;
      return skraa(s) && andet.hjoerneOptaget(forrige[0], forrige[1], s);
    });
    // Passer det hele ikke af en anden grund (en ende, der blev koblet på), stopper stregen et tern før.
    const [k, r] = bygget[i >= 0 ? i : bygget.length - 1];
    spaerret.add(k * 1000 + r);
  }
  return { tern: [a], ok: 0, spor: foer };
}
