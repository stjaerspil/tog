/**
 * Lydbilledet: hvad der skal lyde lige nu, ud fra togene og det, der er på skærmen. Ingen Phaser, intet DOM og ingen
 * Web Audio her, kun regning, så det kan testes. ui/lydbillede.ts spiller lydene.
 *
 * - Et damplokomotiv tøffer to gange pr. tern (stærk, svag), og hjulene siger klik-klak ved hver skinnesamling.
 * - Kun de MAKS_TOG_LYD tog nærmest skærmen tøffer og klik-klakker. De andre høres kun, når de fløjter og pustes ud.
 * - Lyden kommer fra der, hvor toget er: til venstre eller højre, svagere uden for skærmen og når man zoomer ud.
 * - Inde i en tunnel er toget dæmpet, og det fløjter, når det kører ind. Når det stopper, siver damp ud.
 * - Naturen: fugle synger af og til, hvor der er græs og skov på skærmen, vinden suser svagt, og vand risler, hvor
 *   der er vand på skærmen.
 */

/** Et tog, som lydbilledet ser det. Skærmens punkt er regnet om til 0-1 (0,0 øverst til venstre). */
export interface Lydkilde {
  id: number | string;
  /** Tern pr. sekund (0, når toget holder stille). */
  fart: number;
  sx: number;
  sy: number;
  /** Er lokomotivet inde i en tunnel? */
  iTunnel: boolean;
}

/** Det, der er på skærmen: kameraets zoom og hvor stor en del af ternene, der er græs/skov og vand. */
export interface Udsyn {
  zoom: number;
  groen: number;
  vand: number;
}

export type BilledLyd = 'toef' | 'toef2' | 'skinne' | 'damp' | 'floejt' | 'fugl' | 'fugl2' | 'goeg';

export interface Haendelse {
  lyd: BilledLyd;
  styrke: number;
  pan: number;
  /** Lavpasfilter i Hz (tunnel). */
  daemp?: number;
}

export interface Lydtrin {
  haendelser: Haendelse[];
  /** Styrken (0-1) af de lyde, der lyder hele tiden. */
  vind: number;
  vand: number;
}

/** Tøf pr. tern. Ved togets fart (1,4 tern i sekundet) er det knap tre tøf i sekundet. */
export const TOEF_PR_TERN = 2;
/** Skinnesamlinger pr. tern. */
export const SKINNER_PR_TERN = 1;
/** Filter for et tog i en tunnel. */
export const TUNNEL_DAEMP = 450;
/**
 * Højst så mange tog tøffer og klik-klakker ad gangen: de nærmeste. Flere lyder ikke af mere (det bliver bare larm),
 * men hver lyd koster, og med mange tog på et stort kort hakkede lyden på en iPad.
 */
export const MAKS_TOG_LYD = 3;
/** Sekunder mellem fuglene (fra og til). */
export const FUGLE_PAUSE: readonly [number, number] = [3, 9];

const klem = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Hvor tæt på skærmen et punkt er: 1 på skærmen, ned til 0 en god bid uden for. */
export function naerhed(sx: number, sy: number): number {
  const ud = Math.hypot(Math.max(0, -sx, sx - 1), Math.max(0, -sy, sy - 1));
  return klem(1 - ud / 0.6, 0, 1);
}

/** Lyden fra venstre (-1) til højre (1). Aldrig helt ude i det ene øre. */
export const retning = (sx: number): number => klem((sx - 0.5) * 1.6, -0.8, 0.8);

/** Zoomes der ud, bliver tog og fugle svagere (man ser dem fra langt væk), men aldrig helt væk. */
export const zoomStyrke = (zoom: number): number => klem(zoom / 1.5, 0.35, 1);

interface TogTilstand {
  toef: number;
  skinne: number;
  koerte: boolean;
  iTunnel: boolean;
}

export class Lydbillede {
  private tog = new Map<number | string, TogTilstand>();
  private tilFugl: number;

  constructor(private readonly rnd: () => number = Math.random) {
    this.tilFugl = this.fuglePause();
  }

