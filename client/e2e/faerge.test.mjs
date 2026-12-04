import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, spilNu, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

describe('færge', () => {
  it('et tryk på broen gør den til en færge, der sejler toget over søen', async () => {
    const { context, page, errors } = await open(browser, 'ipad', '/');
    try {
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      const f = await fingre(page);
      // Et spor tværs over søen (kol 32 til 40 i række 14).
      await page.evaluate(() => window.tog.kig(36, 14));
      await byg(page, await ternPaaSiden(page, [[29, 14], [44, 14]]));
      let s = await spilNu(page);
      assert.equal(s.spor.length, 16);
      await screenshot(page, 'faerge-bro-ipad');

      // Tryk på broen: den bliver til en færgerute.
      await trykPaaKnap(page, f, 'spor');
      await trykPaaTern(page, f, 36, 14);
      s = await spilNu(page);
      assert.equal(s.faerger.length, 1);
      const tern = s.faerger[0].tern;
      assert.ok(tern.length >= 5 && tern.every(([, r]) => r === 14));

      // Toget sættes i den østlige ende og kører mod søen: det venter, til færgen har hentet det.
      await page.evaluate(() => window.tog.saetTog(43, 14));
      let ombord = false;
      let over = false;
      let foerste = null;
      for (let i = 0; i < 80 && !over; i++) {
        await page.evaluate(() => window.tog.spol(0.25));
        s = await spilNu(page);
        const c = s.faerger[0].c;
        foerste ??= c;
        const xs = s.tog.vogne.map((v) => v.x);
        if (xs.some((x) => x > tern[0][0] - 0.4 && x < tern.at(-1)[0] + 0.4)) {
          if (!ombord) await screenshot(page, 'faerge-ombord-ipad');
          ombord = true;
        }
        if (ombord && xs.every((x) => x < tern[0][0] - 0.5)) over = true;
      }
      assert.equal(ombord, true, 'toget kom ombord');
      assert.equal(over, true, 'toget kom over søen');
      await page.waitForTimeout(300);
      await screenshot(page, 'faerge-over-ipad');

      // Et tryk mere: broen er tilbage. Og det gemmes.
      await trykPaaTern(page, f, 36, 14);
      assert.equal((await spilNu(page)).faerger.length, 0);
      await trykPaaTern(page, f, 35, 14);
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.equal((await spilNu(page)).faerger.length, 1);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
