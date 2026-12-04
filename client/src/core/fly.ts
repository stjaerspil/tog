/**
 * Landingsbaner og fly (Martins ønske 4/12): barnet bygger en landingsbane på græsset, og så kommer der af sig selv
 * to fly, der skiftes til at starte, flyve en runde over kortet og lande igen.
 *
 * Flyenes vej er en ren funktion af tiden (`flyPunkt`), så der intet er at gemme for dem, og testene kan se, hvor de
 * er til enhver tid. Runden er en "trafikrunde" som på en rigtig flyveplads: tilløb ad banen, stig op, sving, flyv
 * tilbage langs banen, sving ind, gå ned og land, og rul så tilbage til starten af banen.
 *
 * Ingen Phaser og intet DOM her.
 */

/** Banen er så mange tern lang (og ét tern bred). */
export const BANE_LAENGDE = 6;
/** Så mange baner kan der højst være. */
export const MAKS_BANER = 3;
/** Højden i luften (designets pixel, som togets kasser). */
export const HOEJDE = 90;
/** Radius på svingene i runden (tern). */
const R = 4;
/** Hvor langt flyet stiger ud forbi banen, før det svinger (og går ned før banen, når det lander). */
const UD = 4;
/** Fart i luften (tern pr. sekund). */
const LUFT_FART = 3;

/** En landingsbane: første tern (k, r), og om den går mod øst (kol + 1) eller syd (raek + 1). */
export interface Landingsbane {
  k: number;
  r: number;
  ret: 'oe' | 's';
  /** Hvilken side af banen runden flyves på (1 eller -1), så flyene bliver over kortet. */
  side: 1 | -1;
}

/** Ternene under banen. */
export function baneTern(b: Pick<Landingsbane, 'k' | 'r' | 'ret'>): [number, number][] {
  const ud: [number, number][] = [];
  for (let i = 0; i < BANE_LAENGDE; i++) ud.push(b.ret === 'oe' ? [b.k + i, b.r] : [b.k, b.r + i]);
  return ud;
}

/** Hvor flyet er, og hvor det peger. x og y i ternenes tal, z i pixel over jorden. */
export interface FlyPunkt {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  /** Er flyet i luften (så tegnes det over alt andet)? */
  iLuften: boolean;
  /** Kører motoren (propellen drejer)? Den står stille, mens flyet venter. */
  motor: boolean;
}

/** Et stykke af runden: hvor lang tid det tager, og hvor flyet er (u langs banen, v ud til siden, z højden). */
interface Stykke {
  tid: number;
  ved(f: number): { u: number; v: number; z: number };
}

const L = BANE_LAENGDE - 1;
const ease = (f: number) => f * f;
const brems = (f: number) => 1 - (1 - f) * (1 - f);
const blød = (f: number) => f * f * (3 - 2 * f);

/** Et sving om (cu, cv) fra vinklen a0 og en halv omgang videre (med uret eller mod), i højden HOEJDE. */
const sving = (cu: number, cv: number, a0: number, retning: 1 | -1): Stykke => ({
  tid: (Math.PI * R) / LUFT_FART,
  ved: (f) => {
    const a = a0 + retning * Math.PI * f;
    return { u: cu + R * Math.cos(a), v: cv + R * Math.sin(a), z: HOEJDE };
  },
});

/**
 * Runden i banens egne tal: u fra banens første tern (0) til det sidste (L), og v ud til siden (mod `side`).
 * Flyet venter ved u = 0 og ser ned ad banen.
 */
const RUNDE: Stykke[] = [
  // Vent ved starten af banen.
  { tid: 3, ved: () => ({ u: -0.3, v: 0, z: 0 }) },
  // Tilløb: farten stiger, og hjulene slipper i den sidste del.
  { tid: 3.5, ved: (f) => ({ u: -0.3 + (L + 0.3) * ease(f), v: 0, z: Math.max(0, (f - 0.7) / 0.3) * 14 }) },
  // Stig op ud forbi banen.
  { tid: UD / LUFT_FART + 0.6, ved: (f) => ({ u: L + UD * f, v: 0, z: 14 + (HOEJDE - 14) * blød(f) }) },
  // Sving rundt (mod siden), flyv tilbage langs banen, og sving ind mod banen igen.
  sving(L + UD, R, -Math.PI / 2, 1),
  { tid: (L + 2 * UD) / LUFT_FART, ved: (f) => ({ u: L + UD - (L + 2 * UD) * f, v: 2 * R, z: HOEJDE }) },
  sving(-UD, R, Math.PI / 2, 1),
  // Gå ned mod banen.
  { tid: UD / LUFT_FART + 0.8, ved: (f) => ({ u: -UD + UD * f, v: 0, z: HOEJDE * (1 - blød(f)) }) },
  // Land og brems.
  { tid: 3, ved: (f) => ({ u: L * 0.8 * brems(f), v: 0, z: 0 }) },
  // Vend om (en lille bue) og rul tilbage til starten.
  { tid: 1.6, ved: (f) => ({ u: L * 0.8 + 0.2 * Math.sin(Math.PI * f), v: 0.2 - 0.2 * Math.cos(Math.PI * f), z: 0 }) },
  { tid: 5, ved: (f) => ({ u: L * 0.8 - (L * 0.8 + 0.3) * f, v: 0.4 - 0.4 * blød(f), z: 0 }) },
  // Vend om igen, så det ser ned ad banen.
  { tid: 1.2, ved: () => ({ u: -0.3, v: 0, z: 0 }) },
];

