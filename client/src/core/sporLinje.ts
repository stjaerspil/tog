/**
 * Et spor lægges som en lige streg (Martins ønske 3/12): fingeren sættes ned, og fra det tern til fingeren vises et
 * spøgelsesspor, låst vandret eller lodret efter den retning, fingeren mest peger. Først hammeren bygger det.
 *
 * Sving, sporskifter og krydsninger opstår af sig selv, når en ny streg starter (eller ender) på et spor, der ligger:
 * ved en ende bliver det et sving, midt på et spor et sporskifte, lige over et spor en krydsning. Det er reglerne i
 * `SporTraek`, som stregen lægges med. Ingen Phaser og intet DOM her.
 */
import { DK, DR, Spor, SporTraek, type Side, type Tern } from './spor';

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

/** Retningen fra start mod fingeren (i ternenes tal), låst vandret eller lodret. Null, mens fingeren er i ternet. */
export function retning(a: Tern, b: { x: number; y: number }): Side | null {
  const dk = b.x - a[0];
  const dr = b.y - a[1];
  if (Math.abs(dk) < 0.5 && Math.abs(dr) < 0.5) return null;
  if (Math.abs(dk) >= Math.abs(dr)) return dk > 0 ? 1 : 3;
  return dr > 0 ? 2 : 0;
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
): SporLinje {
  const s = retning(a, b);
  const tern: Tern[] = [a];
  if (s !== null) {
    const n = Math.round(s % 2 === 1 ? Math.abs(b.x - a[0]) : Math.abs(b.y - a[1]));
    for (let i = 1; i <= n; i++) {
      const t: Tern = [a[0] + DK[s] * i, a[1] + DR[s] * i];
      if (!foer.indenfor(t[0], t[1])) break;
      tern.push(t);
    }
  }
  const traek = new SporTraek(foer, kanLigge, kanSkifte);
  if (!traek.start(a[0], a[1])) return { tern, ok: 0, spor: foer };
  let ok = 1;
  for (const [k, r] of tern.slice(1)) {
    if (traek.til(k, r) !== 'spor') break;
    ok++;
  }
  return { tern, ok, spor: ok >= 2 ? traek.slut() : foer };
}
