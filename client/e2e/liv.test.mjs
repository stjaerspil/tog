import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, spilNu, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return { ...s, f: await fingre(s.page) };
}

const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);
const vaelgDyr = async (page, f, art) => {
  const b = await page.locator(`[data-art="${art}"]`).boundingBox();
  await f.tryk(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(150);
};

describe('dyr og både på kortet', () => {
  it('dyr trækkes fra kataloget ud på græsset, både sættes på søen, og dyrene ser efter toget', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(25, 23));
      await trykPaaKnap(page, f, 'liv');
      assert.equal(await page.locator('.katalog').isVisible(), true);
      assert.equal(await page.locator('.katalog [data-art]').count(), 16, '13 dyr, 2 både og landingsbanen');
      await screenshot(page, 'liv-katalog-ipad');

      // Et tryk på T-rex i kataloget og så på kortet.
      await vaelgDyr(page, f, 'trex');
      assert.equal((await spilNu(page)).livValgt, 'trex');
      await trykPaaTern(page, f, 24, 23);
      // Flere dyr på samme felt.
      await vaelgDyr(page, f, 'gris');
      await trykPaaTern(page, f, 24, 23);
      await trykPaaTern(page, f, 24, 23);

      // Træk koen fra kataloget ud på kortet: den sættes, hvor billedets fod er (lidt over fingeren).
      const b = await page.locator('[data-art="ko"]').boundingBox();
      const [[mx, my]] = await ternPaaSiden(page, [[27, 23]]);
      await f.bevaeg([[b.x + b.width / 2, b.y + b.height / 2]], [[mx, my + 30]], 10);
      let s = await spilNu(page);
      assert.deepEqual(s.liv.map((v) => v.art), ['trex', 'gris', 'gris', 'ko']);
      assert.deepEqual([Math.round(s.liv[3].x), Math.round(s.liv[3].y)], [27, 23]);
      assert.deepEqual(s.liv.slice(0, 3).map((v) => [Math.round(v.x), Math.round(v.y)]), [[24, 23], [24, 23], [24, 23]]);
      // Dyrene vises med deres billeder (arkene hentes, første gang et dyr vælges), og kataloget viser de samme figurer.
      await page.waitForFunction(() => window.tog.spil().livBilleder === 4, null, { timeout: 10000 });
      assert.match(await page.locator('[data-art="ko"] img').getAttribute('src'), /dyr\/ikon-ko\.webp$/);
      assert.ok(await page.locator('[data-art="ko"] img').evaluate((i) => i.complete && i.naturalWidth > 0), 'koens billede i kataloget er hentet');

      // En båd kan ikke sættes på græs, men på søen.
      await vaelgDyr(page, f, 'sejlbaad');
      await trykPaaTern(page, f, 22, 23);
      assert.equal((await spilNu(page)).liv.length, 4);
      await page.evaluate(() => window.tog.kig(34, 15));
      await trykPaaTern(page, f, 35, 14);
      await vaelgDyr(page, f, 'motorbaad');
      await trykPaaTern(page, f, 38, 15);
      s = await spilNu(page);
      assert.deepEqual(s.liv.map((v) => v.art).slice(4), ['sejlbaad', 'motorbaad']);
      await page.evaluate(() => window.tog.spol(6));
      await page.waitForTimeout(300);
      await screenshot(page, 'liv-baade-ipad');

      // Et spor forbi dyrene og et tog: dyrene står stille og drejer hovedet efter toget.
      await page.evaluate(() => window.tog.kig(25, 23));
      await trykPaaKnap(page, f, 'spor');
      await byg(page, await ternPaaSiden(page, [[19, 25], [31, 25]]));
      await page.evaluate(() => window.tog.saetTog(20, 25));
      let kiggede = false;
      for (let i = 0; i < 30 && !kiggede; i++) {
        await page.evaluate(() => window.tog.spol(0.3));
        kiggede = (await spilNu(page)).liv.some((v) => v.kigger);
      }
      assert.equal(kiggede, true, 'mindst ét dyr ser efter toget');
      await page.waitForTimeout(300);
      await screenshot(page, 'liv-kigger-efter-toget-ipad');
      await page.evaluate(() => window.tog.zoom(2));
      await page.waitForTimeout(300);
      await screenshot(page, 'liv-dyr-zoom-ipad');

      // Dyrene bliver på deres felt.
      await page.evaluate(() => window.tog.spol(20));
      s = await spilNu(page);
      for (const v of s.liv.filter((x) => !x.art.endsWith('baad'))) {
        assert.ok(Math.round(v.x) === 24 || Math.round(v.x) === 27, `${v.art} er blevet på sit felt`);
        assert.equal(Math.round(v.y), 23);
      }

      // Et tryk på et dyr (uden liv-knappen) får det til at hoppe og sige sin lyd.
      await trykPaaKnap(page, f, 'tog');
      const [[kx, ky]] = await page.evaluate(([x, y]) => [window.tog.sted(x, y)].map((p) => [p.x, p.y]), [s.liv[3].x, s.liv[3].y]);
      await f.tryk(kx, ky - 8);
      await page.waitForTimeout(100);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('muh'));

      // Viskelæderet fjerner dyrene på feltet.
      await trykPaaKnap(page, f, 'visk');
      await trykPaaTern(page, f, 24, 23);
      assert.deepEqual((await spilNu(page)).liv.map((v) => v.art), ['ko', 'sejlbaad', 'motorbaad']);

      // Og de er der stadig, når siden genindlæses.
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.deepEqual((await spilNu(page)).liv.map((v) => v.art), ['ko', 'sejlbaad', 'motorbaad']);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('kataloget kan bruges på en telefon', async () => {
    const { context, page, errors, f } = await spillet('telefon');
    try {
      await trykPaaKnap(page, f, 'liv');
      for (const el of await page.locator('.katalog [data-art]').all()) {
        const b = await el.boundingBox();
        assert.ok(b.width >= 64 && b.height >= 64, 'knapperne er mindst 64 punkter');
      }
      await screenshot(page, 'liv-katalog-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