/** Hvor lang tid en hel runde tager (sekunder). To fly på samme bane er en halv runde fra hinanden. */
export const OMGANG = RUNDE.reduce((s, x) => s + x.tid, 0);

/** Stedet i banens tal efter `t` sekunder af runden. */
function iRunden(t: number): { u: number; v: number; z: number; stykke: number } {
  let rest = ((t % OMGANG) + OMGANG) % OMGANG;
  for (let i = 0; i < RUNDE.length; i++) {
    const s = RUNDE[i];
    if (rest <= s.tid || i === RUNDE.length - 1) return { ...s.ved(Math.min(1, rest / s.tid)), stykke: i };
    rest -= s.tid;
  }
  return { u: 0, v: 0, z: 0, stykke: 0 };
}

/** Hvor flyet på banen er efter `t` sekunder (fly nr. 2 får t + OMGANG / 2). */
export function flyPunkt(b: Landingsbane, t: number): FlyPunkt {
  const du = b.ret === 'oe' ? [1, 0] : [0, 1];
  // Til siden: højre for banens retning ganget med `side`.
  const dv = [-du[1] * b.side, du[0] * b.side];
  const til = (q: { u: number; v: number }) => ({ x: b.k + du[0] * q.u + dv[0] * q.v, y: b.r + du[1] * q.u + dv[1] * q.v });
  const a = iRunden(t);
  const p = til(a);
  // Retningen: hvor flyet er lidt senere. Står det stille, ser det ned ad banen (det sidste vend).
  const naeste = til(iRunden(t + 0.05));
  let rx = naeste.x - p.x;
  let ry = naeste.y - p.y;
  const l = Math.hypot(rx, ry);
  const venter = a.stykke === 0 || a.stykke === RUNDE.length - 1;
  if (l < 1e-4 || venter) {
    rx = du[0];
    ry = du[1];
  } else {
    // På vej tilbage ad banen ruller flyet med næsen forrest.
    rx /= l;
    ry /= l;
  }
  return { x: p.x, y: p.y, z: a.z, rx, ry, iLuften: a.z > 0, motor: !venter };
}

/**
 * Hvor kan en bane ligge, når barnet trykker på ternet (k, r)? Først mod øst med ternet i midten, så mod syd.
 * `fri` siger, om et tern er frit græs. Runden flyves på den side, hvor kortets midte er.
 */
export function placerBane(k: number, r: number, n: number, fri: (k: number, r: number) => boolean): Landingsbane | null {
  const midt = (n - 1) / 2;
  const start = Math.floor((BANE_LAENGDE - 1) / 2);
  for (const ret of ['oe', 's'] as const) {
    for (const skub of [0, 1, -1, 2, -2, 3, -3]) {
      const b = ret === 'oe' ? { k: k - start + skub, r, ret } : { k, r: r - start + skub, ret };
      if (!baneTern(b).every(([a, c]) => fri(a, c))) continue;
      // Side 1 er syd for en bane mod øst og vest for en bane mod syd.
      const side: 1 | -1 = ret === 'oe' ? (r <= midt ? 1 : -1) : k >= midt ? 1 : -1;
      return { ...b, side };
    }
  }
  return null;
}

/** Ligger ternet under en af banerne? */
export function paaBane(baner: readonly Landingsbane[], k: number, r: number): boolean {
  return baner.some((b) => (b.ret === 'oe' ? r === b.r && k >= b.k && k < b.k + BANE_LAENGDE : k === b.k && r >= b.r && r < b.r + BANE_LAENGDE));
}

/** Læs gemte baner. Ødelagte, og dem der ikke længere kan ligge, hvor de lå, springes over. */
export function laesBaner(data: unknown, fri: (k: number, r: number) => boolean): Landingsbane[] {
  if (!Array.isArray(data)) return [];
  const ud: Landingsbane[] = [];
  for (const x of data as Partial<Landingsbane>[]) {
    if (!x || !Number.isInteger(x.k) || !Number.isInteger(x.r) || (x.ret !== 'oe' && x.ret !== 's') || (x.side !== 1 && x.side !== -1)) continue;
    const b: Landingsbane = { k: x.k!, r: x.r!, ret: x.ret, side: x.side };
    if (ud.length >= MAKS_BANER || !baneTern(b).every(([k, r]) => fri(k, r) && !paaBane(ud, k, r))) continue;
    ud.push(b);
  }
  return ud;
}
