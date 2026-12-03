import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_URL, launch, open, screenshot } from './helpers.mjs';

/**
 * Spillet ligger på portalens domæne under /spil/tog/ (docs/spil-regler.md i stjaerspil/mini-games).
 * Egne filer hentes relativt (altså under stien), og kun portalen hentes med sti fra roden.
 * Værten startes med PathBase=/spil/tog. Portalen findes ikke i testen, så dens kald afvises.
 */
const STI = '/spil/tog/';
const PORTALEN = /^\/(sdk\/stjaer\.js$|api\/v1\/|spil\/shared\/stjaer-top\.(js|css)$)/;

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** Åbn spillet og saml alt, der hentes, og alt, der fejler. */
async function aabn(size, sti) {
  const hentet = [];
  const fremmed = [];
  const fejlet = [];
  const egen = (r) => r.url().startsWith(BASE_URL);
  const sti_ = (r) => new URL(r.url()).pathname;
  const s = await open(browser, size, sti, async (context) => {
    context.on('request', (r) => {
      if (egen(r)) hentet.push(sti_(r));
      else if (/^https?:/.test(r.url())) fremmed.push(r.url());
    });
    context.on('response', (r) => egen(r) && r.status() >= 400 && fejlet.push(`${r.status()} ${r.url()}`));
    context.on('requestfailed', (r) => egen(r) && !/^\/(sdk|api)\//.test(sti_(r)) && fejlet.push(`fejl ${r.url()}`));
  });
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 30000 });
  await s.page.waitForLoadState('load');
  return { ...s, hentet, fremmed, fejlet };
}

const billederErHentet = (page) =>
  page.evaluate(() => [...document.images].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')));

describe('spillet under /spil/tog/ på portalens domæne', () => {
  it('henter egne filer under stien og portalen fra roden', async () => {
    const { context, page, errors, hentet, fremmed, fejlet } = await aabn('ipad', STI);
    try {
      assert.equal(await page.locator('[data-knap] img').count(), 3, 'spor, viskelæder og tog');
      assert.deepEqual(await billederErHentet(page), [], 'knappernes billeder er hentet');
      assert.deepEqual(fejlet, [], 'intet fejler');
      assert.deepEqual(fremmed, [], 'intet hentes fra andre domæner eller subdomæner');
      assert.deepEqual(hentet.filter((p) => !p.startsWith(STI) && !PORTALEN.test(p)), [], 'egne filer hentes under stien, kun portalen fra roden');
      for (const fil of ['shared/stjaer-lyd.js', 'shared/stjaer-ui.css', 'ikoner/ico-spor.svg']) {
        assert.ok(hentet.includes(STI + fil), `${fil} hentes under stien`);
      }
      assert.ok(hentet.some((p) => p.startsWith(STI + 'assets/')), 'spillets kode hentes under stien');
      assert.ok(hentet.includes('/sdk/stjaer.js'), 'portalens hjælper hentes fra roden');
      // Den fælles top hentes fra /spil/shared/ på portalens domæne.
      assert.ok(hentet.includes('/spil/shared/stjaer-top.js') && hentet.includes('/spil/shared/stjaer-top.css'), 'den fælles top hentes fra /spil/shared/');
      await page.waitForSelector('.st-top[data-klar]', { timeout: 15000 });
      assert.equal(await page.locator('.st-top [data-testid="home"]').getAttribute('href'), '/', 'tilbage går til kortet på samme domæne');

      // Intet eget manifest og ingen service worker: portalens gælder hele domænet.
      assert.equal(await page.locator('link[rel="manifest"]').count(), 0);
      assert.equal(await page.locator('meta[name^="apple-mobile-web-app"]').count(), 0);
      assert.equal(await page.evaluate(() => navigator.serviceWorker?.getRegistrations().then((r) => r.length) ?? 0), 0);

      // Alt i localStorage har spillets præfiks (lyden er den ene fælles nøgle).
      await page.evaluate(() => window.StjaerLyd.sluk(true));
      const noegler = await page.evaluate(() => Object.keys(localStorage));
      assert.deepEqual(noegler.filter((n) => n !== 'stjaer:lyd-slukket' && !n.startsWith('stjaer:tog:')), [], `kun egne nøgler: ${noegler}`);
      await screenshot(page, 'sti-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('stien uden skråstreg ender i mappen', async () => {
    const { context, page } = await aabn('ipad', STI.slice(0, -1));
    try {
      assert.equal(new URL(page.url()).pathname, STI);
    } finally {
      await context.close();
    }
  });
});
