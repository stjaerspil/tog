import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fingre, launch, open, screenshot, spilNu } from './helpers.mjs';

/**
 * Den fælles top i alle spil (regel 8 i stjaerspil/mini-games docs/spil-regler.md): tilbage-pil til kortet øverst
 * til venstre og burgermenu øverst til højre. Ingen egne knapper for hjem, lyd, spiller eller log ind.
 */
let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  await s.page.waitForSelector('.st-top[data-klar]', { timeout: 15000 });
  return s;
}

for (const size of ['ipad', 'telefon']) {
  describe(`den fælles top på ${size}`, () => {
    it('har kun tilbage-pil og burgermenu, og begge er store nok til en finger', async () => {
      const { context, page, errors } = await spillet(size);
      try {
        const knapper = page.locator('.st-top > a, .st-top > details > summary');
        assert.equal(await knapper.count(), 2, 'kun tilbage og menu');
        assert.equal(await page.locator('.st-top [data-testid="home"]').getAttribute('href'), '/');
        const skaerm = page.viewportSize();
        for (const k of await knapper.all()) {
          const b = await k.boundingBox();
          assert.ok(b.width >= 60 && b.height >= 60, `knappen er ${b.width} x ${b.height}`);
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= skaerm.width, 'knappen er inde på skærmen');
        }
        assert.equal(await page.locator('.sj-top, #top').count(), 0, 'den gamle topbjælke er væk');
        // Kortet fylder hele skærmen under toppen.
        const kort = await page.locator('#game canvas').boundingBox();
        assert.ok(kort.y === 0 && Math.abs(kort.height - skaerm.height) <= 1, `kortet fylder skærmen: ${JSON.stringify(kort)}`);
        // Toppen dækker ikke spillets egne knapper.
        const top = await page.locator('.st-top [data-testid="menu"]').boundingBox();
        for (const k of await page.locator('[data-knap]:visible').all()) {
          const b = await k.boundingBox();
          assert.ok(b.y > top.y + top.height || b.x + b.width < top.x, 'spillets knapper ligger fri af menuen');
        }
        await screenshot(page, `top-${size}`);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  });
}

describe('burgermenuen', () => {
  it('har log ind og lyd, slår lyden fra og holder toget stille, mens den er åben', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      const f = await fingre(page);
      const midtPaa = async (sel) => {
        const b = await page.locator(sel).boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      };
      assert.equal((await spilNu(page)).pause, false);
      await f.tryk(...(await midtPaa('.st-top [data-testid="menu"]')));
      await page.waitForSelector('.st-panel', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('.st-panel [data-testid="login"]').count(), 1, 'log ind ligger i menuen');
      assert.equal(await page.locator('.st-panel [data-testid="sound"]').count(), 1, 'lyden ligger i menuen');
      assert.equal((await spilNu(page)).pause, true, 'toget holder stille, mens menuen er åben');
      await screenshot(page, 'top-menu-ipad');

      // Lyden slås fra i menuen og huskes i den fælles nøgle. Spillets egne lyde følger med.
      await f.tryk(...(await midtPaa('.st-panel [data-testid="sound"]')));
      assert.equal(await page.evaluate(() => localStorage.getItem('stjaer:lyd-slukket')), '1');
      assert.equal(await page.evaluate(() => window.StjaerLyd.erSlukket()), true);
      assert.equal(await page.locator('.st-menu[open]').count(), 1, 'tænd/sluk lader menuen stå åben');

      // Et tryk ved siden af lukker menuen, og toget kører videre.
      await f.tryk(40, page.viewportSize().height / 2);
      await page.waitForSelector('.st-panel', { state: 'hidden', timeout: 5000 });
      assert.equal((await spilNu(page)).pause, false);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
