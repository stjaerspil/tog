// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Billedarkene: alt på kortet tegnes fra få store billeder (canvas), så grafikkortet kan tegne det hele i få omgange.
 *
 * Det første ark ("ark") har landskabet, fordi kortets jord og pynt tegnes med Blitters, som kun kan bruge ét billede.
 * Bygninger og figurer ligger på de næste ark ("ark-1", "ark-2", ...), så der er plads til alt indholdet.
 *
 * På arkene ligger
 * - den endelige grafik: vektortegningerne fra indholdets mapper (billedark.ts), fx "landskaber/skoven/fyr",
 * - den gamle grafik fra fase 2 nedenfor (former og farver fra designudkastet), som bruges til det,
 *   der endnu ikke har fået sin endelige tegning (fase 6).
 *
 * Alt tegnes i fire gange designets pixel (SKALA): ved største zoom på en iPad med retina-skærm (2 x 2) svarer
 * én pixel på arket til én pixel på skærmen, så intet bliver uskarpt. Zoomes der ud, bruger grafikkortet
 * mindre kopier af arket (mipmaps), så det heller ikke flimrer.
 */
import type { Terraen } from '../core/kort';
import type { Billede } from './billedark';
import { TILE_H, TILE_W, tileToScreen } from './iso';
import { BRO_STYKKER, SKIFTE_STYKKER, SPOR_STYKKER, tegnBro, tegnSkifte, tegnSpor, tegnTunnel } from './sporTegning';
import { FJELD, FJELD_UDGAVER, tegnAakande, tegnDybtVand, tegnFjeld, tegnKlippeJord, tegnSiv, type FjeldHoejde } from './landskabTegning';
import { OVERKOERSEL_STYKKER, tegnOverkoersel, tegnVej, VEJ_STYKKER } from './vejTegning';

export const SKALA = 4;

/** Dybden for bygninger, figurer og høj pynt (træer, bjerge): over den er det forreste foran (DYBDE_TING + kol + raek). */
export const DYBDE_TING = 10;
const INK = '#2b2420';

export const FARVE = {
  graes: ['#8fd15c', '#84c853'],
  skov: ['#6cb44a', '#63aa43'],
  vand: ['#4fb6ea', '#3fa3d9'],
  vadested: ['#86d0ee', '#7bc7e8'],
  bjerg: ['#b9b3a7', '#aba496'],
  guld: ['#8fd15c', '#84c853'],
  lava: ['#ff7a2e', '#f0612a'],
} satisfies Record<Terraen, [string, string]>;

