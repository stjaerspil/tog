/**
 * Hvad sporet bliver til på hvert slags terræn (fase 5): broer og tunneler kommer af sig selv, når barnet trækker
 * sporet over vand eller ind i et bjerg. Ingen ekstra knapper. Ingen Phaser og intet DOM her.
 */
import type { Kort, Terraen } from './kort';

/** Almindeligt spor på jorden, en bro over vand eller en tunnel gennem et bjerg. Null: her kan der ikke ligge spor. */
export type Sporslags = 'jord' | 'bro' | 'tunnel';

export function sporslags(t: Terraen): Sporslags | null {
  switch (t) {
    case 'graes':
      return 'jord';
    case 'vand':
    case 'vadested':
      return 'bro';
    case 'bjerg':
      return 'tunnel';
    default:
      // Skov, guld og lava: nej.
      return null;
  }
}

/** Kan der ligge spor på ternet? */
export const kanLigge = (kort: Kort) => (k: number, r: number): boolean => kort.indenfor(k, r) && sporslags(kort.hent(k, r)) !== null;

/**
 * Kan ternet være et sporskifte eller en krydsning? Kun på jorden: skiftehåndtaget skal kunne ses og nås, så ikke
 * inde i et bjerg eller ude på en bro.
 */
export const kanSkifte = (kort: Kort) => (k: number, r: number): boolean => kort.indenfor(k, r) && sporslags(kort.hent(k, r)) === 'jord';

/**
 * Kan et skråt spor ligge på ternet? Ikke i et bjerg: en tunnelåbning er en bue i en af bjergets fire sider, ikke i et
 * hjørne.
 */
export const kanSkraa = (kort: Kort) => (k: number, r: number): boolean => kort.indenfor(k, r) && sporslags(kort.hent(k, r)) !== 'tunnel';
