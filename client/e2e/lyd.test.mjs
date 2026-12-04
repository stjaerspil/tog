/**
 * Lyd og musik: musikken er et punkt i burgermenuen, som slår kun musikken fra og huskes pr. profil.
 * Lydbilledet: et kørende tog tøffer og klik-klakker, og vinden suser. Højttaleren slår det hele fra.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const MUSIK = '.st-panel [data-testid="punkt-musik"]';
const LYD = '.st-panel [data-testid="sound"]';
const MENU = '.st-top [data-testid="menu"]';

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  await s.page.waitForSelector('.st-top[data-klar]', { timeout: 10000 });
  return s;
}

const midtPaa = async (page, sel) => {
  const b = await page.locator(sel).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};

/** Et tryk nederst i midten, hvor der ikke er knapper eller spor (iPad giver først lyd efter et tryk). */
const trykNederst = async (page, f) => {
  const s = page.viewportSize();
  await f.tryk(s.width / 2 + 120, s.height - 150);
};

async function aabnMenu(page, f) {
  await f.tryk(...(await midtPaa(page, MENU)));
  await page.waitForSelector('.st-panel', { state: 'visible', timeout: 5000 });
}
async function lukMenu(page, f) {
  await f.tryk(40, page.viewportSize().height / 2);
  await page.waitForSelector('.st-panel', { state: 'hidden', timeout: 5000 });
}

describe('musikken', () => {
  for (const size of ['ipad', 'telefon']) {
    it(`starter efter et tryk og kan slås fra med sit eget punkt i menuen, som huskes (${size})`, async () => {
      const { context, page, errors } = await spillet(size);
      try {
        const f = await fingre(page);
        assert.equal(await page.locator('.st-top > a, .st-top > details > summary').count(), 2, 'kun tilbage og menu i toppen');
        await aabnMenu(page, f);
        const knap = page.locator(MUSIK);
        assert.equal(await knap.getAttribute('aria-pressed'), 'true');
        const boks = await knap.boundingBox();
        assert.ok(boks && boks.width >= 60 && boks.height >= 60, `punktet er stort nok til en finger: ${JSON.stringify(boks)}`);
        const lyd = await page.locator(LYD).boundingBox();
        assert.ok(boks.y >= lyd.y + lyd.height, 'musikken står under lyden');
        await screenshot(page, `musik-menu-${size}`);
        await lukMenu(page, f);

        await trykNederst(page, f);
        await page.waitForSelector('body[data-musik="spiller"]', { timeout: 10000 });

        // Punktet slår kun musikken fra og huskes pr. profil (gæst).
        await aabnMenu(page, f);
        await f.tryk(...(await midtPaa(page, MUSIK)));
        await page.waitForSelector('body[data-musik="fra"]');
        assert.equal(await knap.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.st-menu[open]').count(), 1, 'tænd/sluk lader menuen stå åben');
        assert.equal(await page.evaluate(() => localStorage.getItem('stjaer:tog:gaest:musik')), 'false');
        assert.equal(await page.evaluate(() => window.StjaerLyd?.erSlukket() ?? false), false, 'lydeffekterne er stadig tændt');

        await page.reload();
        await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
        await page.waitForSelector('.st-top[data-klar]', { timeout: 10000 });
        const f2 = await fingre(page);
        await trykNederst(page, f2);
        await page.waitForTimeout(500);
        assert.notEqual(await page.evaluate(() => document.body.dataset.musik), 'spiller');
        await aabnMenu(page, f2);
        assert.equal(await page.locator(MUSIK).getAttribute('aria-pressed'), 'false');

        // Musikken tændes igen. Lyden i menuen slukker al lyd, også musikken.
        await f2.tryk(...(await midtPaa(page, MUSIK)));
        await page.waitForSelector('body[data-musik="spiller"]', { timeout: 10000 });
        await f2.tryk(...(await midtPaa(page, LYD)));
        await page.waitForSelector('body[data-musik="fra"]');
        await f2.tryk(...(await midtPaa(page, LYD)));
        await page.waitForSelector('body[data-musik="spiller"]', { timeout: 10000 });
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  }
});

describe('lydbilledet', () => {
  it('et kørende tog tøffer og klik-klakker, vinden suser, og alt er stille, når lyden er slukket', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      const f = await fingre(page);
      await trykNederst(page, f);
      const ring = [[20, 20], [27, 20], [27, 25], [20, 25], [20, 20]];
      await byg(page, await page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), ring));
      assert.ok(await page.evaluate(() => window.tog.saetTog(23, 20)));
      // Uden grafikkort går spillet langsomt her: vent, til toget har kørt et par tern.
      await page
        .waitForFunction(() => ['toef', 'toef2', 'skinne'].every((l) => window.tog.lyde().includes(l)), null, { timeout: 30000 })
        .catch(() => undefined);
      const lyde = await page.evaluate(() => window.tog.lyde());
      assert.ok(lyde.includes('toef') && lyde.includes('toef2'), `toget tøffer: ${lyde.slice(-20)}`);
      assert.ok(lyde.includes('skinne'), 'og klik-klakker');
      assert.ok((await page.evaluate(() => window.tog.sus())).vind > 0, 'vinden suser');
      await screenshot(page, 'lyd-tog-ipad');

      // Højttaleren i menuen slår lydbilledet fra.
      await aabnMenu(page, f);
      await f.tryk(...(await midtPaa(page, LYD)));
      await lukMenu(page, f);
      await page.waitForTimeout(300);
      assert.deepEqual(await page.evaluate(() => window.tog.sus()), { vind: 0, vand: 0 });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
