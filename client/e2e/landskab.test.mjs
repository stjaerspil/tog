import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, stroeg, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return { ...s, f: await fingre(s.page) };
}

const tilstand = (page) => page.evaluate(() => window.tog.spil());
const terraen = (page, k, r) => page.evaluate(([k, r]) => window.tog.terraen(k, r), [k, r]);
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

/** Mal med landskabets pensel: vælg det, der males, og penslen, og stryg fingeren gennem ternene. */
async function mal(page, f, maling, pensel, sti) {
  await trykPaaKnap(page, f, maling);
  await trykPaaKnap(page, f, `pensel-${pensel}`);
  await stroeg(page, await ternPaaSiden(page, sti));
}

describe('landskab, vejbroer og værktøjslinjen', () => {
  it('værktøjslinjen har fem knapper, og skufferne åbner over dem', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      const knapper = await page.locator('.vaerktoej-knapper [data-knap]').evaluateAll((l) => l.map((b) => b.dataset.knap));
      assert.deepEqual(knapper, ['byg', 'landskab', 'tog', 'liv', 'visk']);
      // Spillet starter med spor-værktøjet: byg-skuffen er åben.
      assert.equal((await tilstand(page)).vaerktoej, 'spor');
      assert.equal(await page.locator('[data-skuffe="byg"]').isVisible(), true);
      await screenshot(page, 'vaerktoej-byg-ipad');
      // Vej vælges i skuffen, og byg-knappen husker det.
      await trykPaaKnap(page, f, 'vej');
      assert.equal((await tilstand(page)).vaerktoej, 'vej');
      await trykPaaKnap(page, f, 'tog');
      assert.equal(await page.locator('[data-skuffe="byg"]').isVisible(), false);
      await trykPaaKnap(page, f, 'byg');
      assert.equal((await tilstand(page)).vaerktoej, 'vej');
      // Et tryk mere på byg: intet er valgt.
      await trykPaaKnap(page, f, 'byg');
      assert.equal((await tilstand(page)).vaerktoej, null);
      // Landskab-skuffen: skov, sø, bjerg, græs og tre pensler, alle mindst 64 punkter.
      await trykPaaKnap(page, f, 'landskab');
      assert.equal((await tilstand(page)).vaerktoej, 'landskab');
      for (const navn of ['skov', 'vand', 'bjerg', 'graes', 'pensel-1', 'pensel-2', 'pensel-3']) {
        const b = await page.locator(`[data-knap="${navn}"]`).boundingBox();
        assert.ok(b && b.width >= 63.5 && b.height >= 63.5, `${navn} er mindst 64 punkter`);
      }
      await trykPaaKnap(page, f, 'bjerg');
      await trykPaaKnap(page, f, 'pensel-3');
      const s = await tilstand(page);
      assert.deepEqual([s.maling, s.pensel], ['bjerg', 3]);
      await screenshot(page, 'vaerktoej-landskab-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('mal bjerge, skov og søer, og læg veje gennem bjerget og over vandet', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await page.evaluate(() => {
        window.tog.zoom(0.8);
        window.tog.kig(27, 25);
      });
      await trykPaaKnap(page, f, 'landskab');
      // En stor bjerggruppe (højest i midten), en smal sø og en bred sø.
      await mal(page, f, 'bjerg', 3, [[22, 19], [28, 19]]);
      await mal(page, f, 'bjerg', 3, [[22, 22], [28, 22]]);
      assert.equal(await terraen(page, 25, 21), 'bjerg');
      assert.equal(await terraen(page, 21, 18), 'bjerg');
      await mal(page, f, 'vand', 3, [[32, 19], [32, 25]]);
      await mal(page, f, 'vand', 3, [[23, 27], [28, 27]]);
      await mal(page, f, 'vand', 3, [[23, 30], [28, 30]]);
      assert.equal(await terraen(page, 32, 22), 'vand');
      assert.equal(await terraen(page, 25, 31), 'vand');
      // Skov med 1 x 1 og 2 x 2.
      await mal(page, f, 'skov', 1, [[35, 27], [35, 30]]);
      await mal(page, f, 'skov', 2, [[37, 27], [37, 30]]);
      assert.equal(await terraen(page, 35, 28), 'skov');
      assert.equal(await terraen(page, 36, 28), 'graes');
      assert.equal(await terraen(page, 38, 29), 'skov');
      // Græs fjerner skoven igen.
      await mal(page, f, 'graes', 1, [[35, 30], [35, 30]]);
      assert.equal(await terraen(page, 35, 30), 'graes');

      // En vej gennem bjerget og over den smalle sø: en tunnel og en vippebro.
      await trykPaaKnap(page, f, 'vej');
      await byg(page, await ternPaaSiden(page, [[17, 21], [37, 21]]));
      // En vej over den brede sø: en højbro.
      await byg(page, await ternPaaSiden(page, [[25, 24], [25, 34]]));
      let s = await tilstand(page);
      assert.ok(s.vej.some(([k, r]) => k === 25 && r === 21), 'vejen går gennem bjerget');
      const vippe = s.broer.find((b) => b.type === 'vippe');
      const hoej = s.broer.find((b) => b.type === 'hoej');
      assert.ok(vippe, `vippebro: ${JSON.stringify(s.broer)}`);
      assert.equal(vippe.tern.length, 3);
      assert.ok(hoej && hoej.tern.length === 6, `højbro: ${JSON.stringify(s.broer)}`);
      // Et spor kan ikke gå på samme bro som vejen.
      await trykPaaKnap(page, f, 'spor');
      await stroeg(page, await ternPaaSiden(page, [[32, 17], [32, 24]]));
      s = await tilstand(page);
      assert.ok(s.linje.ok < 8, 'sporet stopper ved vejbroen');
      await screenshot(page, 'landskab-ipad');

      // En båd på den smalle sø: vippebroen går op, og bilerne venter.
      await trykPaaKnap(page, f, 'liv');
      await page.locator('[data-art="sejlbaad"]').click();
      await trykPaaTern(page, f, 32, 22);
      let aaben = 0;
      for (let i = 0; i < 400 && aaben < 1; i++) {
        await page.evaluate(() => window.tog.spol(0.25));
        aaben = (await tilstand(page)).broer.find((b) => b.type === 'vippe').aaben;
      }
      const slut = await tilstand(page);
      assert.ok(aaben > 0.5, `vippebroen åbner (${aaben}): ${JSON.stringify({ liv: slut.liv, biler: slut.koeretoejer, broer: slut.broer })}`);
      await page.evaluate(() => window.tog.kig(31, 22));
      await page.evaluate(() => window.tog.zoom(1.6));
      await page.waitForTimeout(300);
      await screenshot(page, 'vippebro-ipad');
      await page.evaluate(() => window.tog.kig(25, 29));
      await page.waitForTimeout(300);
      await screenshot(page, 'hoejbro-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('det malede landskab er der igen, når siden genindlæses', async () => {
    const { context, page, f } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(25, 25));
      await trykPaaKnap(page, f, 'landskab');
      await mal(page, f, 'vand', 2, [[24, 25], [26, 25]]);
      assert.equal(await terraen(page, 25, 25), 'vand');
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.equal(await terraen(page, 25, 25), 'vand');
      const s = await tilstand(page);
      assert.deepEqual([s.maling, s.pensel], ['vand', 2]);
    } finally {
      await context.close();
    }
  });

  it('telefon på højkant: de fem knapper er på én linje og mindst 64 punkter', async () => {
    const { context, page, errors, f } = await spillet('telefon');
    try {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(300);
      const knapper = await page.locator('.vaerktoej-knapper [data-knap]').all();
      assert.equal(knapper.length, 5);
      const y = new Set();
      for (const k of knapper) {
        const b = await k.boundingBox();
        assert.ok(b.width >= 63.5 && b.x + b.width <= 375, `${await k.getAttribute('data-knap')}: ${b.x} ${b.width}`);
        y.add(Math.round(b.y));
      }
      assert.equal(y.size, 1, 'én linje');
      await trykPaaKnap(page, f, 'landskab');
      for (const k of await page.locator('[data-skuffe="landskab"] [data-knap]').all()) {
        const b = await k.boundingBox();
        assert.ok(b.width >= 63.5 && b.x >= 0 && b.x + b.width <= 375, `${await k.getAttribute('data-knap')}: ${b.x} ${b.width}`);
      }
      await screenshot(page, 'vaerktoej-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
