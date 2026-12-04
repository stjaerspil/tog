import { describe, expect, it } from 'vitest';
import { FART } from './tog';
import { Lydbillede, MAKS_TOG_LYD, naerhed, retning, TUNNEL_DAEMP, zoomStyrke, type Lydkilde, type Udsyn } from './lydbillede';

const midt: Lydkilde = { id: 1, fart: FART, sx: 0.5, sy: 0.5, iTunnel: false };
const eng: Udsyn = { zoom: 1.5, groen: 0.8, vand: 0 };
/** Kør lydbilledet i `sek` sekunder i små trin og saml lydene. */
function koer(b: Lydbillede, sek: number, kilder: Lydkilde[], udsyn = eng) {
  const alle = [];
  let sidst = null;
  for (let t = 0; t < sek - 1e-9; t += 0.05) {
    sidst = b.tik(0.05, kilder, udsyn);
    alle.push(...sidst.haendelser);
  }
  return { alle, sidst: sidst! };
}

describe('lydbilledet', () => {
  it('et kørende tog tøffer to gange pr. tern, skiftevis stærk og svag, og klik-klakker ved hvert tern', () => {
    const { alle } = koer(new Lydbillede(() => 0.99), 10, [midt], { ...eng, groen: 0 });
    const toef = alle.filter((h) => h.lyd === 'toef' || h.lyd === 'toef2');
    expect(toef.length).toBeGreaterThanOrEqual(Math.floor(FART * 10 * 2) - 1);
    expect(toef.length).toBeLessThanOrEqual(Math.ceil(FART * 10 * 2) + 1);
    for (let i = 1; i < toef.length; i++) expect(toef[i].lyd).not.toBe(toef[i - 1].lyd);
    const skinne = alle.filter((h) => h.lyd === 'skinne');
    expect(skinne.length).toBeGreaterThanOrEqual(Math.floor(FART * 10) - 1);
  });

  it('et tog, der holder stille, tøffer ikke, og damp siver ud, når det stopper', () => {
    const b = new Lydbillede(() => 0.99);
    koer(b, 1, [midt]);
    const { alle } = koer(b, 3, [{ ...midt, fart: 0 }], { ...eng, groen: 0 });
    expect(alle.map((h) => h.lyd)).toEqual(['damp']);
  });

  it('lyden kommer fra der, hvor toget er, og bliver svag langt uden for skærmen', () => {
    expect(retning(0)).toBeLessThan(0);
    expect(retning(1)).toBeGreaterThan(0);
    expect(retning(0.5)).toBe(0);
    expect(Math.abs(retning(-5))).toBeLessThan(1);
    expect(naerhed(0.3, 0.7)).toBe(1);
    expect(naerhed(1.2, 0.5)).toBeGreaterThan(0);
    expect(naerhed(1.2, 0.5)).toBeLessThan(1);
    expect(naerhed(3, 3)).toBe(0);
    const { alle } = koer(new Lydbillede(() => 0.99), 5, [{ ...midt, sx: 4, sy: 4 }], { ...eng, groen: 0 });
    expect(alle).toEqual([]);
    const venstre = koer(new Lydbillede(() => 0.99), 2, [{ ...midt, sx: 0.05 }]).alle.find((h) => h.lyd === 'toef2');
    expect(venstre!.pan).toBeLessThan(0);
  });

  it('zoomes der ud, bliver lyden svagere, men forsvinder ikke', () => {
    expect(zoomStyrke(1.5)).toBe(1);
    expect(zoomStyrke(0.3)).toBeLessThan(zoomStyrke(1));
    expect(zoomStyrke(0.01)).toBeGreaterThan(0);
    const ind = koer(new Lydbillede(() => 0.99), 2, [midt]).alle.find((h) => h.lyd === 'toef2')!;
    const ud = koer(new Lydbillede(() => 0.99), 2, [midt], { ...eng, zoom: 0.4 }).alle.find((h) => h.lyd === 'toef2')!;
    expect(ud.styrke).toBeLessThan(ind.styrke);
  });

  it('i tunnelen er toget dæmpet, og det fløjter, når det kører ind', () => {
    const b = new Lydbillede(() => 0.99);
    koer(b, 1, [midt]);
    const { alle } = koer(b, 2, [{ ...midt, iTunnel: true }], { ...eng, groen: 0 });
    expect(alle.filter((h) => h.lyd === 'floejt')).toHaveLength(1);
    const toef = alle.filter((h) => h.lyd.startsWith('toef'));
    expect(toef.length).toBeGreaterThan(0);
    for (const h of toef) expect(h.daemp).toBe(TUNNEL_DAEMP);
  });

  it('fugle synger af og til, hvor der er græs og skov, men ikke over vand', () => {
    const fugle = (u: Udsyn) => koer(new Lydbillede(() => 0.4), 60, [], u).alle.filter((h) => ['fugl', 'fugl2', 'goeg'].includes(h.lyd));
    const paaEngen = fugle(eng);
    expect(paaEngen.length).toBeGreaterThanOrEqual(60 / 9);
    expect(paaEngen.length).toBeLessThanOrEqual(60 / 3 + 1);
    expect(fugle({ zoom: 1.5, groen: 0, vand: 1 })).toEqual([]);
  });

  it('vand risler kun, hvor der er vand på skærmen, og vinden suser altid lidt', () => {
    const b = new Lydbillede(() => 0.99);
    expect(b.tik(0.05, [], { ...eng, vand: 0 }).vand).toBe(0);
    expect(b.tik(0.05, [], { ...eng, vand: 0.3 }).vand).toBeGreaterThan(0.5);
    expect(b.tik(0.05, [], eng).vind).toBeGreaterThan(0);
    expect(b.tik(0.05, [], eng).vind).toBeLessThanOrEqual(1);
  });

  it('glemmer tog, der er taget af sporet, og flere tog tøffer hver for sig', () => {
    const b = new Lydbillede(() => 0.99);
    const to = koer(b, 4, [midt, { ...midt, id: 2, sx: 0.9 }], { ...eng, groen: 0 }).alle.filter((h) => h.lyd.startsWith('toef'));
    expect(to.some((h) => h.pan > 0)).toBe(true);
    expect(to.some((h) => h.pan === 0)).toBe(true);
    // Toget er væk: intet damp eller tøf bagefter.
    expect(koer(b, 2, [], { ...eng, groen: 0 }).alle).toEqual([]);
  });

  it('med mange tog tøffer kun de nærmeste, så lyden ikke hakker på et stort kort', () => {
    // 8 tog: et midt på skærmen, resten længere og længere ude til siden.
    const otte = Array.from({ length: 8 }, (_, i) => ({ ...midt, id: i + 1, sx: 0.5 + i * 0.12 }));
    const { alle } = koer(new Lydbillede(() => 0.99), 4, otte, { ...eng, groen: 0 });
    const toef = alle.filter((h) => h.lyd.startsWith('toef'));
    const en = koer(new Lydbillede(() => 0.99), 4, [midt], { ...eng, groen: 0 }).alle.filter((h) => h.lyd.startsWith('toef'));
    expect(toef.length).toBeLessThanOrEqual(en.length * MAKS_TOG_LYD);
    // Lydene kommer fra de nærmeste tog (lidt til højre), ikke fra dem langt ude.
    expect(Math.max(...toef.map((h) => h.pan))).toBeLessThanOrEqual(retning(0.5 + (MAKS_TOG_LYD - 1) * 0.12) + 1e-9);
    // Toget, der holder stille, tæller ikke med blandt de tre.
    const holder = [{ ...midt, id: 9, fart: 0 }, ...otte];
    const h = koer(new Lydbillede(() => 0.99), 4, holder, { ...eng, groen: 0 }).alle.filter((x) => x.lyd.startsWith('toef'));
    expect(h.length).toBe(toef.length);
  });
});
