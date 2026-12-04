/**
 * Toget: et lokomotiv med to vogne, der kører af sig selv på sporet. Ingen Phaser og intet DOM her.
 *
 * En plads på sporet er et tern, den side, toget kom ind ad (`ind`), den side, det kører ud ad (`ud`), og hvor langt
 * det er nået gennem ternet (`t`, 0 til 1). Et lige stykke er en lige linje mellem to sider (på skrå fra hjørne til
 * hjørne), et sving er en bue, og en ende går fra siden ind til stopklodsen midt i ternet.
 * Ternet (k, r) har midten i (k, r), så siderne ligger 0,5 fra midten og hjørnerne (±0,5, ±0,5).
 *
 * Toget husker de tern, det har kørt igennem (`bag`), og vognene følger dem. Så kører vognene samme vej som
 * lokomotivet gennem et sporskifte, også hvis skiftet bliver skiftet, mens toget er på vej over det.
 */
import { DK, DR, modsat, skraa, type Side, type Spor } from './spor';

export interface Plads {
  k: number;
  r: number;
  ind: Side;
  ud: Side;
  t: number;
}

/** Et punkt på sporet i ternenes tal, og retningen toget kører (en enhedsvektor). */
export interface Punkt {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** Hvor sporet går ud af ternet på hver side i forhold til ternets midte: sidemidten, eller hjørnet på skrå. */
const SX = DK.map((d) => d / 2);
const SY = DR.map((d) => d / 2);
/** Fra midten ud til siden (0,5, eller en halv diagonal på skrå). */
const halv = (s: Side) => Math.hypot(SX[s], SY[s]);

/** Er stykket en ende (ternet har kun én forbindelse)? Så går vejen kun til midten. */
function ende(spor: Spor, p: Plads): boolean {
  return spor.sider(p.k, p.r).length === 1;
}

/**
 * Vejen gennem ternet fra siden a til siden b (ikke en ende), med midten i (0, 0). Et kvart sving mellem to lige
 * sider er en kvart cirkel om hjørnet mellem dem, som før der var skrå spor. Alle andre sving er en blød bue
 * (en Bezier-kurve med midten som styrepunkt), så de passer til naboernes retning i begge ender.
 */
interface Vej {
  laengde: number;
  /** Punktet og retningen, når `u` (0 til 1) af længden er kørt. */
  ved(u: number): Punkt;
}

const veje = new Map<number, Vej>();

function vej(a: Side, b: Side): Vej {
  const noegle = a * 8 + b;
  let v = veje.get(noegle);
  if (v) return v;
  const ax = SX[a];
  const ay = SY[a];
  const bx = SX[b];
  const by = SY[b];
  if (b === modsat(a)) {
    const l = Math.hypot(bx - ax, by - ay);
    v = { laengde: l, ved: (u) => ({ x: ax + (bx - ax) * u, y: ay + (by - ay) * u, rx: (bx - ax) / l, ry: (by - ay) / l }) };
  } else if (!skraa(a) && !skraa(b)) {
    // Kvart sving: en kvart cirkel om hjørnet (ax + bx, ay + by) med radius 0,5.
    const cx = ax + bx;
    const cy = ay + by;
    const a0 = Math.atan2(ay - cy, ax - cx);
    let da = Math.atan2(by - cy, bx - cx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;
    const sgn = Math.sign(da);
    v = {
      laengde: Math.PI / 4,
      ved: (u) => {
        const vin = a0 + da * u;
        return { x: cx + 0.5 * Math.cos(vin), y: cy + 0.5 * Math.sin(vin), rx: -Math.sin(vin) * sgn, ry: Math.cos(vin) * sgn };
      },
    };
  } else {
    // Bezier fra a til b med midten som styrepunkt. Længden måles i små stykker, så toget kører med jævn fart.
    const B = (q: number) => ({ x: (1 - q) * (1 - q) * ax + q * q * bx, y: (1 - q) * (1 - q) * ay + q * q * by });
    const dB = (q: number) => ({ x: 2 * (q * bx - (1 - q) * ax), y: 2 * (q * by - (1 - q) * ay) });
    const N = 64;
    const sum = [0];
    let forrige = B(0);
    for (let i = 1; i <= N; i++) {
      const p = B(i / N);
      sum.push(sum[i - 1] + Math.hypot(p.x - forrige.x, p.y - forrige.y));
      forrige = p;
    }
    const l = sum[N];
    v = {
      laengde: l,
      ved: (u) => {
        const maal = Math.min(1, Math.max(0, u)) * l;
        let i = 1;
        while (i < N && sum[i] < maal) i++;
        const q = (i - 1 + (maal - sum[i - 1]) / (sum[i] - sum[i - 1] || 1)) / N;
        const p = B(q);
        const d = dB(q);
        const dl = Math.hypot(d.x, d.y) || 1;
        return { x: p.x, y: p.y, rx: d.x / dl, ry: d.y / dl };
      },
    };
  }
  veje.set(noegle, v);
  return v;
}

/** Hvor langt stykket gennem ternet er (i tern). */
export function laengde(spor: Spor, p: Plads): number {
  if (ende(spor, p)) return halv(spor.har(p.k, p.r, p.ind) ? p.ind : p.ud);
  return vej(p.ind, p.ud).laengde;
}

/** Punktet og retningen på pladsen. */
export function punkt(spor: Spor, p: Plads): Punkt {
  const { k, r, ind, ud } = p;
  const t = Math.min(1, Math.max(0, p.t));
  if (ende(spor, p)) {
    // Fra siden ind til midten, eller fra midten ud (når toget er vendt i enden).
    const indAf = spor.har(k, r, ind);
    const ax = indAf ? SX[ind] : 0;
    const ay = indAf ? SY[ind] : 0;
    const bx = indAf ? 0 : SX[ud];
    const by = indAf ? 0 : SY[ud];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return { x: k + ax + (bx - ax) * t, y: r + ay + (by - ay) * t, rx: (bx - ax) / l, ry: (by - ay) / l };
  }
  const q = vej(ind, ud).ved(t);
  return { ...q, x: k + q.x, y: r + q.y };
}

/** Samme sted, men vendt om. */
export function vend(p: Plads): Plads {
  return { k: p.k, r: p.r, ind: p.ud, ud: p.ind, t: 1 - p.t };
}

/** Ligger pladsen stadig på sporet (vejen gennem ternet findes endnu)? */
export function paaSporet(spor: Spor, p: Plads): boolean {
  return spor.rute(p.k, p.r, p.ind, p.ud);
}

/**
 * Kør et stykke frem ad sporet. Giver den nye plads, og hvor meget af stykket der var tilbage, da sporet sluttede
 * (0, når hele stykket blev kørt). I et sporskifte kører toget den vej, skiftet står. `forlad` får hvert tern,
 * toget kører ud af.
 */
export function koer(spor: Spor, fra: Plads, afstand: number, forlad?: (p: Plads) => void): { p: Plads; rest: number } {
  let p = { ...fra };
  let d = Math.max(0, afstand);
  for (let n = 0; n < 100000; n++) {
    const l = laengde(spor, p);
    const tilbage = (1 - p.t) * l;
    if (d <= tilbage) {
      p.t += d / l;
      return { p, rest: 0 };
    }
    d -= tilbage;
    // Videre til naboen, hvis den forbinder tilbage hertil. En ende fører ingen steder hen.
    const nk = p.k + DK[p.ud];
    const nr = p.r + DR[p.ud];
    const nind = modsat(p.ud);
    if (!spor.har(p.k, p.r, p.ud) || !spor.har(nk, nr, nind)) {
      p.t = 1;
      return { p, rest: d };
    }
    forlad?.({ ...p, t: 1 });
    p = { k: nk, r: nr, ind: nind, ud: spor.udgang(nk, nr, nind), t: 0 };
  }
  return { p, rest: 0 };
}

/**
 * Hvor langt pladsen er fra den side, toget kom ind ad. En ende regnes, som om den var et helt lige stykke, så
 * toget står samme sted, når en ende bliver forlænget til et lige stykke.
 */
function fraInd(spor: Spor, p: Plads): number {
  if (!ende(spor, p)) return p.t * laengde(spor, p);
  const h = laengde(spor, p);
  return spor.har(p.k, p.r, p.ind) ? p.t * h : h + p.t * h;
}

/** Pladsens t, så den ligger `d` fra den side, toget kom ind ad (det omvendte af fraInd). */
function medFraInd(spor: Spor, p: Plads, d: number): Plads {
  const klem = (x: number) => Math.min(1, Math.max(0, x));
  const h = laengde(spor, p);
  if (!ende(spor, p)) return { ...p, t: klem(d / h) };
  return { ...p, t: spor.har(p.k, p.r, p.ind) ? klem(d / h) : klem((d - h) / h) };
}

/** Hele længden af pladsens tern regnet som i fraInd. */
const helLaengde = (spor: Spor, p: Plads) => (ende(spor, p) ? 2 : 1) * laengde(spor, p);

/** Togets mål i tern. Et tog har som udgangspunkt et lokomotiv og to vogne. */
export const VOGNE = 3;
/** Fra næsen af lokomotivet til midten af det. */
export const NAESE = 0.36;
/** Mellem midten af to vogne. */
export const AFSTAND = 0.78;
/** Længden af et tog med VOGNE (lokomotivet og to vogne), fra forreste til bageste kant. */
export const TOGLAENGDE = 2 * NAESE + (VOGNE - 1) * AFSTAND;
/** Fart i tern pr. sekund. */
export const FART = 1.4;
/** Så længe holder toget ved en ende, før det kører tilbage. */
export const HOLD = 0.8;
/** Så længe holder toget ved en station (fase 2), mens passagererne står af og på. */
export const STATIONSHOLD = 2.2;

export class Tog {
  /** Togets forreste punkt (i den retning, det kører). */
  front: Plads;
  /**
   * Ternene bag front-ternet, som toget har kørt igennem, ældste først (hver vendt, som toget kørte). Vognene følger
   * dem, så de bliver på den vej, toget kom, også når et sporskifte bag det skifter. Kun de tern, toget står på.
   */
  bag: Plads[] = [];
  /** Kører toget? Et tryk stopper og starter det. */
  koerer = true;
  /** Sekunder, toget endnu holder ved en ende. */
  holder = 0;
  /** Er lokomotivet forrest? Efter en ende skubber det vognene tilbage. */
  lokoForrest = true;
  /** Lokomotivet og vognene i alt (mindst 1). */
  readonly antal: number;
  /** Fart i tern pr. sekund. */
  fart = FART;
  /** Togets type i kataloget (core/togtyper.ts). */
  type = 'brio';
  /** Sekunder, toget endnu holder ved en station. */
  vedStation = 0;

  constructor(front: Plads, bag: Plads[] = [], antal = VOGNE) {
    this.front = { ...front };
    this.bag = bag.map((p) => ({ ...p }));
    this.antal = Math.max(1, Math.round(antal));
  }

  /** Hele togets længde, fra forreste til bageste kant. */
  get laengde(): number {
    return 2 * NAESE + (this.antal - 1) * AFSTAND;
  }

  /** Sæt toget (lokomotiv og vogne, `antal` i alt) på sporet med midten på ternet (k, r). Null, hvis der intet spor er. */
  static paa(spor: Spor, k: number, r: number, antal = VOGNE): Tog | null {
    const sider = spor.sider(k, r);
    if (sider.length === 0) return null;
    const ind = sider[0];
    const midt: Plads = { k, r, ind, ud: spor.udgang(k, r, ind), t: 0.5 };
    const L = 2 * NAESE + (Math.max(1, Math.round(antal)) - 1) * AFSTAND;
    // Bagud et halvt tog, og husk ternene. Er sporet kort, står vognene tæt bag lokomotivet.
    const bagud: Plads[] = [];
    const bagerst = koer(spor, vend(midt), L / 2, (p) => bagud.push(p)).p;
    const bag = [vend(bagerst), ...bagud.slice(1).reverse().map(vend)];
    const tog = new Tog(midt, bagud.length > 0 ? bag : [], antal);
    if (bagud.length === 0) tog.front = vend(bagerst);
    // Og så et halvt tog frem.
    tog.koerFrem(spor, bagud.length > 0 ? L / 2 : L);
    tog.holder = 0;
    return tog;
  }

  /** Kør frem og husk de tern, toget kører ud af. Giver, hvad der var tilbage, da sporet sluttede. */
  private koerFrem(spor: Spor, afstand: number): number {
    const { p, rest } = koer(spor, this.front, afstand, (x) => this.bag.push(x));
    this.front = p;
    this.trim(spor);
    return rest;
  }

  /** Glem de tern bag toget, som det ikke længere står på. */
  private trim(spor: Spor): void {
    let d = this.front.t * laengde(spor, this.front);
    let i = this.bag.length - 1;
    while (i >= 0 && d < this.laengde) {
      d += laengde(spor, this.bag[i]);
      i--;
    }
    if (i >= 0) this.bag.splice(0, i + 1);
  }

  /** Stedet `d` bag næsen (vendt fremad), og hvilket tern i [...bag, front] det ligger i. */
  private bagud(spor: Spor, d: number): { p: Plads; i: number } {
    let i = this.bag.length;
    let p = this.front;
    let rest = d;
    for (;;) {
      const l = laengde(spor, p);
      if (rest <= p.t * l + 1e-12) return { p: { ...p, t: Math.max(0, p.t - rest / l) }, i };
      rest -= p.t * l;
      if (i === 0) return { p: { ...p, t: 0 }, i };
      i--;
      p = { ...this.bag[i], t: 1 };
    }
  }

  /** Midten af hver vogn, forrest først. Vognene følger efter på samme vej (og står tæt ved en ende). */
  vogne(spor: Spor): Plads[] {
    const ud: Plads[] = [];
    for (let i = 0; i < this.antal; i++) ud.push(this.bagud(spor, NAESE + i * AFSTAND).p);
    return ud;
  }

  /** Nummeret på lokomotivet i vogne(). */
  get loko(): number {
    return this.lokoForrest ? 0 : this.antal - 1;
  }

  /** Står hele toget på sporet? */
  paaSporet(spor: Spor): boolean {
    const alle = [...this.bag, this.front];
    return alle.every((p, i) => {
      if (!spor.rute(p.k, p.r, p.ind, p.ud)) return false;
      const n = alle[i + 1];
      return !n || (spor.har(p.k, p.r, p.ud) && spor.har(n.k, n.r, n.ind));
    });
  }

  /**
   * Sporet er ændret fra `foer` til `nyt`. Ligger sporet under hele toget der stadig, flyttes toget over på det nye
   * spor på samme sted (stykket under lokomotivets næse og under den bageste ende kan være blevet til et sving, en
   * ende eller et sporskifte), og giver true. Er noget af sporet under toget væk, giver det false, og toget skal
   * løftes af.
   */
  tilpas(nyt: Spor, foer: Spor): boolean {
    const alle = [...this.bag, this.front];
    const L = alle.length;
    for (let i = 0; i < L; i++) {
      const p = alle[i];
      if (!nyt.harSpor(p.k, p.r)) return false;
      const n = alle[i + 1];
      if (n && !(nyt.har(p.k, p.r, p.ud) && nyt.har(n.k, n.r, n.ind))) return false;
      // Toget kører hele vejen gennem ternene i midten: vejen skal være der endnu.
      if (i > 0 && i < L - 1 && !nyt.rute(p.k, p.r, p.ind, p.ud)) return false;
    }
    // Det bageste tern: siden mod næsen er der. Er vejen ændret, findes den vej, et tog derfra ville køre baglæns.
    if (L > 1) {
      const b = alle[0];
      if (!nyt.rute(b.k, b.r, b.ind, b.ud)) {
        const tilUd = helLaengde(foer, b) - fraInd(foer, b);
        const ny: Plads = { ...b, ind: nyt.udgang(b.k, b.r, b.ud), t: 0 };
        this.bag[0] = medFraInd(nyt, ny, helLaengde(nyt, ny) - tilUd);
      }
    }
    // Front-ternet: samme side ind (hvis den er der), og samme afstand ind i ternet, så toget ikke hopper.
    const f = this.front;
    const ind = L > 1 || nyt.har(f.k, f.r, f.ind) ? f.ind : nyt.sider(f.k, f.r)[0];
    const ud = nyt.rute(f.k, f.r, ind, f.ud) ? f.ud : nyt.udgang(f.k, f.r, ind);
    const ny = medFraInd(nyt, { k: f.k, r: f.r, ind, ud, t: 0 }, fraInd(foer, f));
    this.front = ny;
    // Er sporet forlænget foran et tog, der holder ved enden, kører det videre i stedet for at vende.
    if (this.holder > 0 && nyt.har(ny.k, ny.r, ny.ud) && nyt.har(ny.k + DK[ny.ud], ny.r + DR[ny.ud], modsat(ny.ud))) this.holder = 0;
    return this.paaSporet(nyt);
  }

  /** Tryk på toget: det stopper, eller kører videre. */
  tryk(): void {
    this.koerer = !this.koerer;
  }

  /** Midten af toget (den midterste vogn). */
  midte(spor: Spor): Plads {
    return this.bagud(spor, this.laengde / 2).p;
  }

  /**
   * Tiden går `dt` sekunder. `station` siger, om der er en station på et tern: kører togets midte forbi midten af
   * det tern, holder toget dér et stykke tid (STATIONSHOLD), og ternet gives tilbage. Ellers null.
   */
  opdater(spor: Spor, dt: number, station?: (k: number, r: number) => boolean): [number, number] | null {
    if (!this.koerer || dt <= 0) return null;
    if (this.vedStation > 0) {
      this.vedStation = Math.max(0, this.vedStation - dt);
      return null;
    }
    const foer = station && this.holder <= 0 ? this.midte(spor) : null;
    this.opdaterKoersel(spor, dt);
    if (!station || !foer) return null;
    if (this.holder > 0) {
      // Toget er nået til en ende. Står det ved en station (en station tæt ved enden), holder det dér.
      const t = [...this.bag, this.front].find((p) => station(p.k, p.r));
      if (!t) return null;
      this.vedStation = STATIONSHOLD;
      return [t.k, t.r];
    }
    const efter = this.midte(spor);
    const sammeTern = foer.k === efter.k && foer.r === efter.r;
    let ved: [number, number] | null = null;
    if (sammeTern) {
      if (foer.t < 0.5 && efter.t >= 0.5 && station(efter.k, efter.r)) ved = [efter.k, efter.r];
    } else if (efter.t >= 0.5 && station(efter.k, efter.r)) ved = [efter.k, efter.r];
    else if (foer.t < 0.5 && station(foer.k, foer.r)) ved = [foer.k, foer.r];
    if (ved) this.vedStation = STATIONSHOLD;
    return ved;
  }

  private opdaterKoersel(spor: Spor, dt: number): void {
    if (this.holder > 0) {
      this.holder -= dt;
      if (this.holder <= 0) {
        // Kør tilbage: den bageste kant bliver forrest, og ternene under toget vendes.
        const alle = [...this.bag, this.front];
        const { p, i } = this.bagud(spor, this.laengde);
        this.bag = alle.slice(i + 1).reverse().map(vend);
        this.front = vend(p);
        this.lokoForrest = !this.lokoForrest;
        this.holder = 0;
      }
      return;
    }
    if (this.koerFrem(spor, this.fart * dt) > 0) this.holder = HOLD;
  }
}
