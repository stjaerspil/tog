// Fase 2: byer, stationer og passagerer.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, spilNu, stroeg, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size, page0) {
  const s = page0 ?? (await open(browser, size, '/'));
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return { ...s, f: await fingre(s.page) };
}

const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);
const pas = (page) => page.evaluate(() => window.tog.passagerer());
const spol = (page, sek) => page.evaluate((s) => window.tog.spol(s), sek);
const lyde = (page) => page.evaluate(() => window.tog.lyde());

/** Et lige spor i række 16 forbi den røde by (16-17, 13-14) og den blå by (32-33, 18-19). */
const LINJE = [[14, 16], [33, 16]];

describe('byer og stationer', () => {
  it('stationer bygges ved byerne, og toget kører passagerer fra by til by', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      const p0 = await pas(page);
      assert.equal(p0.byer.length, 3, 'tre byer');
      assert.deepEqual(p0.stationer, []);
      await page.evaluate(() => {
        window.tog.zoom(1);
        window.tog.kig(24, 16);
      });
      await page.waitForTimeout(200);
      await byg(page, await ternPaaSiden(page, LINJE));
      assert.equal((await spilNu(page)).spor.length, 20);

      // Station-knappen viser felterne ved byerne, og et tryk på sporet tæt ved en by bygger dens station.
      await trykPaaKnap(page, f, 'station');
      await screenshot(page, 'stationer-felter-ipad');
      await trykPaaTern(page, f, 24, 16); // for langt fra byerne: nej
      assert.deepEqual((await pas(page)).stationer, []);
      assert.ok((await lyde(page)).includes('forkert'));
      await trykPaaTern(page, f, 17, 16);
      await trykPaaTern(page, f, 32, 16);
      assert.deepEqual((await pas(page)).stationer, [{ by: 0, k: 17, r: 16 }, { by: 1, k: 32, r: 16 }]);
      assert.ok((await lyde(page)).includes('station'));

      // Passagerer kommer og venter med en ballon i farven på den by, de skal til.
      await spol(page, 8);
      let p = await pas(page);
      assert.ok(p.ventende[0].length >= 2 && p.ventende[0].every((til) => til === 1), JSON.stringify(p.ventende));
      assert.ok(p.ventende[1].length >= 2 && p.ventende[1].every((til) => til === 0));
      await page.waitForTimeout(150);
      await screenshot(page, 'stationer-ventende-ipad');

      // Toget kører til en station, holder, og passagererne stiger på.
      await trykPaaKnap(page, f, 'tog');
      await trykPaaTern(page, f, 24, 16);
      let n = 0;
      while ((await pas(page)).iToget.length === 0 && n++ < 40) await spol(page, 0.5);
      p = await pas(page);
      assert.ok(p.iToget.length > 0, 'passagerer i toget');
      assert.ok(p.vedStation, 'toget holder ved stationen');
      assert.ok((await lyde(page)).includes('paa'));
      await page.waitForTimeout(150);
      await screenshot(page, 'stationer-paa-ipad');

      // Ved den anden by står de af, går ind i byen med et hjerte, og fanfaren lyder.
      n = 0;
      while ((await pas(page)).leveret === 0 && n++ < 160) await spol(page, 0.25);
      p = await pas(page);
      assert.ok(p.leveret > 0, 'passagerer er kommet frem');
      assert.ok(p.paaVej > 0, 'de går ind i byen');
      assert.ok((await lyde(page)).includes('frem'));
      await spol(page, 0.4);
      await page.waitForTimeout(150);
      await screenshot(page, 'stationer-frem-ipad');

      // Toget bliver ved: efter et stykke tid er flere kommet frem begge veje.
      const foer = p.leveret;
      await spol(page, 40);
      assert.ok((await pas(page)).leveret > foer);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('sporet kan ikke gå gennem en by, stationen forsvinder med sporet, og stationerne huskes', async () => {
    const s = await spillet('ipad');
    const { page, f } = s;
    try {
      await page.evaluate(() => {
        window.tog.zoom(1);
        window.tog.kig(24, 16);
      });
      await page.waitForTimeout(200);
      // En streg ind i den røde by stopper ved husene.
      await stroeg(page, await ternPaaSiden(page, [[21, 14], [14, 14]]));
      const l = (await spilNu(page)).linje;
      assert.equal(l.ok, 4, JSON.stringify(l));
      await trykPaaKnap(page, f, 'hammer');

      await byg(page, await ternPaaSiden(page, LINJE));
      assert.ok(await page.evaluate(() => window.tog.saetStation(17, 16)));
      assert.ok(await page.evaluate(() => window.tog.saetStation(32, 16)));
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.equal((await pas(page)).stationer.length, 2, 'stationerne er der efter genindlæsning');

      // Viskes sporet under den røde station ud, er den væk.
      await page.evaluate(() => {
        window.tog.zoom(1);
        window.tog.kig(24, 16);
      });
      await page.waitForTimeout(200);
      await trykPaaKnap(page, f, 'visk');
      await stroeg(page, await ternPaaSiden(page, [[17, 15.6], [17, 16.4]]));
      assert.deepEqual((await pas(page)).stationer, [{ by: 1, k: 32, r: 16 }]);
      assert.deepEqual(s.errors, []);
    } finally {
      await s.context.close();
    }
  });
});
