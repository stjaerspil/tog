import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, stroeg, trykPaaKnap } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return { ...s, f: await fingre(s.page) };
}

const tilstand = (page) => page.evaluate(() => window.tog.spil());
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);
const sider = (net, k, r) => (net.find((t) => t[0] === k && t[1] === r)?.[2] ?? 0) & 0xff;
const B = { N: 1, NOE: 2, OE: 4, SOE: 8, S: 16, SV: 32, V: 64, NV: 128 };
/** En rundbane rundt om rektanglet (20, 20) - (27, 25). */
const RING = [[20, 20], [27, 20], [27, 25], [20, 25], [20, 20]];

describe('veje med trafik', () => {
  it('veje tegnes med streg og hammer, giver kryds og overkørsler, og trafikken kører', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(23, 22));
      await byg(page, await ternPaaSiden(page, RING));
      await trykPaaKnap(page, f, 'vej');
      // En vej lige hen over rundbanen: to overkørsler.
      await stroeg(page, await ternPaaSiden(page, [[23, 16], [23, 29]]));
      let s = await tilstand(page);
      assert.equal(s.linje.net, 'vej');
      assert.equal(s.linje.ok, 14);
      await page.locator('[data-knap="hammer"]').waitFor({ state: 'visible', timeout: 5000 });
      await screenshot(page, 'vej-ipad-spoegelse');
      await trykPaaKnap(page, f, 'hammer');
      s = await tilstand(page);
      assert.equal(s.vej.length, 14);
      assert.equal(s.spor.length, 24, 'sporet er der endnu');
      assert.deepEqual(s.overkoersler.map(({ k, r }) => [k, r]).sort(), [[23, 20], [23, 25]]);
      // En sidevej fra midt på vejen: et T-kryds, ingen sporskifter.
      await byg(page, await ternPaaSiden(page, [[23, 22], [16, 22]]));
      s = await tilstand(page);
      assert.equal(sider(s.vej, 23, 22), B.N | B.S | B.V, 'T-kryds');
      assert.equal(s.overkoersler.length, 3, 'sidevejen krydser sporet i (20, 22)');
      assert.equal(s.skifter.length, 0);
      // En vej, der ender på sporet, stopper før det.
      await stroeg(page, await ternPaaSiden(page, [[25, 17], [25, 20]]));
      s = await tilstand(page);
      assert.equal(s.linje.ok, 3);
      await trykPaaKnap(page, f, 'hammer');
      s = await tilstand(page);
      assert.ok(s.koeretoejer.length >= 3, `trafik: ${s.koeretoejer.length}`);
      await page.waitForTimeout(1500);
      const foer = (await tilstand(page)).koeretoejer.map((b) => [b.x, b.y]);
      await page.evaluate(() => window.tog.spol(2));
      const efter = (await tilstand(page)).koeretoejer.map((b) => [b.x, b.y]);
      assert.ok(efter.some((p, i) => Math.hypot(p[0] - foer[i][0], p[1] - foer[i][1]) > 0.5), 'køretøjerne kører');
      await screenshot(page, 'vej-ipad-trafik');

      // Toget kommer: bommene går ned, klokken ringer.
      assert.ok(await page.evaluate(() => window.tog.saetTog(21, 20)));
      let lukket = false;
      for (let i = 0; i < 30 && !lukket; i++) {
        await page.evaluate(() => window.tog.spol(0.3));
        lukket = (await tilstand(page)).overkoersler.some((o) => o.nede === 1);
      }
      assert.ok(lukket, 'bommene går helt ned');
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('klokke'));
      await screenshot(page, 'vej-ipad-bomme-nede');

      // Et tryk på et køretøj dytter.
      await trykPaaKnap(page, f, 'vej');
      // Helst et, der holder stille (ved bommene), så det ikke kører væk, mens fingeren er på vej.
      const alle = (await tilstand(page)).koeretoejer;
      const b = alle.find((x) => x.holder) ?? alle[0];
      const p = await page.evaluate(({ x, y }) => window.tog.sted(x, y), b);
      await f.tryk(p.x, p.y - 6);
      await page.waitForTimeout(200);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('dyt'));

      // Viskelæderet fjerner både spor og vej.
      await trykPaaKnap(page, f, 'visk');
      await stroeg(page, await ternPaaSiden(page, [[23, 20], [23, 20.4]]));
      s = await tilstand(page);
      assert.ok(!s.vej.some(([k, r]) => k === 23 && r === 20));
      assert.ok(!s.spor.some(([k, r]) => k === 23 && r === 20));
      // Vejen er gemt og ligger der igen efter genindlæsning.
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      s = await tilstand(page);
      assert.equal(s.vej.length, 14 + 7 + 3 - 1);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('telefon på højkant: alle fire værktøjer kan ses og er mindst 64 punkter', async () => {
    const { context, page, errors } = await open(browser, 'telefon', '/', async () => {});
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      const knapper = await page.locator('.vaerktoej [data-knap]').all();
      assert.equal(knapper.length, 4);
      for (const k of knapper) {
        const b = await k.boundingBox();
        assert.ok(b.width >= 63.5 && b.x + b.width <= 390, `${await k.getAttribute('data-knap')}: ${b.x} ${b.width}`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
