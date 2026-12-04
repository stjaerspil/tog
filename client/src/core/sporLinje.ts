/**
 * Et spor lægges som en lige streg (Martins ønske 3/12): fingeren sættes ned, og fra det tern til fingeren vises et
 * spøgelsesspor, låst til den af de otte retninger (fire lige og fire skrå), der ligger nærmest fingeren, set på
 * skærmen. Først hammeren bygger det.
 *
 * Sving, sporskifter og krydsninger opstår af sig selv, når en ny streg starter (eller ender) på et spor, der ligger:
 * ved en ende bliver det et sving, midt på et spor et sporskifte, lige over et spor en krydsning. Det er reglerne i
 * `SporTraek`, som stregen lægges med. Ingen Phaser og intet DOM her.
 */
import { DK, DR, SIDER, Spor, SporTraek, type Side, type Tern } from './spor';

export interface SporLinje {
  /** Ternene fra start mod fingeren, med start. */
  readonly tern: readonly Tern[];
  /** Hvor mange af ternene (fra start) der kan bygges. Resten er røde: stregen stopper ved første forhindring. */
  readonly ok: number;
  /** Sporet, som det bliver, når hammeren trykkes (det gamle spor, hvis der ikke kan bygges noget). */
  readonly spor: Spor;
}

/** Kan stregen bygges? Den skal have mindst to tern, der kan bygges. */
export const kanBygges = (l: SporLinje): boolean => l.ok >= 2;

/**
 * Et skridt i ternenes tal set på skærmen (det skrå kort): kolonnerne går ned mod højre og rækkerne ned mod venstre,
 * og et tern er dobbelt så bredt som højt. Så er de skrå retninger vandrette og lodrette på skærmen.
 */
const paaSkaermen = (dk: number, dr: number) => ({ x: dk - dr, y: (dk + dr) / 2 });

/**
 * Retningen fra start mod fingeren (i ternenes tal): den af de otte, der ligger nærmest fingeren set på skærmen.
 * Null, mens fingeren er i ternet.
 */
export function retning(a: Tern, b: { x: number; y: number }): Side | null {
  const dk = b.x - a[0];
  const dr = b.y - a[1];
  if (Math.abs(dk) < 0.5 && Math.abs(dr) < 0.5) return null;
  const f = paaSkaermen(dk, dr);
  const fl = Math.hypot(f.x, f.y);
  let bedst: Side = SIDER[0];
  let cos = -2;
  for (const s of SIDER) {
    const v = paaSkaermen(DK[s], DR[s]);
    const c = (v.x * f.x + v.y * f.y) / (Math.hypot(v.x, v.y) * fl);
    if (c > cos) {
      cos = c;
      bedst = s;
    }
  }
  return bedst;
}

/**
 * Stregen fra ternet `a` mod fingeren `b` (i ternenes tal, hvor ternet (k, r) går fra k - 0,5 til k + 0,5).
 * Ternene uden for kortet tæller ikke med.
 */
export function sporLinje(
  foer: Spor,
  a: Tern,
  b: { x: number; y: number },
  kanLigge: (k: number, r: number) => boolean,
  kanSkifte: (k: number, r: number) => boolean = () => true,
  kanSkraa: (k: number, r: number) => boolean = () => true,
): SporLinje {
  const s = retning(a, b);
  const tern: Tern[] = [a];
  if (s !== null) {
    // Så mange skridt, som fingeren er kommet i stregens retning.
    const n = Math.max(0, Math.round(((b.x - a[0]) * DK[s] + (b.y - a[1]) * DR[s]) / (DK[s] * DK[s] + DR[s] * DR[s])));
    for (let i = 1; i <= n; i++) {
      const t: Tern = [a[0] + DK[s] * i, a[1] + DR[s] * i];
      if (!foer.indenfor(t[0], t[1])) break;
      tern.push(t);
    }
  }
  const traek = new SporTraek(foer, kanLigge, kanSkifte, kanSkraa);
  if (!traek.start(a[0], a[1])) return { tern, ok: 0, spor: foer };
  let ok = 1;
  for (const [k, r] of tern.slice(1)) {
    if (traek.til(k, r) !== 'spor') break;
    ok++;
  }
  return { tern, ok, spor: ok >= 2 ? traek.slut() : foer };
}