  private fuglePause(): number {
    return FUGLE_PAUSE[0] + this.rnd() * (FUGLE_PAUSE[1] - FUGLE_PAUSE[0]);
  }

  /** Tiden går `dt` sekunder. Giver de lyde, der skal spilles nu, og styrken af vind og vand. */
  tik(dt: number, kilder: readonly Lydkilde[], udsyn: Udsyn): Lydtrin {
    const haendelser: Haendelse[] = [];
    const zoom = zoomStyrke(udsyn.zoom);
    const set = new Set<number | string>();
    // De tog, der høres: de MAKS_TOG_LYD stærkeste (nærmest skærmen). Et tog i en tunnel tæller lidt mindre.
    const styrkeAf = (k: Lydkilde) => naerhed(k.sx, k.sy) * (k.iTunnel ? 0.7 : 1);
    const hoeres = new Set(
      [...kilder]
        .filter((k) => k.fart > 0)
        .sort((a, b) => styrkeAf(b) - styrkeAf(a))
        .slice(0, MAKS_TOG_LYD)
        .map((k) => k.id),
    );
    for (const k of kilder) {
      set.add(k.id);
      let t = this.tog.get(k.id);
      // Et nyt tog starter midt imellem, så det første tøf ikke kommer i samme øjeblik, det sættes.
      if (!t) this.tog.set(k.id, (t = { toef: 0.5, skinne: 0.5, koerte: k.fart > 0, iTunnel: k.iTunnel }));
      const styrke = naerhed(k.sx, k.sy) * zoom * (k.iTunnel ? 0.7 : 1);
      const pan = retning(k.sx);
      const daemp = k.iTunnel ? TUNNEL_DAEMP : undefined;
      const lyd = (navn: BilledLyd, s = styrke) => {
        if (s > 0.02) haendelser.push(daemp ? { lyd: navn, styrke: s, pan, daemp } : { lyd: navn, styrke: s, pan });
      };
      if (k.fart > 0 && dt > 0) {
        const foer = t.toef;
        t.toef += k.fart * dt * TOEF_PR_TERN;
        // Højst ét tøf pr. billede, også hvis et billede var langt.
        if (Math.floor(t.toef) > Math.floor(foer) && hoeres.has(k.id)) lyd(Math.floor(t.toef) % 2 === 0 ? 'toef' : 'toef2');
        const s0 = t.skinne;
        t.skinne += k.fart * dt * SKINNER_PR_TERN;
        if (Math.floor(t.skinne) > Math.floor(s0) && hoeres.has(k.id)) lyd('skinne', styrke * 0.8);
      }
      // Toget kører ind i en tunnel: det fløjter (uden dæmpning, så det kan høres udenfor).
      if (k.iTunnel && !t.iTunnel && k.fart > 0 && styrke > 0.02) haendelser.push({ lyd: 'floejt', styrke: styrke / 0.7, pan });
      // Toget stopper: damp siver ud.
      if (t.koerte && k.fart <= 0) lyd('damp');
      t.koerte = k.fart > 0;
      t.iTunnel = k.iTunnel;
    }
    for (const id of [...this.tog.keys()]) if (!set.has(id)) this.tog.delete(id);

    // Fuglene: kun hvor der er græs eller skov, og jo mere, jo tydeligere.
    this.tilFugl -= dt;
    if (this.tilFugl <= 0) {
      this.tilFugl = this.fuglePause();
      const styrke = klem(udsyn.groen * 1.4, 0, 1) * zoom;
      if (styrke > 0.1) {
        const r = this.rnd();
        const lyd: BilledLyd = r < 0.12 ? 'goeg' : r < 0.55 ? 'fugl' : 'fugl2';
        haendelser.push({ lyd, styrke, pan: (this.rnd() * 2 - 1) * 0.7 });
      }
    }
    return {
      haendelser,
      vind: 0.35 + 0.25 * (1 - zoom),
      vand: klem(udsyn.vand * 2.5, 0, 1) * zoom,
    };
  }
}
