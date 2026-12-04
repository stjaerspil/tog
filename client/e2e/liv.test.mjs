import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fingre, launch, open, screenshot, stroeg, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size, foer) {
  const s = await open(browser, size, '/', foer);
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return { ...s, f: await fingre(s.page) };
}

const liv = (page) => page.evaluate(() => window.tog.liv());
const spol = (page, s) => page.evaluate((s) => window.tog.spol(s), s);
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

describe('liv på kortet', () => {
  it('dyr på engen, både på søen, en landingsbane med fly, og viskelæderet fjerner dem', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(31, 17));
      await trykPaaKnap(page, f, 'liv');
      // Skuffen: ni billeder, alle mindst 64 punkter.
      const valg = await page.locator('.skuffe [data-knap]:visible').all();
      assert.equal(valg.length, 9);
      for (const k of valg) {
        const b = await k.boundingBox();
        assert.ok(b.width >= 64 && b.height >= 64, `${await k.getAttribute('data-knap')}: ${b.width}`);
      }
      // Dyr på engen.
      for (const [slags, k, r] of [['ko', 27, 18], ['hest', 28, 20], ['faar', 26, 21], ['gris', 30, 21], ['hoene', 29, 18]]) {
        await trykPaaKnap(page, f, `liv-${slags}`);
        await trykPaaTern(page, f, k, r);
      }
      // En ko kan ikke stå på vandet.
      await trykPaaKnap(page, f, 'liv-ko');
      await trykPaaTern(page, f, 36, 14);
      // Både og en and på søen. En båd kan ikke sejle på engen.
      for (const [slags, k, r] of [['sejlbaad', 36, 14], ['motorbaad', 38, 15], ['and', 34, 13], ['sejlbaad', 26, 18]]) {
        await trykPaaKnap(page, f, `liv-${slags}`);
        await trykPaaTern(page, f, k, r);
      }
      let s = await liv(page);
      assert.deepEqual(s.vaesner.map((v) => v.slags), ['ko', 'hest', 'faar', 'gris', 'hoene', 'sejlbaad', 'motorbaad', 'and']);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('mu'), 'koen siger muh');
      const foer = s.vaesner.map((v) => [v.x, v.y]);
      await spol(page, 6);
      s = await liv(page);
      assert.ok(s.vaesner.filter((v, i) => Math.hypot(v.x - foer[i][0], v.y - foer[i][1]) > 0.2).length >= 4, 'de går og sejler');
      await page.waitForTimeout(500);
      await screenshot(page, 'liv-ipad-dyr-og-baade');

      // En landingsbane på engen: to fly kommer, og et af dem letter.
      await page.evaluate(() => window.tog.kig(24, 30));
      await trykPaaKnap(page, f, 'liv-bane');
      await trykPaaTern(page, f, 24, 30);
      s = await liv(page);
      assert.deepEqual(s.baner, [{ k: 24, r: 30, retning: 'k' }]);
      assert.equal(s.fly.length, 2);
      await spol(page, 9);
      s = await liv(page);
      assert.ok(s.fly.some((fl) => fl.tilstand !== 'parkeret'), 'et fly er ude');
      for (let i = 0; i < 20 && !(await liv(page)).fly.some((fl) => fl.z > 40); i++) await spol(page, 0.5);
      const oppe = (await liv(page)).fly.find((fl) => fl.z > 40);
      if (oppe) await page.evaluate(([x, y]) => window.tog.kig(x, y), [oppe.x - 1, oppe.y - 1]);
      await page.waitForTimeout(150);
      await screenshot(page, 'liv-ipad-fly');
      assert.ok((await liv(page)).fly.some((fl) => fl.z > 40), 'flyet er i luften');

      // Et spor kan ikke lægges hen over landingsbanen.
      await trykPaaKnap(page, f, 'spor');
      await stroeg(page, await ternPaaSiden(page, [[24, 26], [24, 34]]));
      const linje = (await page.evaluate(() => window.tog.spil())).linje;
      assert.equal(linje.ok, 4, 'sporet stopper før landingsbanen');

      // Viskelæderet fjerner landingsbanen og flyene.
      await trykPaaKnap(page, f, 'visk');
      await stroeg(page, await ternPaaSiden(page, [[23, 30], [25, 30]]));
      s = await liv(page);
      assert.equal(s.baner.length, 0);
      assert.equal(s.fly.length, 0);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('dyr og baner gemmes og ligger der igen efter genindlæsning, og skuffen passer på en telefon', async () => {
    const { context, page, errors, f } = await spillet('telefon');
    try {
      await page.evaluate(() => window.tog.kig(26, 22));
      await trykPaaKnap(page, f, 'liv');
      await trykPaaKnap(page, f, 'liv-gris');
      await trykPaaTern(page, f, 26, 22);
      await page.evaluate(() => window.tog.kig(24, 30));
      await trykPaaKnap(page, f, 'liv-bane');
      await trykPaaTern(page, f, 24, 30);
      await screenshot(page, 'liv-telefon-skuffe');
      for (const k of await page.locator('[data-knap]:visible').all()) {
        const b = await k.boundingBox();
        assert.ok(b.y >= 0 && b.y + b.height <= page.viewportSize().height + 1, `${await k.getAttribute('data-knap')} er på skærmen`);
      }
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      const s = await liv(page);
      assert.deepEqual(s.vaesner.map((v) => v.slags), ['gris']);
      assert.equal(s.baner.length, 1);
      // Et tryk på grisen: den siger øf.
      await trykPaaKnap(page, f, 'tog');
      await page.evaluate(() => window.tog.kig(26, 22));
      const p = (await liv(page)).vaesner[0];
      const q = await page.evaluate(([x, y]) => window.tog.sted(x, y), [p.x, p.y]);
      await f.tryk(q.x, q.y - 6);
      await page.waitForTimeout(200);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('oef'), 'grisen siger øf');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