/** En tegning på et billedark. (ax, ay) er det punkt i rammen, der lægges på ternets midte eller figurens fødder. */
export interface Ramme {
  navn: string;
  /** Billedarket (teksturen), tegningen ligger på: "ark" for landskabet, "ark-1", "ark-2", ... for resten. */
  ark: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

type Tegn = (c: CanvasRenderingContext2D) => void;

interface Opskrift {
  navn: string;
  /** Rammen i verdenspixel omkring ankeret: venstre, top, højre, bund. */
  boks: [number, number, number, number];
  tegn?: Tegn;
  /** En vektortegning, der allerede er gjort klar i SKALA. */
  billede?: HTMLImageElement;
}

function sti(c: CanvasRenderingContext2D, d: string, fyld?: string, streg?: string, bredde = 2.5): void {
  const p = new Path2D(d);
  if (fyld) {
    c.fillStyle = fyld;
    c.fill(p);
  }
  if (streg) {
    c.strokeStyle = streg;
    c.lineWidth = bredde;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.stroke(p);
  }
}

function skygge(c: CanvasRenderingContext2D, rx: number, ry: number, y = 2, alpha = 0.2): void {
  c.fillStyle = `rgba(0,0,0,${alpha})`;
  c.beginPath();
  c.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

const HW = TILE_W / 2;
const HH = TILE_H / 2;

/** Et tern: en diamant, der rager 1 pixel ud over kanten, så der aldrig kommer sprækker mellem ternene. */
function jord(farve: string): Tegn {
  return (c) => {
    sti(c, `M0,${-HH - 1} L${HW + 2},0 L0,${HH + 1} L${-HW - 2},0 Z`, farve);
    // Svage hvide linjer langs de to øverste kanter giver et fint gitter over hele kortet (som i designet).
    sti(c, `M${-HW},0 L0,${-HH} L${HW},0`, undefined, 'rgba(255,255,255,0.13)', 1.2);
  };
}

/** En lys kystlinje langs én kant af et vandtern: n (op til højre), o (ned til højre), s, v. */
function kyst(kant: 'n' | 'o' | 's' | 'v'): Tegn {
  const [a, b] = {
    n: [[0, -HH], [HW, 0]],
    o: [[HW, 0], [0, HH]],
    s: [[0, HH], [-HW, 0]],
    v: [[-HW, 0], [0, -HH]],
  }[kant];
  return (c) => sti(c, `M${a[0]},${a[1]} L${b[0]},${b[1]}`, undefined, '#e9f8ff', 4);
}

function rundtTrae(v: number): Tegn {
  const [blad, lys, moerk] = [
    ['#4fa83c', '#6cc44f', '#2f7f2a'],
    ['#5cb848', '#7cd25c', '#3a8a30'],
    ['#8cc63f', '#a8dc5c', '#5f9a28'],
  ][v];
  return (c) => {
    skygge(c, 20, 8);
    sti(c, 'M-5,2 L-4,-22 L4,-22 L5,2 Z', '#94592c', INK, 2.4);
    sti(c, 'M-22,-26 C-30,-42 -18,-62 0,-62 C18,-62 30,-42 22,-26 C14,-16 -14,-16 -22,-26 Z', blad, INK, 2.5);
    sti(c, 'M-14,-44 C-12,-54 -2,-57 6,-55', undefined, lys, 5);
    sti(c, 'M4,-24 C12,-26 18,-30 20,-36', undefined, moerk, 4);
    if (v === 1) {
      for (const [x, y] of [[-8, -36], [10, -44]]) {
        c.beginPath();
        c.arc(x, y, 3.5, 0, Math.PI * 2);
        c.fillStyle = '#ff5a4d';
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
  };
}

const fyr: Tegn = (c) => {
  skygge(c, 17, 7);
  sti(c, 'M-4,-12 h8 v14 h-8 Z', '#94592c', INK, 2.4);
  for (const [w, y0, h] of [[22, -10, 26], [18, -26, 24], [13, -42, 24]]) {
    sti(c, `M${-w},${y0} L0,${y0 - h} L${w},${y0} Q0,${y0 + 5} ${-w},${y0} Z`, '#2f8a4a', INK, 2.4);
    sti(c, `M${-w * 0.5},${y0 - 3} L-2,${y0 - h + 6}`, undefined, '#41a55c', 3);
  }
};

function busk(baer: boolean): Tegn {
  return (c) => {
    skygge(c, 14, 5, 1, 0.18);
    sti(c, 'M-14,0 C-18,-10 -8,-18 0,-14 C6,-20 18,-12 14,0 Z', '#2f7f2a', INK, 2.2);
    if (baer) {
      c.fillStyle = '#e84a8a';
      for (const [x, y] of [[-5, -8], [5, -6]]) {
        c.beginPath();
        c.arc(x, y, 2.6, 0, Math.PI * 2);
        c.fill();
      }
    }
  };
}

function blomst(farve: string): Tegn {
  return (c) => {
    c.fillStyle = farve;
    for (const [x, y] of [[-2.5, 0], [2.5, 0], [0, -2.5], [0, 2.5]]) {
      c.beginPath();
      c.arc(x, y, 2.6, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#ffe14d';
    c.beginPath();
    c.arc(0, 0, 1.7, 0, Math.PI * 2);
    c.fill();
  };
}

const bjerg: Tegn = (c) => {
  skygge(c, 30, 11, 4);
  bjergTop(c);
};

function bjergTop(c: CanvasRenderingContext2D): void {
  c.save();
  c.scale(1.25, 1.35);
  sti(c, 'M-26,8 L-8,-30 L4,-14 L12,-24 L28,8 Z', '#a39d92', INK, 2.2);
  sti(c, 'M-8,-30 L-15,-16 L-3,-19 Z', '#ffffff', INK, 1.8);
  sti(c, 'M12,-24 L8,-17 L16,-17 Z', '#ffffff', INK, 1.6);
  sti(c, 'M-8,-30 L-2,6 M12,-24 L10,6', undefined, '#8e887d', 2);
  c.restore();
}

/**
 * Bjergets skråning foran en tunnelåbning på bagsiden (nord og vest): et lille bjerg skubbet hen mod åbningen, så
 * sporet forsvinder bag klippen, og kun stenbuens kant ses over den, som når en rigtig tunnel vender væk fra os.
 */
function tunnelFjeld(side: 0 | 6): Tegn {
  const p = tileToScreen(side === 0 ? 0 : -0.5, side === 0 ? -0.5 : 0);
  return (c) => {
    c.save();
    c.translate(p.x * 0.45, p.y * 0.45 + 7);
    c.scale(side === 0 ? -0.9 : 0.9, 0.9);
    bjergTop(c);
    c.restore();
  };
}

const guld: Tegn = (c) => {
  skygge(c, 26, 10);
  sti(c, 'M-24,2 L-20,-16 L-6,-26 L10,-22 L22,-8 L24,2 Z', '#b9b3a7', INK, 2.5);
  sti(c, 'M-6,-26 L-2,-8 L22,-8 M-2,-8 L-20,-16', undefined, '#958d80', 2);
  for (const [dx, dy, r] of [[-12, -10, 5], [6, -16, 4.5], [12, -4, 4], [-2, -2, 3.5]]) {
    sti(c, `M${dx - r},${dy} L${dx},${dy - r} L${dx + r},${dy} L${dx},${dy + r * 0.8} Z`, '#ffcf33', INK, 1.8);
  }
  sti(c, 'M14,-30 l2,-5 l2,5 l5,2 l-5,2 l-2,5 l-2,-5 l-5,-2 Z', '#ffffff');
};

const boelge: Tegn = (c) => sti(c, 'M-9,0 q4.5,-4 9,0 q4.5,4 9,0', undefined, '#bfeaff', 2.4);

const sten: Tegn = (c) => {
  for (const [x, y, r] of [[-12, 2, 5], [0, -3, 4.5], [11, 3, 5]]) {
    c.beginPath();
    c.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
    c.fillStyle = '#dcd7cd';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.stroke();
  }
};

const lavaBoble: Tegn = (c) => {
  c.beginPath();
  c.arc(0, 0, 4, 0, Math.PI * 2);
  c.fillStyle = '#ffd23f';
  c.fill();
};

/** Markeringen af det tern, man trykkede på. */
const markoer: Tegn = (c) => {
  sti(c, `M0,${-HH} L${HW},0 L0,${HH} L${-HW},0 Z`, 'rgba(255,255,255,0.28)', '#ffffff', 3);
};

const TERN: [number, number, number, number] = [-HW - 3, -HH - 3, HW + 3, HH + 3];
const TRAE: [number, number, number, number] = [-34, -68, 34, 12];

function opskrifter(): Opskrift[] {
  const ud: Opskrift[] = [];
  for (const [t, [a, b]] of Object.entries(FARVE)) {
    ud.push({ navn: `jord-${t}-0`, boks: TERN, tegn: jord(a) }, { navn: `jord-${t}-1`, boks: TERN, tegn: jord(b) });
  }
  for (const k of ['n', 'o', 's', 'v'] as const) ud.push({ navn: `kyst-${k}`, boks: TERN, tegn: kyst(k) });
  for (let v = 0; v < 3; v++) ud.push({ navn: `trae-${v}`, boks: TRAE, tegn: rundtTrae(v) });
  ud.push(
    { navn: 'fyr', boks: [-26, -78, 26, 12], tegn: fyr },
    { navn: 'busk', boks: [-20, -22, 20, 8], tegn: busk(false) },
    { navn: 'busk-baer', boks: [-20, -22, 20, 8], tegn: busk(true) },
    { navn: 'bjerg', boks: [-40, -46, 40, 18], tegn: bjerg },
    { navn: 'guld', boks: [-30, -38, 30, 14], tegn: guld },
    { navn: 'boelge', boks: [-12, -6, 12, 6], tegn: boelge },
    { navn: 'sten', boks: [-20, -8, 20, 8], tegn: sten },
    { navn: 'lava-boble', boks: [-6, -6, 6, 6], tegn: lavaBoble },
    { navn: 'markoer', boks: TERN, tegn: markoer },
  );
  // Landskabet tegnet igen (landskabTegning.ts): bjerge i tre højder, jorden under dem, dybt vand, siv og åkander.
  for (const h of [1, 2, 3] as FjeldHoejde[]) {
    const { w, h: H, d } = FJELD[h];
    for (let v = 0; v < FJELD_UDGAVER; v++) ud.push({ navn: `fjeld-${h}-${v}`, boks: [-w - 6, -H - 6, w + 6, d + 8], tegn: tegnFjeld(h, v) });
    for (const v of [0, 1] as const) ud.push({ navn: `klippe-${h}-${v}`, boks: TERN, tegn: tegnKlippeJord(h, v) });
  }
  for (const v of [0, 1] as const) ud.push({ navn: `vanddyb-${v}`, boks: TERN, tegn: tegnDybtVand(v) });
  ud.push({ navn: 'siv', boks: [-16, -34, 16, 8], tegn: tegnSiv }, { navn: 'aakande', boks: [-16, -10, 14, 10], tegn: tegnAakande });
  ['#ffffff', '#ff8fb8', '#ffe14d', '#b48cff'].forEach((f, i) => ud.push({ navn: `blomst-${i}`, boks: [-7, -7, 7, 7], tegn: blomst(f) }));
  // Togets spor (Tog), der lægges fladt på jorden: ti stykker, krydsningen, sporskifterne og broerne.
  const SPOR_BOKS: [number, number, number, number] = [-HW - 3, -HH - 12, HW + 3, HH + 3];
  for (const m of SPOR_STYKKER) ud.push({ navn: `spor-${m}`, boks: SPOR_BOKS, tegn: tegnSpor(m) });
  for (const { maske, stamme } of SKIFTE_STYKKER) ud.push({ navn: `skifte-${maske}-${stamme}`, boks: SPOR_BOKS, tegn: tegnSkifte(maske, stamme) });
  for (const m of BRO_STYKKER) ud.push({ navn: `bro-${m}`, boks: [-HW - 3, -HH - 12, HW + 3, HH + 10], tegn: tegnBro(m) });
  // Tunnelernes åbninger, én for hver side af bjergternet.
  for (const side of [0, 2, 4, 6] as const) ud.push({ navn: `tunnel-${side}`, boks: [-HW - 3, -HH - 44, HW + 3, HH + 3], tegn: tegnTunnel(side) });
  for (const side of [0, 6] as const) ud.push({ navn: `tunnel-fjeld-${side}`, boks: [-HW - 12, -HH - 44, HW + 12, HH + 12], tegn: tunnelFjeld(side) });
  // Vejene og overkørslerne (på deres eget ark, "ark-vej").
  const VEJ_BOKS: [number, number, number, number] = [-HW - 3, -HH - 3, HW + 3, HH + 3];
  for (const m of VEJ_STYKKER) ud.push({ navn: `vej-${m}`, boks: VEJ_BOKS, tegn: tegnVej(m) });
  for (const m of OVERKOERSEL_STYKKER) ud.push({ navn: `overkoersel-${m}`, boks: VEJ_BOKS, tegn: tegnOverkoersel(m) });
  return ud;
}

/** Afstand mellem tegningerne på arket, så de ikke smitter af på hinanden, når kortet er zoomet langt ud. */
const LUFT = 32;

/** Det største billedark, en iPad kan tegne og have på grafikkortet. */
export const MAKS_ARK = 4096;

/** Alle rammer på de seneste billedark, efter navn. */
export const RAMMER = new Map<string, Ramme>();

/** Et færdigt billedark. */
export interface Ark {
  navn: string;
  canvas: HTMLCanvasElement;
}

/** Vejene ligger på deres eget ark, fordi de tegnes med deres egen Blitter, og landskabets ark er næsten fuldt. */
const paaVejArk = (navn: string) => /^(vej|overkoersel)-/.test(navn);
/** Bygninger og figurer ligger på de næste ark, alt andet (landskabet) på det første. */
const paaFoersteArk = (navn: string) => !/^(bygninger|figurer)\//.test(navn) && !paaVejArk(navn);

/**
 * Læg tegningerne i rækker på ark på højst MAKS_ARK x MAKS_ARK. Giver rammerne og hvert arks højde.
 * `foerste` er navnet på det første ark. Fylder tegningerne mere end ét ark, kommer de næste efter (ark-1, ark-2, ...).
 */
export function pak(liste: { navn: string; boks: [number, number, number, number] }[], foerste: string, naeste: (i: number) => string): { rammer: Ramme[]; hoejder: Map<string, number> } {
  const rammer: Ramme[] = [];
  const hoejder = new Map<string, number>();
  let ark = foerste;
  let nr = 0;
  let x = LUFT;
  let y = LUFT;
  let raekke = 0;
  for (const o of liste) {
    const [l, t, r, b] = o.boks;
    const w = Math.ceil((r - l) * SKALA);
    const h = Math.ceil((b - t) * SKALA);
    if (x + w + LUFT > MAKS_ARK) {
      x = LUFT;
      y += raekke + LUFT;
      raekke = 0;
    }
    if (y + h + LUFT > MAKS_ARK) {
      // Arket er fuldt: videre på et nyt.
      nr++;
      ark = naeste(nr);
      x = LUFT;
      y = LUFT;
      raekke = 0;
    }
    rammer.push({ navn: o.navn, ark, x, y, w, h, ax: -l * SKALA, ay: -t * SKALA });
    x += w + LUFT;
    raekke = Math.max(raekke, h);
    hoejder.set(ark, y + raekke + LUFT);
  }
  return { rammer, hoejder };
}

/**
 * Tegn billedarkene med den gamle grafik og vektortegningerne (`billeder`, gjort klar i SKALA).
 * Bredden og højden er potenser af 2, så grafikkortet kan lave mipmaps.
 */
export function tegnBilledark(billeder: Billede[] = [], landskaber: string[][] = []): { ark: Ark[]; rammer: Ramme[] } {
  // Den gamle tegning springes over, når alle landskaber har deres egen med samme navn, selv eller i deres grundlag
  // (så arket ikke bliver større end nødvendigt). Mangler bare ét landskab den, bruger det den gamle.
  // `landskaber` er hvert landskabs kæde: landskabet selv og dem, det låner fra (fx ['sne', 'skoven']).
  const egne = (navn: string) => landskaber.every((kaede) => kaede.some((l) => billeder.some(({ v }) => v.navn === `landskaber/${l}/${navn}`)));
  const liste: Opskrift[] = [
    ...opskrifter().filter((o) => landskaber.length === 0 || !egne(o.navn)),
    ...billeder.map(({ v, billede }) => ({
      navn: v.navn,
      boks: [v.venstre, v.top, v.venstre + v.bredde, v.top + v.hoejde] as [number, number, number, number],
      billede,
    })),
  ];
  // De højeste først, så rækkerne på arket bliver tætte.
  liste.sort((a, b) => b.boks[3] - b.boks[1] - (a.boks[3] - a.boks[1]));
  const landskab = liste.filter((o) => paaFoersteArk(o.navn));
  const veje = liste.filter((o) => paaVejArk(o.navn));
  const resten = liste.filter((o) => !paaFoersteArk(o.navn) && !paaVejArk(o.navn));
  const a = pak(landskab, 'ark', () => {
    // Landskabet skal kunne være på ét ark, fordi Blitters kun kan bruge ét billede.
    throw new Error('Landskabet fylder mere end ét billedark');
  });
  const b = pak(resten, 'ark-1', (i) => `ark-${i + 1}`);
  const v = pak(veje, 'ark-vej', () => {
    throw new Error('Vejene fylder mere end ét billedark');
  });
  const rammer = [...a.rammer, ...b.rammer, ...v.rammer];
  const opskrift = new Map([...landskab, ...resten, ...veje].map((o) => [o.navn, o]));

  const ark: Ark[] = [];
  for (const [navn, brugt] of [...a.hoejder, ...b.hoejder, ...v.hoejder]) {
    let hoejde = 1;
    while (hoejde < brugt) hoejde *= 2;
    const canvas = document.createElement('canvas');
    canvas.width = MAKS_ARK;
    canvas.height = hoejde;
    const c = canvas.getContext('2d')!;
    for (const f of rammer) {
      if (f.ark !== navn) continue;
      const o = opskrift.get(f.navn)!;
      c.save();
      c.beginPath();
      c.rect(f.x, f.y, f.w, f.h);
      c.clip();
      if (o.billede) {
        c.drawImage(o.billede, f.x, f.y, f.w, f.h);
      } else if (o.tegn) {
        c.translate(f.x + f.ax, f.y + f.ay);
        c.scale(SKALA, SKALA);
        o.tegn(c);
      }
      c.restore();
    }
    ark.push({ navn, canvas });
  }
  RAMMER.clear();
  for (const r of rammer) RAMMER.set(r.navn, r);
  return { ark, rammer };
}

/**
 * Frigiv et lærreds punkter (sæt det til 0 x 0). Safari på iPad har et loft over, hvor meget lærred en side må
 * have i alt, og et billedark på 4096 x 4096 fylder 64 MB. Teksturen beholder sin størrelse.
 */
export function frigivLaerred(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
