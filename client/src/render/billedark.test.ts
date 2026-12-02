// Kopieret fra age-of-stjaer @ 5732eca
/**
 * Den endelige grafik i indholdets mapper (content/<slags>/<ting>/grafik/*.svg) følger reglerne,
 * så den kan samles på billedarket og lægges rigtigt på kortet.
 */
import { describe, expect, it } from 'vitest';
import { alleVektorer, laesVektor } from './billedark';
import { MAKS_ARK, pak, SKALA } from './tegninger';

const vektorer = alleVektorer();
const fra = (slags: string) => vektorer.filter((v) => v.navn.startsWith(slags + '/'));
const ting = (slags: string) => [...new Set(fra(slags).map((v) => v.navn.split('/')[1]))];

describe('Vektortegningerne', () => {
  it('skovens landskab er med', () => {
    expect(ting('landskaber')).toContain('skoven');
  });

  it.each(vektorer.map((v) => [v.navn, v] as const))('%s er en ren tegning uden noget udefra', (_navn, v) => {
    expect(v.navn).toMatch(/^(landskaber|tog)\/[a-z0-9-]+\/[a-z0-9-]+$/);
    // Kun vektorer: ingen scripts, billeder, links, indlejret CSS eller noget, der hentes udefra (streng CSP).
    expect(v.svg).not.toMatch(/<script|<image|<foreignObject|<style|\shref=|xlink:|\sstyle=|url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
    expect(v.bredde).toBeLessThanOrEqual(400);
    expect(v.hoejde).toBeLessThanOrEqual(400);
  });

  it('afviser en tegning uden viewBox', () => {
    expect(() => laesVektor('x', '<svg width="10" height="10"></svg>')).toThrow(/viewBox/);
    expect(laesVektor('x', '<svg viewBox="-5 -10 20 30"></svg>')).toMatchObject({ venstre: -5, top: -10, bredde: 20, hoejde: 30 });
  });

  it('skoven har jord til græs, skov og vand', () => {
    const filer = new Set(fra('landskaber/skoven').map((v) => v.navn.split('/')[2]));
    for (const t of ['graes', 'skov', 'vand', 'bjerg']) {
      expect(filer).toContain(`jord-${t}-0`);
      expect(filer).toContain(`jord-${t}-1`);
    }
  });
});

describe('billedarkene', () => {
  const boks = (w: number, h: number): [number, number, number, number] => [-w / 2, -h, w / 2, 0];

  it('lægger tegningerne på flere ark, når ét ikke er nok, og intet går ud over kanten', () => {
    const liste = Array.from({ length: 200 }, (_, i) => ({ navn: `figurer/x/${i}`, boks: boks(100, 100) }));
    const { rammer, hoejder } = pak(liste, 'ark-1', (i) => `ark-${i + 1}`);
    expect(rammer).toHaveLength(200);
    const ark = [...new Set(rammer.map((r) => r.ark))];
    expect(ark.length).toBeGreaterThan(1);
    expect(ark[0]).toBe('ark-1');
    for (const r of rammer) {
      expect(r.x + r.w).toBeLessThanOrEqual(MAKS_ARK);
      expect(r.y + r.h).toBeLessThanOrEqual(MAKS_ARK);
      expect(r.w).toBe(100 * SKALA);
      expect(r.ax).toBe(50 * SKALA);
      expect(r.ay).toBe(100 * SKALA);
    }
    for (const h of hoejder.values()) expect(h).toBeLessThanOrEqual(MAKS_ARK);
    // ingen to rammer på samme ark overlapper
    for (const a of rammer) {
      for (const b of rammer) {
        if (a === b || a.ark !== b.ark) continue;
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
    }
  });

  it('melder fejl, hvis landskabet ikke kan være på ét ark', () => {
    const liste = Array.from({ length: 200 }, (_, i) => ({ navn: `landskaber/x/${i}`, boks: boks(100, 100) }));
    expect(() =>
      pak(liste, 'ark', () => {
        throw new Error('for stort');
      }),
    ).toThrow(/for stort/);
  });
});
