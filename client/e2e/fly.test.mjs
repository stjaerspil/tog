import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, spilNu, stroeg, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

describe('landingsbane og fly', () => {
  it('en landingsbane på græsset giver to fly, der starter, flyver en runde og lander', async () => {
    const { context, page, errors } = await open(browser, 'ipad', '/');
    try {
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      const f = await fingre(page);
      await page.evaluate(() => window.tog.kig(24, 22));
      await trykPaaKnap(page, f, 'liv');
      const b = await page.locator('[data-art="landingsbane"]').boundingBox();
      await f.tryk(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(150);
      await trykPaaTern(page, f, 24, 20);
      let s = await spilNu(page);
      assert.deepEqual(s.baner, [{ k: 22, r: 20, ret: 'oe' }]);
      assert.equal(s.fly.length, 2);
      assert.equal(s.fly.filter((x) => x.iLuften).length <= 1, true);

      // Ingen spor på banen: stregen er rød ved banen.
      await trykPaaKnap(page, f, 'spor');
      await stroeg(page, await ternPaaSiden(page, [[24, 17], [24, 23]]));
      s = await spilNu(page);
      assert.equal(s.linje.ok, 3, 'sporet stopper før banen');
      await trykPaaKnap(page, f, 'spor');

      // Lad tiden gå: begge fly er i luften på et tidspunkt, og de lander igen.
      const iLuften = [false, false];
      let hoejest = 0;
      for (let i = 0; i < 50; i++) {
        await page.evaluate(() => window.tog.spol(1));
        s = await spilNu(page);
        s.fly.forEach((x, j) => {
          if (x.iLuften) iLuften[j] = true;
          hoejest = Math.max(hoejest, x.z);
        });
        if (i === 9) await screenshot(page, 'fly-i-luften-ipad');
      }
      assert.deepEqual(iLuften, [true, true]);
      assert.equal(hoejest, 90);
      await page.evaluate(() => window.tog.zoom(1));
      await page.waitForTimeout(300);
      await screenshot(page, 'fly-landingsbane-ipad');

      // En bane mere ved siden af går ikke oven i den første.
      await trykPaaKnap(page, f, 'liv');
      await trykPaaTern(page, f, 24, 20);
      s = await spilNu(page);
      assert.equal(s.baner.length, 2);
      assert.notEqual(s.baner[1].r, 20);

      // Viskelæderet fjerner banen og dens fly, og gemt er gemt.
      await trykPaaKnap(page, f, 'visk');
      await trykPaaTern(page, f, 24, 20);
      s = await spilNu(page);
      assert.equal(s.baner.length, 1);
      assert.equal(s.fly.length, 2);
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.equal((await spilNu(page)).baner.length, 1);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
